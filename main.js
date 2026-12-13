import { routeLabels } from "./travel.js";
import { ocean } from "./ocean.js";
import { getView, section } from "./view.js";
import { drawFigure, setIntervalSeconds, travelSeconds } from "./figures.js";
import { createBoards } from "./boards.js";
import { createSurfAudio, renderSurf } from "./surf-audio.js";
import { chapters, boards, breaks, waves, lights } from "./guide.js";
import { clamp, mix, envelope, duration, TAU } from "./profile.js";
const $ = (q) => document.querySelector(q),
  id = (s) => document.getElementById(s);
const icons = {
  play: "M6 3L21 12 6 21Z",
  pause: "M8 5V19 M16 5V19",
  reset: "M4 11a8 8 0 1 1 2 7 M4 5v6h6",
  camera: "M2 7h5l2-3h6l2 3h5v13H2Z M16 13a4 4 0 1 0-8 0 4 4 0 1 0 8 0",
  full: "M3 9V3H9 M15 3H21V9 M21 15V21H15 M9 21H3V15",
  shape:
    "M12 2V22 M9 5L12 2L15 5 M9 19L12 22L15 19 M2 12H22 M5 9L2 12L5 15 M19 9L22 12L19 15",
  orbit: "M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M3 18C-4 11 20 0 21 6S4 22 3 18Z",
  sun: "M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0 M12 1v2 M12 21v2 M1 12h2 M21 12h2 M4 4l2 2 M18 18l2 2 M20 4l-2 2 M6 18l-2 2",
  ride: "M3 17Q10 4 19 7C9 8 11 22 21 17M3 21H16",
  slice: "M12 2L22 7 12 12 2 7Z M2 12L12 17 22 12 M2 17L12 22 22 17",
  sliders:
    "M2 7h4m4 0h12M2 17h12m4 0h4 M10 7a2 2 0 1 0-4 0 2 2 0 1 0 4 0 M18 17a2 2 0 1 0-4 0 2 2 0 1 0 4 0",
  close: "M5 5L19 19M19 5L5 19",
  mute: "M3 9h4l5-4v14l-5-4H3Z M16 9L22 15M16 15L22 9",
  audio: "M3 9h4l5-4v14l-5-4H3Z M16 8Q20 12 16 16 M19 5Q26 12 19 19",
  info: "M22 12a10 10 0 1 0-20 0 10 10 0 1 0 20 0 M12 11v6 M12 7v.5",
  download: "M12 3V15M7 10L12 15L17 10M3 15V20H21V15",
  film: "M22 12a10 10 0 1 0-20 0 10 10 0 1 0 20 0 M10 8l6 4-6 4Z",
};
const svg = (d, box = "0 0 24 24") =>
  '<svg aria-hidden="true" viewBox="' + box + '"><path d="' + d + '"/></svg>';
function glyph(button, name, title) {
  button.innerHTML = svg(icons[name]);
  button.title = title;
  button.setAttribute("aria-label", title);
}
document.querySelectorAll("[data-icon]").forEach((b) => {
  if (b.title) glyph(b, b.dataset.icon, b.title);
  else b.insertAdjacentHTML("afterbegin", svg(icons[b.dataset.icon]));
});
const dark = matchMedia("(prefers-color-scheme: dark)"),
  reduce = matchMedia("(prefers-reduced-motion: reduce)");
const stage = id("stage"),
  sea = id("sea"),
  board = id("board"),
  slice = id("sectionOverlay"),
  progress = id("progress"),
  controls = id("experiment"),
  pop = id("popover");
const audio = createSurfAudio();
let boardPose,
  render,
  studio,
  chapter,
  mode,
  opened = "",
  playing = !reduce.matches,
  sound = false,
  clean = false,
  film = null,
  preFilm,
  exporting,
  dirty = true,
  shot,
  last;
