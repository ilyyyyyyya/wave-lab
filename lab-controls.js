import { icon } from "./icons.js";
import { drawTrace } from "./inspect.js";
import { waves, lights } from "./guide.js";

const cameras = ["Shoulder", "Overhead", "Waterline"];
const cameraColumns = 4; // The final column in each set is the Ride view.
const adjustments = [
  ["h", "Height scale", 1.3, 5, 0.1, " m"],
  ["curl", "Curl", 0.1, 1.16, 0.01, "%"],
  ["chop", "Texture", 0.1, 2, 0.01, "×"],
  ["wind", "Spray", 0, 2, 0.01, "×"],
];
const panels = {
  break: "Breaks",
  light: "Lighting",
  info: "Wave info",
  settings: "Settings",
};
const defaultLight = waves.map((w) =>
  lights.findIndex(([name]) => name === w.weather),
);
const id = (name) => document.getElementById(name);

// The wave and camera sheets use one row per light.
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
  { choose, light, view, mode, pause, playing, redraw, fill },
) {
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
    if (key === "info") draw();
    panel.scrollTop = 0;
    if (keyboard)
      (
        panel.querySelector('[aria-pressed="true"], input') ||
        panel.querySelector("button")
      ).focus();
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
    if (key === "settings" || key === "info") {
      btn.className = "labTool";
      btn.title = label;
      btn.setAttribute("aria-label", label);
      btn.innerHTML = icon(key);
    } else {
      btn.className = "labPicker";
      btn.innerHTML =
        '<span class="photo"></span><span><small>' +
        label +
        "</small><span></span></span>" +
        icon("chevron");
    }
    dock.append(btn);
    const panel = document.createElement("section");
    panel.id = key + "Menu";
    panel.className = "labPanel";
    panel.hidden = true;
    panel.setAttribute("aria-label", label);
    panel.innerHTML =
      '<div class="panelTitle"><span>' +
      label +
      '</span><button aria-label="Close ' +
      label.toLowerCase() +
      '">' +
      icon("close") +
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
          waves[i].place + ". " + waves[i].weather + ". " + waves[i].detail,
        );
      }
      b.onclick = () => {
        action(i);
        sync();
        close(true);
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
  const info = id("infoMenu");
  info.querySelector(".panelTitle span").insertAdjacentHTML(
    "afterend", '<small id="wavePlace"></small>',
  );
  info.insertAdjacentHTML("beforeend", `
    <p></p>
    <div id="labWave">
      <span><small>Wave</small><span id="waveName"></span></span>
      <span><small>Direction</small><span id="waveDirection"></span></span>
      <span><small>Model height</small><span id="waveHeight"></span></span>
      <canvas aria-hidden="true" id="waveTrace"></canvas>
    </div>`);
  const settings = id("settingsMenu");
  const compact = matchMedia(
    "(max-width: 760px), (max-height: 520px) and (pointer: coarse)",
  );
  const views = id("views");
  function placeViews() {
    close();
    if (compact.matches) settings.querySelector(".panelTitle").after(views);
    else id("film").before(views);
  }
  compact.addEventListener("change", placeViews);
  placeViews();
  views.addEventListener("click", (event) => {
    if (compact.matches && event.target.closest("button")) close(true);
  });
  const shots = gallery("settings", cameras, (i) => {
    [s.yaw, s.pitch, s.dist] = positions()[i];
    view("orbit");
  });
  const resume = id("resumeWave");
  resume.onclick = () => {
    pause(false);
    syncPlay();
    id("sea").focus({ preventScroll: true });
  };
  const playback = document.createElement("button");
  playback.className = "panelAction";
  playback.onclick = () => {
    pause(playing());
    syncPlay();
  };
  function syncPlay() {
    resume.hidden = playing();
    playback.innerHTML = playing()
      ? icon("pause") + "Pause"
      : icon("play") + "Play";
  }
  const inputs = [];
  function slider([key, name, min, max, step, unit], factor = 1) {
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
    settings.append(row);
  }
  slider(["speed", "Speed", 0.25, 2, 0.05, "×"], 0.65);
  for (const a of adjustments) slider(a);
  settings.insertAdjacentHTML(
    "beforeend",
    '<div class="settingsActions"><button id="labReset" class="panelAction">' +
      icon("reset") +
      "Reset wave</button></div>",
  );
  settings.querySelector(".settingsActions").prepend(playback);
  id("labReset").onclick = () => {
    for (const [key] of adjustments) s[key] = waves[s.waveIndex][key];
    sync();
    redraw();
  };
  const trace = id("waveTrace");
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
    id("waveDirection").textContent = wave.shape === "split"
      ? "Both" : wave.right ? "Right" : "Left";
    id("waveHeight").textContent = s.h + " m";
    info.querySelector(".panelTitle span").textContent = wave.name;
    id("wavePlace").textContent = wave.place;
    info.querySelector("p").textContent = wave.detail;
    breaks.forEach((b, i) => {
      b.setAttribute("aria-pressed", i === w);
      preview(b.firstElementChild, i, defaultLight[i]);
    });
    lighting.forEach((b, i) => {
      b.setAttribute("aria-pressed", i === l);
      preview(b.firstElementChild, w, i);
    });
    const active = mode() === "orbit"
      ? positions().findIndex(
          ([y, p, d]) => s.yaw === y && s.pitch === p && s.dist === d,
        )
      : -1;
    shots.forEach((b, i) => {
      b.setAttribute("aria-pressed", i === active);
      preview(
        b.firstElementChild,
        w * cameraColumns + i,
        l,
        waves.length * cameraColumns,
      );
    });
    syncPlay();
    for (const update of inputs) update();
  }
  function draw() {
    if (opened === "info") drawTrace(trace, s);
  }
  return { close, sync, draw, syncPlay };
}
