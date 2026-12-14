import { icon } from "./icons.js";
import { createDock } from "./lab-controls.js";
import { ocean } from "./ocean.js";
import { getView, section } from "./view.js";
import { waves, lights } from "./guide.js";
import { clamp, mix, duration } from "./profile.js";
const id = (name) => document.getElementById(name);
document.querySelectorAll("[data-icon]").forEach((button) => {
  if (button.title && !button.textContent.trim())
    button.setAttribute("aria-label", button.title);
  button.insertAdjacentHTML("afterbegin", icon(button.dataset.icon));
});
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
const stage = id("stage"),
  startHint = id("startHint"),
  sea = id("sea"),
  slice = id("sectionOverlay"),
  progress = id("progress");
let mode = "orbit",
  playing = !reduce.matches,
  clean = false,
  film = null,
  preFilm,
  exporting,
  dirty = true,
  shot,
  last;
const s = { phase: 0.418, exposure: 1, speed: 0.65 };
function palette(i) {
  s.light = i;
  const [light, ...v] = lights[i];
  ["deep", "crest", "skyLow", "skyHigh", "beam", "az", "el", "cloud"].forEach(
    (k, j) =>
      (s[k] =
        j < 5 ? v[j].match(/../g).map((x) => parseInt(x, 16) / 255) : v[j]),
  );
  if (s.shape === "bowl" && light === "Storm") {
    s.az = -1.27;
    s.el = 0.175;
  }
  dirty = true;
}
function pause(value) {
  if (!value && film === null) startHint.hidden = true;
  playing = !value;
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
function changeView(next) {
  if (next === "ride" && mode !== next) s.pan = s.tilt = 0;
  mode = next;
  const hints = {
    orbit: "Drag to orbit. Pinch or scroll to zoom.",
    ride: "Drag to look around from the water.",
    slice: "Drag to move the cut along the crest.",
  };
  sea.setAttribute("aria-label", hints[mode]);
  s.section = Number(mode === "slice");
  slice.hidden = !s.section;
  for (const button of id("views").children) select(button, button.id === mode);
  dirty = true;
}
for (const button of id("views").children)
  button.onclick = () => changeView(button.id);
function selectExample(i) {
  const w = waves[i];
  s.waveIndex = i;
  s.referenceHeight = w.h;
  s.right = !!w.right;
  for (const key of ["shape", "h", "width", "curl", "wind", "chop", "peel"])
    s[key] = w[key];
  [s.yaw, s.pitch, s.dist] = w.view;
  s.pan = s.tilt = 0;
  s.rideFov = 67;
  s.cut = -0.35;
  if (playing) s.phase = 0.418;
  if (mode === "ride") shot = null;
  palette(lights.findIndex(([name]) => name === w.weather));
}
function reveal() {
  document.body.classList.remove("idle");
  clearTimeout(reveal.timer);
  if (clean)
    reveal.timer = setTimeout(() => document.body.classList.add("idle"), 1700);
}
function focus(on) {
  dock.close();
  clean = on;
  progress.setAttribute(
    "aria-label",
    clean ? "Seek through the film" : "Scrub through the wave",
  );
  document.body.classList.toggle("clean", on);
  id("player").hidden = !on;
  id("replay").hidden = true;
  if (on) id("saveFilm").focus({ preventScroll: true });
  if (!on && film !== null) {
    exporting?.abort();
    id("film").focus({ preventScroll: true });
    exporting = null;
    id("saving").hidden = true;
    document.body.classList.remove("exporting");
    film = null;
    Object.assign(s, preFilm.s);
    pause(!preFilm.playing);
    slice.hidden = !s.section;
    shot = null;
    last = performance.now();
  }
  reveal();
  dirty = true;
}
const filmLength = 24;
const filmPhase = (t) => 0.14 + 0.018 * t;
function seekFilm(t) {
  film = t;
  s.phase = filmPhase(t);
  s.exposure = clamp(
    Math.min(
      t,
      Math.abs(t - 9),
      Math.abs(t - 16),
      exporting ? filmLength - t : 1,
    ) / 0.24,
  );
}
function playFilm() {
  if (film !== null) return;
  dismissFilm();
  pointers.clear();
  preFilm = { s: { ...s }, playing };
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
// on the hosted site and when Wave Lab is opened from disk.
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
  if (film === null || exporting) return;
  const name = waves[s.waveIndex].name.toLowerCase().replaceAll("’", "");
  const portrait = innerHeight > innerWidth;
  const job = new AbortController();
  exporting = job;
  const { signal } = job;
  document.body.classList.add("exporting");
  exportProgress(0);
  id("saving").hidden = false;
  id("cancelFilm").focus({ preventScroll: true });
  let result;
  try {
    const encoder = await filmEncoder();
    signal.throwIfAborted();
    result = await encoder.encode({
      signal,
      canvas: sea,
      portrait,
      seconds: filmLength,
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
id("film").onclick = playFilm;
id("replay").onclick = () => {
  seekFilm(0);
  pause(false);
  id("replay").hidden = true;
};
id("exit").onclick = () => focus(false);
// An interrupted touch must not leave the timeline in a permanent drag.
let scrubbing = false;
progress.onpointerdown = () => (scrubbing = true);
function endScrub() {
  scrubbing = false;
}
window.addEventListener("pointerup", endScrub);
window.addEventListener("pointercancel", endScrub);
window.addEventListener("blur", endScrub);
function refreshPage() {
  endScrub();
  pointers.clear();
  last = undefined;
  dirty = true;
}
window.addEventListener("pageshow", refreshPage);
document.addEventListener("visibilitychange", refreshPage);
progress.oninput = () => {
  if (film !== null) {
    seekFilm(Math.min(filmLength - 0.24, filmLength * Number(progress.value)));
    id("replay").hidden = true;
    pause(false);
  } else {
    s.phase = Number(progress.value);
    dirty = true;
  }
  fill(progress);
};
const pointers = new Map();
function pinch() {
  const [a, b] = pointers.values();
  return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
}
function zoom(factor) {
  if (mode === "ride") s.rideFov = clamp(s.rideFov * factor, 45, 86);
  else if (mode === "orbit") s.dist = clamp(s.dist * factor, 1.6, 12);
  dirty = true;
}
function move(dx, dy, sun) {
  if (s.right && mode !== "slice") dx = -dx;
  if (sun) {
    s.az -= dx * 0.006;
    s.el = clamp(s.el - dy * 0.006, 0.02, 1.5);
  } else if (mode === "ride") {
    s.pan += dx * 0.005;
    s.tilt = clamp(s.tilt + dy * 0.005, -1.22, 1.22);
  } else if (mode === "slice") {
    s.cut -= dx * 0.008;
    s.cut = clamp(s.cut, -2, 1.4);
  } else {
    s.yaw -= dx * 0.005;
    s.pitch = clamp(s.pitch + dy * 0.005, -0.046, 1.52);
  }
  dirty = true;
}
document.addEventListener("pointerdown", (e) => {
  if (!id("filmResult").hidden && !id("filmResult").contains(e.target))
    dismissFilm();
});
function startMotion() {
  pause(false);
  dock.syncPlay();
}
startHint.onclick = () => {
  startMotion();
  sea.focus({ preventScroll: true });
};
sea.onpointerdown = (e) => {
  if (film !== null) {
    focus(false);
    return;
  }
  if (!startHint.hidden) startMotion();
  sea.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, e);
};
sea.onlostpointercapture =
  sea.onpointerup =
  sea.onpointercancel =
    (e) => pointers.delete(e.pointerId);
sea.onpointermove = (e) => {
  if (clean) reveal();
  const prev = pointers.get(e.pointerId);
  if (!prev) return;
  const before = pointers.size === 2 ? pinch() : 0;
  pointers.set(e.pointerId, e);
  if (before) zoom(before / Math.max(1, pinch()));
  else
    move(e.clientX - prev.clientX, e.clientY - prev.clientY, e.buttons === 2);
};
sea.oncontextmenu = (e) => e.preventDefault();
sea.onwheel = (e) => {
  if (film !== null) return;
  if (mode === "slice") return;
  e.preventDefault();
  zoom(Math.exp(e.deltaY * 0.001));
};
window.onkeydown = (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (exporting && e.key !== "Escape") return;
  if (e.key === "Escape" && !id("filmResult").hidden) {
    dismissFilm();
    return;
  }
  if (e.key === "Escape") {
    if (dock.close(true)) return;
    if (clean) focus(false);
    else changeView("orbit");
  } else if (
    e.code === "Space" &&
    !clean &&
    !e.target.closest("button,a,input")
  ) {
    e.preventDefault();
    pause(playing);
    dock.syncPlay();
  } else if (!clean && ["o", "r", "s"].includes(e.key)) {
    dock.close();
    changeView({ o: "orbit", r: "ride", s: "slice" }[e.key]);
  } else if (e.key.startsWith("Arrow") && e.target.matches("canvas")) {
    e.preventDefault();
    move(
      e.key === "ArrowLeft" ? -20 : e.key === "ArrowRight" ? 20 : 0,
      e.key === "ArrowUp" ? -20 : e.key === "ArrowDown" ? 20 : 0,
      false,
    );
  }
};
function draw(w, h, instant = false) {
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
  render(state, shot, w, h);
  if (s.section) {
    if (slice.width !== w || slice.height !== h) {
      slice.width = w;
      slice.height = h;
    }
    const ratio = w / sea.clientWidth;
    const ctx = slice.getContext("2d");
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    section(ctx, s, w / ratio, h / ratio, shot);
  }
}
let delta = 0,
  slow = 0,
  fast = 0,
  quality = 1;
function pixelBudget(raw) {
  if (!playing || document.hidden) return;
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
  const run = playing && !scrubbing && !document.hidden;
  if (run) {
    s.phase = (s.phase + (delta * s.speed) / duration) % 1;
    if (film !== null) {
      seekFilm(film + delta);
      if (film >= filmLength) {
        seekFilm(filmLength - 0.24);
        pause(true);
        id("replay").hidden = false;
      }
    }
  }
  if (dirty || run) {
    dirty = false;
    progress.value =
      film === null ? s.phase : id("replay").hidden ? film / filmLength : 1;
    fill(progress);
    const w = stage.clientWidth,
      h = stage.clientHeight;
    if (run) pixelBudget(raw);
    const ratio =
      Math.min(devicePixelRatio, Math.sqrt(2020000 / (w * h))) *
      (run ? Math.sqrt(quality) : 1);
    draw(Math.round(w * ratio), Math.round(h * ratio));
    if (!clean) dock.draw();
    if (!id("loading").hidden) {
      id("loading").hidden = true;
      startHint.hidden = playing;
    }
  }
  requestAnimationFrame(tick);
}
window.onresize = () => {
  dirty = true;
};
document.fonts.ready.then(() => (dirty = true));
const dock = createDock(id("waveTypes"), s, {
  choose: selectExample,
  light: palette,
  view: changeView,
  mode: () => mode,
  pause,
  playing: () => playing,
  redraw: () => {
    dirty = true;
  },
  fill,
});
const webgl = sea.getContext("webgl2", { antialias: true });
const render = webgl && ocean(sea);
if (webgl) {
  const name = location.hash.slice(1).toLowerCase();
  const preset = waves.findIndex((w) => w.name.toLowerCase().replace("’", "") === name);
  selectExample(preset < 0 ? 2 : preset);
  changeView("orbit");
  dock.sync();
  requestAnimationFrame(tick);
} else {
  id("loading").textContent =
    "Wave Lab needs WebGL 2. Try a browser with hardware acceleration enabled.";
  id("top").hidden = id("bottom").hidden = progress.hidden = true;
}