const s = {
  ...breaks[2],
  period: 14,
  distance: 3000,
  fetchWind: 32,
  spread: 2,
  depth: 6,
  phase: 0.418,
  clock: 0,
  wind: 1.08,
  cloud: 0.3,
  exposure: 1,
  cut: -0.35,
  angle: 2.48,
  tiltBoard: -0.2,
  model: 2,
  waveIndex: 3,
  light: 0,
  index: 1,
  kind: 0,
  speed: 0.65,
};
function palette(i) {
  s.light = i;
  let [name, ...v] = lights[i];
  ["deep", "crest", "skyLow", "skyHigh", "beam", "az", "el", "cloud"].forEach(
    (k, j) =>
      (s[k] =
        j < 5 ? v[j].match(/../g).map((x) => parseInt(x, 16) / 255) : v[j]),
  );
  dirty = true;
}
function pause(value) {
  playing = !value;
  glyph(id("pause"), playing ? "pause" : "play", playing ? "Pause" : "Play");
  dirty = true;
}
function select(el, on) {
  el.classList.toggle("on", on);
  el.setAttribute("aria-pressed", String(on));
}
function fill(el) {
  el.style.setProperty(
    "--at",
    (100 * (el.value - el.min)) / (el.max - el.min) + "%",
  );
}
function range(node, name, key, min, max, step, unit) {
  const label = document.createElement("label");
  label.className = "range";
  const k = key === "second" ? "spread" : key;
  if (key === "curl") unit = "%";
  label.innerHTML =
    '<span class="line">' +
    name +
    '<output></output></span><input type="range" aria-label="' +
    name +
    '">';
  const el = label.querySelector("input"),
    out = label.querySelector("output");
  Object.assign(el, { min, max, step, value: s[k] });
  const sync = () => {
    let n = Number(el.value) + (key === "second" ? s.period : 0);
    if (key === "az" || key === "el") n = Math.round((n * 180) / Math.PI);
    if (key === "curl") {
      n = Math.round((100 * (n - min)) / (max - min));
    }
    out.value = n.toLocaleString("en-GB", { maximumFractionDigits: 2 }) + unit;
    el.setAttribute("aria-valuetext", out.value);
    fill(el);
  };
  el.oninput = () => {
    s[k] = Number(el.value);
    sync();
    if (key === "period")
      controls.querySelectorAll("input").forEach((e) => e.sync());
    dirty = true;
  };
  if (isWaves() && ["h", "curl"].includes(key)) el.dataset.shape = key;
  el.sync = sync;
  sync();
  node.append(label);
  return el;
}
function choice(node, items, index, fn) {
  const row = document.createElement("div");
  row.className = "choices";
  items.forEach((v, i) => {
    const b = document.createElement("button");
    b.innerHTML = (v.icon ? svg(v.icon, "0 0 64 28") : "") + (v.name || v);
    select(b, i === index);
    b.onclick = () => {
      for (let x of row.children) select(x, x === b);
      fn(i);
      dirty = true;
    };
    row.append(b);
  });
  node.append(row);
}
function origin() {
  let setup = [
    [1.105, 0.035, 2.98],
    [0.68, 0.105, 2.44],
    [1.02, 0.17, 3.36],
    [0.18, 0.8, 6.45],
    [0.53, 0.33, 6.5],
    [0.67, 0.28, 5.2],
  ][s.kind] || [0, 0, 1];
  if (isWaves()) setup = waves[s.waveIndex].view;
  Object.assign(s, {
    yaw: setup[0],
    pitch: setup[1],
    dist: setup[2],
    pan: 0,
    tilt: 0,
    rideFov: 67,
    angle: 2.48,
    tiltBoard: -0.2,
    latitude: 0,
    longitude: 0,
    zoom: 1,
  });
  dirty = true;
}
function hidePop() {
  opened = "";
  pop.hidden = true;
  id("sun").setAttribute("aria-expanded", "false");
  id("adjust").setAttribute("aria-expanded", "false");
}
function options(which) {
  if (which === opened) {
    hidePop();
    return;
  }
  hidePop();
  opened = which;
  pop.replaceChildren();
  pop.className = which === "adjust" ? "settings" : "";
  if (which === "sun") {
    choice(
      pop,
      lights.map((l) => l[0]),
      s.light,
      (i) => {
        palette(i);
        hidePop();
        options(which);
      },
    );
    range(pop, "Sun direction", "az", -3.14, 3.14, 0.01, "°");
    range(pop, "Elevation", "el", 0.02, 1.5, 0.01, "°");
  } else {
    if (!isWaves()) {
      range(pop, "Height scale", "h", 1.3, 5, 0.1, " m");
      range(pop, "Curl", "curl", 0.1, 1.16, 0.01, "");
    }
    range(pop, "Surface texture", "chop", 0.1, 2, 0.05, "");
    range(pop, "Spray", "wind", 0, 2, 0.05, "");
  }
  id(which).setAttribute("aria-expanded", "true");
  pop.hidden = false;
}
const isWaves = () => chapter.key === "waves";
const isBreak = () => s.kind === 0,
  isBoard = () => s.kind === 6;
