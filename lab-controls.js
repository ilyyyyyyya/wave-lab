import { drawSection, drawTrace } from "./inspect.js";
import { waves, lights } from "./guide.js";

const cameras = ["Shoulder", "Overhead", "Waterline", "Ride"];
const adjustments = [
  ["h", "Height scale", 1.3, 5, 0.1, " m"],
  ["curl", "Curl", 0.1, 1.16, 0.01, "%"],
  ["chop", "Texture", 0.1, 2, 0.01, "×"],
  ["wind", "Spray", 0, 2, 0.01, "×"],
];
const panels = {
  break: "Breaks",
  light: "Lighting",
  motion: "Motion",
  inspect: "Inspect",
  adjust: "Adjust",
};
const defaultLight = waves.map((w) =>
  lights.findIndex(([name]) => name === w.weather),
);
const id = (name) => document.getElementById(name);

// The wave and camera sheets use one row per light. The camera sheet has four
// consecutive columns for each break, in the order above.
function preview(el, column, light, count = waves.length) {
  el.style.backgroundPosition =
    (100 * column) / (count - 1) +
    "% " +
    (100 * light) / (lights.length - 1) +
    "%";
}

export function createDock(
  root,
  s,
  { choose, light, view, mode, pause, playing, redraw, svg, icons, fill },
) {
  const chevron = svg("M6 15l6-6 6 6");
  const symbols = {
    motion:
      "M3 8h9a3 3 0 1 0-3-3M2 12h17a2.5 2.5 0 1 0-2.5-2.5M5 16h9a2.5 2.5 0 1 1-2.5 2.5",
    inspect: "M2 8l10-5 10 5-10 5z M2 12l10 5 10-5 M2 16l10 5 10-5",
    adjust: icons.sliders,
  };
  let opened;
  function close(restore = false) {
    if (!opened) return false;
    const btn = id(opened + "Toggle");
    id(opened + "Menu").hidden = true;
    btn.setAttribute("aria-expanded", "false");
    opened = null;
    if (restore) btn.focus({ preventScroll: true });
    return true;
  }
  function toggle(key, keyboard) {
    const same = key === opened;
    close();
    if (same) return;
    opened = key;
    const panel = id(key + "Menu");
    id(key + "Toggle").setAttribute("aria-expanded", "true");
    sync();
    panel.hidden = false;
    panel.scrollTop = 0;
    if (keyboard)
      (
        panel.querySelector('[aria-pressed="true"], input') ||
        panel.querySelector("button")
      ).focus();
    if (key === "inspect") draw();
  }
  const dock = document.createElement("div");
  dock.id = "labDock";
  root.append(dock);
  for (const [key, label] of Object.entries(panels)) {
    const btn = document.createElement("button");
    btn.id = key + "Toggle";
    btn.setAttribute("aria-expanded", "false");
    btn.setAttribute("aria-controls", key + "Menu");
    btn.onclick = (e) => toggle(key, e.detail === 0);
    if (symbols[key]) {
      btn.className = "labTool";
      btn.title = label;
      btn.setAttribute("aria-label", label);
      btn.innerHTML = svg(symbols[key]) + "<span>" + label + "</span>";
    } else {
      btn.className = "labPicker";
      btn.innerHTML =
        '<span class="photo"></span><span><small>' +
        label +
        "</small><span></span></span>" +
        chevron;
    }
    dock.append(btn);
    if (key === "light") {
      dock.insertAdjacentHTML(
        "beforeend",
        '<div id="labWave"><span><small>Wave</small><span id="waveName"></span></span><canvas aria-hidden="true" id="waveTrace"></canvas></div>',
      );
    }
    const panel = document.createElement("section");
    panel.id = key + "Menu";
    panel.className = "labPanel";
    panel.hidden = true;
    panel.setAttribute("aria-label", label);
    panel.innerHTML =
      '<div class="panelTitle">' +
      label +
      '<button aria-label="Close ' +
      label.toLowerCase() +
      '">' +
      svg(icons.close) +
      "</button></div>";
    panel.querySelector("button").onclick = () => close(true);
    root.append(panel);
  }
  document.addEventListener("pointerdown", (e) => {
    if (!root.contains(e.target)) close();
  });
  root.addEventListener("focusout", (e) => {
    if (e.relatedTarget && !root.contains(e.relatedTarget)) close();
  });

  function gallery(key, labels, action) {
    const grid = document.createElement("div");
    grid.className = "labGrid";
    id(key + "Menu").append(grid);
    return labels.map((name, i) => {
      const b = document.createElement("button");
      b.innerHTML = '<span class="photo"></span><span>' + name + "</span>";
      if (key === "break") {
        b.lastElementChild.insertAdjacentHTML(
          "beforeend",
          "<small>" + waves[i].type + "</small>",
        );
        b.setAttribute(
          "aria-description",
          waves[i].weather + ". " + waves[i].detail,
        );
      }
      b.onclick = () => {
        action(i);
        sync();
        if (key !== "motion") close(true);
      };
      grid.append(b);
      return b;
    });
  }
  const breaks = gallery(
    "break",
    waves.map((w) => w.name),
    choose,
  );
  const lighting = gallery(
    "light",
    lights.map(([name]) => name),
    light,
  );
  function positions() {
    const base = waves[s.waveIndex].view,
      d = base[2];
    return [base, [0.12, 1.26, d * 1.48], [0.27, 0.015, d * 0.93]];
  }
  const shots = gallery("motion", cameras, (i) => {
    if (i === 3) {
      Object.assign(s, { pan: 0, tilt: 0, rideFov: 67 });
      view("ride");
    } else {
      [s.yaw, s.pitch, s.dist] = positions()[i];
      view("orbit");
    }
  });
  const playback = document.createElement("button");
  playback.className = "panelAction";
  playback.onclick = () => {
    pause(playing());
    syncPlay();
  };
  function syncPlay() {
    playback.innerHTML = playing()
      ? svg(icons.pause) + "Pause"
      : svg(icons.play) + "Play";
  }
  const inputs = [];
  function slider(panel, [key, name, min, max, step, unit], factor = 1) {
    const row = document.createElement("label");
    row.className = "labRange";
    row.innerHTML =
      "<span>" +
      name +
      '</span><input type="range" aria-label="' +
      name +
      '"><output></output>';
    const el = row.querySelector("input");
    Object.assign(el, { min, max, step });
    const syncValue = () => {
      const v = Number(el.value);
      const value =
        (unit === "%"
          ? Math.round((100 * (v - min)) / (max - min))
          : v.toFixed(step === 0.1 ? 1 : 2)) + unit;
      row.lastElementChild.value = value;
      el.setAttribute("aria-valuetext", value);
      fill(el);
    };
    el.oninput = () => {
      s[key] = Number(el.value) * factor;
      syncValue();
      redraw();
    };
    inputs.push(() => {
      el.value = s[key] / factor;
      syncValue();
    });
    id(panel + "Menu").append(row);
  }
  slider("motion", ["speed", "Speed", 0.25, 2, 0.05, "×"], 0.65);
  id("motionMenu").append(playback);
  for (const a of adjustments) slider("adjust", a);
  id("adjustMenu").insertAdjacentHTML(
    "beforeend",
    '<button id="labReset" class="panelAction">' +
      svg(icons.reset) +
      "Reset wave</button>",
  );
  id("labReset").onclick = () => {
    for (const [key] of adjustments) s[key] = waves[s.waveIndex][key];
    sync();
    redraw();
  };
  id("inspectMenu").insertAdjacentHTML(
    "beforeend",
    '<canvas id="inspectPlot" role="img"></canvas><p id="labDetail"></p><small>Illustrative model. Conditions vary.</small>',
  );
  const trace = id("waveTrace"),
    plot = id("inspectPlot");
  function sync() {
    const { waveIndex: w, light: l } = s;
    const wave = waves[w];
    for (const [key, name, idx] of [
      ["break", wave.name, defaultLight[w]],
      ["light", lights[l][0], l],
    ]) {
      const btn = id(key + "Toggle");
      btn.querySelector("small + span").textContent = name;
      if (key === "light")
        preview(btn.firstElementChild, idx, 0, lights.length);
      else preview(btn.firstElementChild, w, idx);
    }
    id("waveName").textContent = wave.type;
    id("labDetail").textContent = wave.detail;
    plot.setAttribute(
      "aria-label",
      wave.name + " wave profile showing the crest, face and trough",
    );
    breaks.forEach((b, i) => {
      b.setAttribute("aria-pressed", i === w);
      preview(b.firstElementChild, i, defaultLight[i]);
    });
    lighting.forEach((b, i) => {
      b.setAttribute("aria-pressed", i === l);
      preview(b.firstElementChild, w, i);
    });
    const active =
      mode() === "ride"
        ? 3
        : mode() === "orbit"
          ? positions().findIndex(
              ([y, p, d]) => s.yaw === y && s.pitch === p && s.dist === d,
            )
          : -1;
    shots.forEach((b, i) => {
      b.setAttribute("aria-pressed", i === active);
      preview(
        b.firstElementChild,
        w * cameras.length + i,
        l,
        waves.length * cameras.length,
      );
    });
    syncPlay();
    for (const update of inputs) update();
  }
  function draw() {
    drawTrace(trace, s);
    if (opened === "inspect") drawSection(plot, s);
  }
  return { close, sync, draw, syncPlay };
}