function setCut() {
  s.cut = clamp(s.cut, -2, 1.4);
  id("cut").value = s.cut;
  fill(id("cut"));
}
function changeView(next) {
  hidePop();
  mode = next;
  stage.classList.toggle("shaping", mode === "shape");
  if (isWaves()) {
    if (mode === "shape") origin();
    const hint = {
      shape: chapter.detail,
      orbit: "Drag to turn the wave. Pinch or scroll to zoom.",
      ride: "Drag to look around from the water.",
      slice: "Drag sideways to move the cut along the crest.",
    }[mode];
    id("detail").textContent = hint;
    sea.setAttribute("aria-label", hint);
  }
  s.section = Number(mode === "slice");
  slice.hidden = !s.section && s.kind !== 3;
  id("cutBox").hidden = !s.section;
  for (const btn of id("views").children) select(btn, btn.id === mode);
  dirty = true;
}
function views() {
  let n = id("views");
  n.replaceChildren();
  n.hidden = !isBoard() && !isBreak();
  if (n.hidden) return;
  for (let name of isBoard()
    ? ["Deck", "Rail", "Fins"]
    : isWaves()
      ? ["Shape", "Orbit", "Ride", "Slice"]
      : ["Orbit", "Ride", "Slice"]) {
    const b = document.createElement("button");
    b.id = name.toLowerCase();
    b.innerHTML = (isBreak() ? svg(icons[b.id]) : "") + name;
    b.onclick = () => {
      if (isBoard()) {
        const target = { Deck: 0, Rail: -Math.PI / 2, Fins: Math.PI }[name];
        s.angle += Math.atan2(
          Math.sin(target - s.angle),
          Math.cos(target - s.angle),
        );
        s.tiltBoard = 0;
      } else if (name === "Ride" && mode !== "ride") {
        s.pan = 0;
        s.tilt = 0;
      }
      changeView(b.id);
    };
    n.append(b);
  }
}
function selectExample(i) {
  const obj = isBoard() ? boards[i] : isWaves() ? waves[i] : breaks[i];
  if (isBoard()) s.index = i;
  else {
    if (isWaves()) s.waveIndex = i;
    else s.model = i;
    s.shape = obj.shape;
    for (let key of ["h", "width", "curl", "wind", "chop", "peel"])
      s[key] = obj[key];
  }
  if (isWaves()) {
    if (mode === "ride") shot = null;
    if (mode === "shape") {
      origin();
      if (playing) s.phase = 0.418;
    }
    $("h1").textContent = obj.name;
    id("lead").textContent = obj.detail;
    syncShape();
  } else id("detail").textContent = obj.detail;
  id("selection").textContent = isBoard()
    ? obj.length + " " + obj.name.toLowerCase()
    : "";
  if (opened === "adjust") hidePop();
  dirty = true;
}
function syncShape() {
  for (const el of document.querySelectorAll("[data-shape]")) {
    el.value = s[el.dataset.shape];
    el.sync();
  }
}
function lesson() {
  const { title, lead, detail, controls: spec } = chapter;
  $("h1").textContent = title;
  id("lead").textContent = lead || "";
  id("detail").textContent = detail || "";
  id("diagram").hidden = !spec;
  id("diagram").classList.toggle("scrub", [2, 3, 4].includes(s.kind));
  id("diagram").setAttribute("aria-label", title + " " + lead);
  id("lesson").classList.toggle("science", !!spec);
  id("lesson").classList.toggle("waves", isWaves());
  stage.classList.toggle("waves", isWaves());
  id("shapeControls")?.remove();
  controls.replaceChildren();
  if (spec) {
    for (const args of spec) range(controls, ...args);
  } else {
    controls.innerHTML =
      '<div class="line"><span>' +
      (isBoard() ? "Board shape" : isWaves() ? "Wave shape" : "Break type") +
      '</span><output id="selection"></output></div>';
    const index = isBoard() ? s.index : isWaves() ? s.waveIndex : s.model;
    if (isWaves()) {
      const sliders = document.createElement("div");
      sliders.id = "shapeControls";
      id("copy").append(sliders);
      range(sliders, "Height", "h", 1.3, 5, 0.1, " m");
      range(sliders, "Curl", "curl", 0.1, 1.16, 0.01, "");
    }
    choice(
      controls,
      isBoard() ? boards : isWaves() ? waves : breaks,
      index,
      selectExample,
    );
    selectExample(index);
  }
}
function go() {
  if (clean) focus(false);
  dismissFilm();
  pointers.clear();
  const key = location.hash.slice(1);
  chapter = chapters.find((c) => c.name.toLowerCase() === key) || chapters[5];
  for (let a of $("nav").children)
    if (a.textContent === chapter.name) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  document.title = chapter.name + " · How waves work · Foam";
  s.kind =
    chapter.key === "breaks" || isWaves()
      ? 0
      : chapter.key === "boards"
        ? 6
        : chapters.indexOf(chapter) + 1;
  if (!isWaves()) s.shape = undefined;
  if (isWaves()) s.phase = 0.418;
  s.clock = s.kind === 3 ? 4 : 0;
  origin();
  shot = null;
  stage.classList.toggle("board", isBoard() && !!webgl);
  sea.hidden = isBoard();
  board.hidden = !isBoard();
  sea.setAttribute(
    "aria-label",
    "Drag to look around. Scroll or pinch to zoom.",
  );
  id("top").hidden = !isBreak() || !webgl;
  id("sound").hidden = isBoard() || s.kind === 3;
  id("playback").hidden = isBoard();
  id("sun").hidden = isBoard() || s.kind === 3;
  progress.hidden = !isBreak() && s.kind !== 4 && s.kind !== 3 && s.kind !== 2;
  views();
  changeView(isBoard() ? "custom" : isWaves() ? "shape" : "orbit");
  lesson();
  if (!reduce.matches)
    id("lesson").animate(
      [
        { opacity: 0.45, transform: "translateY(4px)" },
        { opacity: 1, transform: "none" },
      ],
      { duration: 220, easing: "ease-out" },
    );
  window.scrollTo(0, 0);
}
$("nav").innerHTML = chapters
  .map((c) => '<a href="#' + c.name.toLowerCase() + '">' + c.name + "</a>")
  .join("");
const cutBox = document.createElement("label");
cutBox.id = "cutBox";
cutBox.innerHTML =
  'Slice<input id="cut" type="range" min="-2" max="1.4" step=".01" aria-label="Position along the wave">';
stage.append(cutBox);
id("cut").oninput = (e) => {
  s.cut = +e.target.value;
  setCut();
  dirty = true;
};
function reset() {
  origin();
  if (isBreak()) {
    s.phase = 0.418;
    selectExample(isWaves() ? s.waveIndex : s.model);
    s.cut = -0.35;
    setCut();
  }
  s.clock = s.kind === 3 ? 4 : 0;
  palette(0);
  changeView(isBoard() ? "custom" : isWaves() ? "shape" : "orbit");
}
function reveal() {
  document.body.classList.remove("idle");
  clearTimeout(reveal.timer);
  if (clean)
    reveal.timer = setTimeout(() => document.body.classList.add("idle"), 1700);
}
function focus(on) {
  hidePop();
  clean = on;
  document.body.classList.toggle("clean", on);
  id("exit").hidden = !on;
  if (!on && film !== null) {
    if (exporting) {
      exporting.abort();
      id("saveFilm").focus({ preventScroll: true });
    }
    exporting = null;
    id("saving").hidden = true;
    document.body.classList.remove("exporting");
    film = null;
    Object.assign(s, preFilm.s);
    pause(!preFilm.playing);
    window.scrollTo(0, preFilm.scroll);
    slice.hidden = !s.section && s.kind !== 3;
    shot = null;
    last = performance.now();
  }
  reveal();
  dirty = true;
}
const filmLength = 24;
const filmPhase = (t) => 0.27 + 0.018 * t;
function seekFilm(t) {
  film = t;
  s.phase = filmPhase(t);
  s.exposure = clamp(
    Math.min(t, Math.abs(t - 9), Math.abs(t - 16), filmLength - t) / 0.24,
  );
}
function playFilm() {
  if (film !== null) return;
  dismissFilm();
  pointers.clear();
  preFilm = { s: { ...s }, playing, scroll: window.scrollY };
  film = 0;
  s.section = 0;
  slice.hidden = true;
  s.phase = filmPhase(0);
  s.rideFov = 67;
  s.pan = s.tilt = 0;
  pause(false);
  focus(true);
}

// Load the encoder only after a save request. A classic script works both
// on the hosted site and when the guide is opened from disk.
let loadingEncoder;
function filmEncoder() {
  if (!loadingEncoder)
    loadingEncoder = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "film-bundle.js";
      script.onload = () => resolve(window.FoamFilm);
      script.onerror = () => {
        loadingEncoder = null;
        reject(new Error("Film encoder unavailable"));
      };
      document.head.append(script);
    });
  return loadingEncoder;
}
const link = id("filmDownload");
function dismissFilm() {
  id("filmResult").hidden = true;
  link.hidden = true;
  if (link.hasAttribute("href")) {
    const url = link.href;
    link.removeAttribute("href");
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
}
function filmMessage(text) {
  id("filmMessage").textContent = text;
  id("filmResult").hidden = false;
}
function exportProgress(value) {
  id("exportProgress").value = value;
  id("percent").textContent = value + "%";
}
async function saveFilm() {
  if (film !== null || !isBreak()) return;
  const name = (
    isWaves() ? waves[s.waveIndex] : breaks[s.model]
  ).name.toLowerCase();
  const portrait = innerHeight > innerWidth;
  playFilm();
  const job = new AbortController();
  exporting = job;
  const { signal } = job;
  document.body.classList.add("exporting");
  exportProgress(0);
  id("saving").hidden = false;
  id("cancelFilm").focus({ preventScroll: true });
  if (sound) audio.update({ playing: false });
  let result;
  try {
    const encoder = await filmEncoder();
    signal.throwIfAborted();
    result = await encoder.encode({
      signal,
      canvas: sea,
      portrait,
      seconds: filmLength,
      soundtrack: sound
        ? () =>
            renderSurf(filmLength, (time) => {
              const phase = filmPhase(time);
              return {
                phase,
                impact: envelope({ ...s, phase }).impact,
                wind: s.wind,
                ride: Number(time >= 16),
                speed: 1,
              };
            })
        : null,
      frame(time, w, h) {
        if (webgl.isContextLost()) throw new Error("WebGL context lost");
        seekFilm(time);
        draw(w, h, true);
      },
      progress(value) {
        if (!signal.aborted) exportProgress(value);
      },
    });
    if (signal.aborted) return;
    if (!result)
      filmMessage(
        "This browser can’t save this film. Try Chrome on a computer.",
      );
  } catch (error) {
    if (signal.aborted) return;
    console.error(error);
    filmMessage("Couldn’t save the film. Try again in Chrome.");
  } finally {
    if (exporting === job) {
      focus(false);
    }
  }
  if (result) {
    link.href = URL.createObjectURL(result.blob);
    link.download = "foam-" + name + "." + result.ext;
    link.textContent = "Download " + result.ext.toUpperCase();
    link.hidden = false;
    filmMessage("Film ready");
    link.click();
  }
}
id("saveFilm").onclick = saveFilm;
id("cancelFilm").onclick = () => focus(false);
id("dismissFilm").onclick = dismissFilm;
window.addEventListener("pagehide", () => {
  if (exporting) focus(false);
});
function speedLabel() {
  id("speed").textContent =
    (s.speed === 0.65
      ? "1"
      : s.speed === 0.1625
        ? "¼"
        : s.speed === 0.325
          ? "½"
          : "2") + "×";
}
id("speed").onclick = () => {
  const list = [0.1625, 0.325, 0.65, 1.3];
  s.speed = list[(list.indexOf(s.speed) + 1) % list.length];
  speedLabel();
  dirty = true;
};
id("info").onclick = () => {
  hidePop();
  id("about").showModal();
};
id("about").onclose = () => {
  dirty = true;
  last = performance.now();
};
id("about").onclick = (e) => {
  const r = id("about").getBoundingClientRect();
  if (
    e.clientX < r.left ||
    e.clientX > r.right ||
    e.clientY < r.top ||
    e.clientY > r.bottom
  )
    id("about").close();
};
id("sound").onclick = async () => {
  const wanted = !sound;
  try {
    await audio.enable(wanted);
    sound = wanted;
    glyph(
      id("sound"),
      sound ? "audio" : "mute",
      sound ? "Mute sound" : "Turn sound on",
    );
  } catch {
    glyph(id("sound"), "mute", "Sound unavailable");
  }
  dirty = true;
};
id("pause").onclick = () => pause(playing);
id("film").onclick = playFilm;
id("reset").onclick = reset;
id("full").onclick = () => focus(true);
id("exit").onclick = () => focus(false);
id("sun").onclick = () => options("sun");
id("adjust").onclick = () => options("adjust");
progress.oninput = () => {
  pause(true);
  if (isBreak()) s.phase = +progress.value;
  else
    s.clock =
      +progress.value *
      (s.kind === 3
        ? travelSeconds - 0.001
        : s.kind === 2
          ? s.period - 0.001
          : beat() - 0.001);
  fill(progress);
};
function beat() {
  return setIntervalSeconds(s.period, s.spread);
}
// Scrub directly on a time chart, with the same clock as the scene.
const chart = id("diagram");
function seekFigure(e) {
  if (![2, 3, 4].includes(s.kind)) return;
  const r = chart.getBoundingClientRect();
  const x = e.clientX - r.left;
  pause(true);
  if (s.kind === 4)
    s.clock = clamp((x - 44) / (r.width - 48)) * (beat() - 0.001);
  if (s.kind === 3) s.clock = clamp((x - 6) / (r.width - 12)) * 8.4;
  if (s.kind === 2) s.clock = clamp(x / r.width) * s.period;
}
chart.onpointerdown = (e) => {
  if (![2, 3, 4].includes(s.kind)) return;
  chart.setPointerCapture(e.pointerId);
  seekFigure(e);
};
chart.onpointermove = (e) => {
  if (chart.hasPointerCapture(e.pointerId)) seekFigure(e);
};
const pointers = new Map();
function pinch() {
  const [a, b] = pointers.values();
  return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
}
function zoom(factor) {
  if (s.kind === 3) s.zoom = clamp(s.zoom / factor, 0.65, 1.06);
  else if (mode === "ride") s.rideFov = clamp(s.rideFov * factor, 45, 86);
  else if (mode === "orbit" || mode === "shape")
    s.dist = clamp(s.dist * factor, isBreak() ? 1.6 : 1.85, 12);
  dirty = true;
}
function move(dx, dy, sun) {
  if (isBoard()) {
    const portrait = board.clientWidth < board.clientHeight;
    s.angle += (portrait ? dx : dy) * 0.014;
    s.tiltBoard = clamp(s.tiltBoard + (portrait ? dy : dx) * 0.007, -0.7, 0.7);
    if (mode !== "custom") changeView("custom");
  } else if (s.kind === 3) {
    s.longitude = clamp(s.longitude - dx * 0.002, -0.16, 0.16);
    s.latitude = clamp(s.latitude + dy * 0.001, -0.04, 0.04);
  } else if (sun) {
    s.az -= dx * 0.006;
    s.el = clamp(s.el - dy * 0.006, 0.02, 1.5);
  } else if (mode === "shape") {
    s.h = clamp(s.h - (6 * dy) / stage.clientHeight, 1.3, 5);
    s.curl = clamp(
      s.curl + (1.75 * dx) / Math.min(stage.clientWidth, 600),
      0.1,
      1.16,
    );
    syncShape();
  } else if (mode === "ride") {
    s.pan += dx * 0.005;
    s.tilt = clamp(s.tilt + dy * 0.005, -1.22, 1.22);
  } else if (mode === "slice") {
    s.cut -= dx * 0.008;
    setCut();
  } else {
    s.yaw -= dx * 0.005;
    s.pitch = clamp(s.pitch + dy * 0.005, isBreak() ? -0.046 : 0.09, 1.52);
  }
  dirty = true;
}
document.addEventListener("pointerdown", (e) => {
  if (!id("filmResult").hidden && !id("filmResult").contains(e.target))
    dismissFilm();
  if (opened && !pop.contains(e.target) && !id(opened).contains(e.target))
    hidePop();
});
for (const el of [board, sea]) {
  el.onpointerdown = (e) => {
    if (film !== null) {
      focus(false);
      return;
    }
    el.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, e);
  };
  el.onlostpointercapture =
    el.onpointerup =
    el.onpointercancel =
      (e) => pointers.delete(e.pointerId);
  el.onpointermove = (e) => {
    if (clean) reveal();
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    const before = pointers.size === 2 ? pinch() : 0;
    pointers.set(e.pointerId, e);
    if (before) zoom(before / Math.max(1, pinch()));
    else
      move(e.clientX - prev.clientX, e.clientY - prev.clientY, e.buttons === 2);
  };
  el.oncontextmenu = (e) => e.preventDefault();
  el.onwheel = (e) => {
    if (film !== null) return;
    if (
      isBoard() ||
      mode === "slice" ||
      (innerHeight < stage.offsetHeight + 250 && !clean)
    )
      return;
    e.preventDefault();
    zoom(Math.exp(e.deltaY * 0.001));
  };
}
window.onkeydown = (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || id("about").open) return;
  if (exporting && e.key !== "Escape") return;
  if (e.key === "Escape" && !id("filmResult").hidden) {
    dismissFilm();
    return;
  }
  if (e.key === "Escape") {
    if (clean) focus(false);
    else if (opened) hidePop();
    else if (isBreak()) changeView("orbit");
  } else if (e.key === "h") focus(!clean);
  else if (
    e.code === "Space" &&
    !e.target.closest("button,a,input") &&
    !isBoard()
  ) {
    e.preventDefault();
    pause(playing);
  } else if (isWaves() && !clean && e.key === "w") changeView("shape");
  else if (isBreak() && !clean && ["o", "r", "s"].includes(e.key))
    changeView({ o: "orbit", r: "ride", s: "slice" }[e.key]);
  else if (e.key.startsWith("Arrow") && e.target.matches("canvas")) {
    e.preventDefault();
    move(
      e.key === "ArrowLeft" ? -20 : e.key === "ArrowRight" ? 20 : 0,
      e.key === "ArrowUp" ? -20 : e.key === "ArrowDown" ? 20 : 0,
      false,
    );
  }
};
function draw(w, h, instant = false) {
  if (isBoard()) {
    studio ??= createBoards(board);
    if (instant || reduce.matches || mode === "custom" || !boardPose)
      boardPose = [s.angle, s.tiltBoard];
    else {
      const ease = 1 - Math.exp(-delta * 14);
      boardPose = [
        mix(boardPose[0], s.angle, ease),
        mix(boardPose[1], s.tiltBoard, ease),
      ];
      if (
        Math.abs(boardPose[0] - s.angle) +
          Math.abs(boardPose[1] - s.tiltBoard) >
        0.001
      )
        dirty = true;
    }
    studio.draw({
      index: s.index,
      angle: boardPose[0],
      tilt: boardPose[1],
      w,
      h,
      dark: dark.matches,
    });
    return;
  }
  render ??= ocean(sea, () => (dirty = true));
  const aspect = w / h,
    goal = getView(s, mode, aspect, film);
  if (
    !shot ||
    instant ||
    reduce.matches ||
    s.section ||
    film !== null ||
    !playing
  )
    shot = goal;
  else {
    const u = Math.min(1, 16 * delta);
    for (let key of ["pos", "target"])
      shot[key] = shot[key].map((v, i) => mix(v, goal[key][i], u));
    for (let key of ["roll", "fov"])
      shot[key] = mix(shot[key] || 0, goal[key] || 0, u);
  }
  const state = {
    ...s,
    sun: [
      Math.sin(s.az) * Math.cos(s.el),
      Math.sin(s.el),
      -Math.cos(s.az) * Math.cos(s.el),
    ],
  };
  if (s.kind) state.chop = s.kind === 1 ? 0.025 + s.fetchWind / 32 : 0.73;
  const points = render(state, shot, w, h);
  if (webgl && (s.section || s.kind === 3)) {
    if (slice.width !== w || slice.height !== h) {
      slice.width = w;
      slice.height = h;
    }
    const ratio = w / sea.clientWidth;
    const ctx = slice.getContext("2d");
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (s.kind === 3) routeLabels(ctx, w / ratio, h / ratio, points, s);
    else section(ctx, s, w / ratio, h / ratio, shot);
  }
}
id("photo").onclick = () => {
  const factor = clamp(
    2560 / Math.max(stage.clientWidth, stage.clientHeight),
    1,
    4,
  );
  const w = Math.round(stage.clientWidth * factor),
    h = Math.round(stage.clientHeight * factor);
  draw(w, h, true);
  let image = isBoard() ? board : sea;
  if (s.section || s.kind === 3) {
    image = document.createElement("canvas");
    image.width = w;
    image.height = h;
    const ctx = image.getContext("2d");
    ctx.drawImage(sea, 0, 0);
    ctx.drawImage(slice, 0, 0);
  }
  image.toBlob((blob) => {
    if (!blob) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "foam-" + chapter.name.toLowerCase() + ".png";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  });
  dirty = true;
};
let delta = 0,
  slow = 0,
  fast = 0,
  quality = 1;
function pixelBudget(raw) {
  if (!playing || isBoard() || document.hidden) return;
  slow = raw > 0.038 ? slow + 1 : 0;
  fast = raw < 0.021 ? fast + 1 : 0;
  if (slow > 24) {
    quality = Math.max(0.47, quality - 0.18);
    slow = 0;
  }
  if (fast > 150) {
    quality = Math.min(1, quality + 0.14);
    fast = 0;
  }
}
function tick(now) {
  const raw = (now - (last ?? now)) / 1000;
  last = now;
  if (exporting) {
    requestAnimationFrame(tick);
    return;
  }
  delta = clamp(raw, 0.001, 0.12);
  const run =
    playing &&
    !(mode === "shape" && pointers.size) &&
    !isBoard() &&
    !id("about").open &&
    !document.hidden;
  if (run) {
    const elapsed = delta * (s.speed / 0.65);
    if (isBreak()) s.phase = (s.phase + (delta * s.speed) / duration) % 1;
    s.clock += elapsed;
    if (film !== null) {
      seekFilm(film + delta);
      if (film >= filmLength) focus(false);
    }
  }
  if (sound)
    audio.update({
      phase: s.phase,
      playing: run && s.kind !== 3,
      impact: isBreak() ? envelope(s).impact : 0,
      wind: s.kind === 1 ? s.fetchWind / 30 : s.wind,
      ride: Number(film === null ? mode === "ride" : film >= 16),
      speed: film === null ? s.speed : 1,
    });
  if (dirty || run) {
    dirty = false;
    if (!progress.hidden && film === null) {
      progress.value = isBreak()
        ? s.phase
        : s.kind === 3
          ? (s.clock % travelSeconds) / travelSeconds
          : s.kind === 2
            ? (s.clock % s.period) / s.period
            : (s.clock % beat()) / beat();
      fill(progress);
    }
    if (!id("diagram").hidden && !clean)
      drawFigure(id("diagram"), {
        ...s,
        kind: chapter.key,
        time: s.clock,
        wind: s.fetchWind,
        dark: dark.matches,
      });
    const w = stage.clientWidth,
      h = stage.clientHeight;
    if (run) pixelBudget(raw);
    const ratio =
      Math.min(
        devicePixelRatio,
        Math.sqrt((isBoard() ? 1500000 : 2020000) / (w * h)),
      ) * (run ? Math.sqrt(quality) : 1);
    draw(Math.round(w * ratio), Math.round(h * ratio));
    id("loading").hidden = !!webgl;
  }
  requestAnimationFrame(tick);
}
onhashchange = go;
window.onresize = () => {
  dirty = true;
};
dark.onchange = () => {
  dirty = true;
};
document.fonts.ready.then(() => (dirty = true));
const webgl = sea.getContext("webgl2", { antialias: true });
palette(0);
setCut();
pause(!playing);
go();
if (webgl) {
  requestAnimationFrame(tick);
} else {
  id("loading").textContent =
    "The 3D scenes need WebGL 2. You can still explore the diagrams below.";
  $("#top").hidden = true;
  $("#bottom").hidden = true;
  render = () => {};
  studio = { draw: () => {} };
  requestAnimationFrame(tick);
}
