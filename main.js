import { ocean } from "./ocean.js";
const $ = (s) => document.querySelector(s),
  id = (s) => $("#" + s);
const paths = {
  wave: "M1 17 Q6 18 10 10 T23 7 Q14 6 16 12 Q18 17 23 13 M1 20 Q10 20 13 10 M10 20 Q13 18 14 15 Q17 21 23 17",
  play: "M6 3L21 12 6 21Z",
  pause: "M8 5V19 M16 5V19",
  reset: "M4 11a8 8 0 1 1 2 7 M4 5v6h6",
  camera: "M2 7h5l2-3h6l2 3h5v13H2Z M16 13a4 4 0 1 0-8 0 4 4 0 1 0 8 0",
  full: "M3 9V3H9 M15 3H21V9 M21 15V21H15 M9 21H3V15",
  orbit: "M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M3 18C-4 11 20 0 21 6S4 22 3 18Z",
  sun: "M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0 M12 1v2 M12 21v2 M1 12h2 M21 12h2 M4 4l2 2 M18 18l2 2 M20 4l-2 2 M6 18l-2 2",
  ride: "M2 11L22 2 14 22 11 14Z M11 14L22 2",
  motion: "M2 8h13a3 3 0 1 0-3-3 M4 12h15a2 2 0 1 1-2 2 M2 16h8a3 3 0 1 1-3 3",
  inspect: "M12 2L22 7 12 12 2 7Z M2 12L12 17 22 12 M2 17L12 22 22 17",
  adjust:
    "M2 7h4m4 0h12M2 17h12m4 0h4 M10 7a2 2 0 1 0-4 0 2 2 0 1 0 4 0 M18 17a2 2 0 1 0-4 0 2 2 0 1 0 4 0",
  close: "M5 5L19 19M19 5L5 19",
};
const icon = (k) =>
  '<svg viewBox="0 0 24 24"><path d="' + paths[k] + '"/></svg>';
document.querySelectorAll("[data-i]").forEach((b) => {
  b.innerHTML = icon(b.dataset.i) + b.innerHTML;
  if (b.title) b.setAttribute("aria-label", b.title);
});
const canvas = $("canvas"),
  render = ocean(canvas),
  panel = id("panel");
const waves = [
  ["Reef", 3, 1, 0.85, 1],
  ["Point", 2, 0.63, 0.5, 0.55],
  ["Slab", 4, 1.13, 1.22, 1.3],
  ["Swell", 1.65, 0.06, 1.7, 0.15],
];
const lights = [
  ["Lagoon", "002838", "12dcca", "e1f5f8", "397eb6", "fffdf2", -0.32, 0.32],
  ["Sunset", "102338", "32a798", "ffb485", "625d91", "ffe0ab", -0.34, 0.115],
  ["Squall", "081922", "598d87", "a5bbc3", "24374c", "d1dde2", 1, 0.48],
  ["Moonlight", "020b1a", "157999", "44628c", "030918", "c3eaff", -0.56, 0.29],
];
let s = {},
  wi,
  li,
  mode,
  open = "",
  paused = false,
  film = false,
  drag,
  clock = 0;
function wave(i) {
  wi = i;
  let [name, h, curl, chop, wind] = waves[i];
  Object.assign(s, { h, curl, chop, wind });
  $("#waves b").textContent = name;
  $("#waves img").src = "wave" + i + ".jpg";
}
function light(i) {
  li = i;
  let [name, ...values] = lights[i];
  ["deep", "crest", "horizon", "zenith", "beam", "az", "el"].forEach(
    (k, j) =>
      (s[k] =
        j < 5
          ? values[j].match(/../g).map((x) => parseInt(x, 16) / 255)
          : values[j]),
  );
  $("#lights b").textContent = name;
  $("#lights img").src = "light" + i + ".jpg";
}
function home() {
  Object.assign(s, {
    yaw: 0.88,
    pitch: 0.145,
    d: 7.7,
    viewMode: 0,
    cut: -1,
    pan: 0,
    tilt: 0,
  });
}
function reset() {
  home();
  wave(0);
  light(0);
  s.t = 0;
  s.speed = 0.55;
  pause(false);
  tool("orbit");
  show("");
}
function pause(v) {
  paused = v;
  let b = id("pause");
  b.innerHTML = icon(v ? "play" : "pause");
  b.title = v ? "Play" : "Pause";
  b.setAttribute("aria-label", b.title);
}
function tool(k) {
  mode = k;
  document
    .querySelectorAll("nav button")
    .forEach((b) => b.classList.toggle("on", b.id === k));
  if (k === "ride") {
    s.pan = s.tilt = 0;
    show("");
  }
  $(".hint").textContent =
    k === "ride"
      ? "Drag to look around"
      : k === "sun"
        ? "Drag to move the sun"
        : innerWidth < 780
          ? "Drag to orbit · Pinch to zoom"
          : "Drag to orbit · Scroll to zoom";
  hint();
}
let timer;
function hint() {
  clearTimeout(timer);
  $(".hint").hidden = !!open;
  timer = setTimeout(() => ($(".hint").hidden = true), 3600);
}
function show(k) {
  if (open === "inspect" && k !== "inspect") home();
  open = k;
  panel.innerHTML = "";
  hint();
  document
    .querySelectorAll(".bar button")
    .forEach((b) => b.classList.toggle("on", b.id === k));
  function range(name, key, min, max, unit = "") {
    let label = document.createElement("label");
    label.innerHTML =
      name +
      '<input type="range" step=".01" min="' +
      min +
      '" max="' +
      max +
      '" value="' +
      s[key] +
      '"><output></output>';
    let input = label.children[0];
    input.oninput = () => {
      s[key] = +input.value;
      label.lastChild.value = s[key].toFixed(2) + unit;
    };
    input.oninput();
    panel.append(label);
  }
  if (k === "waves" || k === "lights") {
    let w = k === "waves";
    panel.classList.add("tiles");
    (w ? waves : lights).forEach(([name], i) => {
      let b = document.createElement("button");
      b.innerHTML =
        '<img alt="" src="' + (w ? "wave" : "light") + i + '.jpg">' + name;
      b.classList.toggle("on", i === (w ? wi : li));
      b.onclick = () => {
        (w ? wave : light)(i);
        show("");
      };
      panel.append(b);
    });
  } else panel.classList.remove("tiles");
  if (k === "adjust") {
    range("Height", "h", 1, 5, " m");
    range("Curl", "curl", 0, 1.15);
    range("Texture", "chop", 0.1, 2);
  }
  if (k === "motion") {
    range("Speed", "speed", 0, 2, "×");
    range("Spray", "wind", 0, 2);
    range("Phase", "t", 0, Math.max(50, Math.ceil(s.t + 5)), " s");
    panel.lastChild
      .querySelector("input")
      .addEventListener("input", () => pause(true));
  }
  if (k === "inspect") {
    tool("orbit");
    s.yaw = 1.47;
    s.pitch = 0.12;
    s.viewMode = 1;
    s.d = 8;
    panel.innerHTML =
      '<div class="row"><button class="on">Section</button><button>Normals</button></div>';
    panel.querySelectorAll("button").forEach(
      (b, i) =>
        (b.onclick = () => {
          s.viewMode = i + 1;
          panel.querySelector(".on").classList.remove("on");
          b.classList.add("on");
        }),
    );
    range("Slice", "cut", -6, 5, " m");
  }
  if (k === "brand")
    panel.innerHTML =
      "Wave Lab &nbsp; / &nbsp; Procedural ocean in WebGL 2<br><br>O &nbsp; Orbit &nbsp; · &nbsp; S &nbsp; Sun &nbsp; · &nbsp; R &nbsp; Ride<br><br>Space &nbsp; Pause &nbsp; · &nbsp; H &nbsp; Hide &nbsp; · &nbsp; Esc &nbsp; Return";
}
function hide(v) {
  $("main").hidden = v;
  id("exit").hidden = !v;
  if (!v) film = false;
}
for (let k of ["orbit", "ride", "sun"]) id(k).onclick = () => tool(k);
for (let k of ["waves", "lights", "adjust", "motion", "inspect", "brand"])
  id(k).onclick = () => show(open === k ? "" : k);
id("pause").onclick = () => pause(!paused);
id("reset").onclick = reset;
id("full").onclick = () => hide(true);
id("exit").onclick = () => hide(false);
id("film").onclick = () => {
  show("");
  clock = 0;
  film = true;
  pause(false);
  hide(true);
};
id("photo").onclick = () => {
  let a = document.createElement("a");
  a.href = canvas.toDataURL();
  a.download = "wave-lab.png";
  a.click();
};
onkeydown = (e) => {
  if (e.key === "Escape") {
    hide(false);
    show("");
    tool("orbit");
  } else if (e.key === "h") hide(!$("main").hidden);
  else if (e.code === "Space") {
    e.preventDefault();
    pause(!paused);
  } else if ("osr".includes(e.key))
    tool({ o: "orbit", s: "sun", r: "ride" }[e.key]);
};
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const fingers = new Map();
function pinch() {
  let [a, b] = fingers.values();
  return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
}
canvas.onpointerdown = (e) => {
  if (film) hide(false);
  canvas.setPointerCapture(e.pointerId);
  fingers.set(e.pointerId, e);
  if (open !== "inspect") show("");
};
canvas.onpointerup = canvas.onpointercancel = (e) =>
  fingers.delete(e.pointerId);
canvas.onpointermove = (e) => {
  let a = fingers.get(e.pointerId);
  if (!a) return;
  let prev = fingers.size === 2 ? pinch() : 0;
  fingers.set(e.pointerId, e);
  if (prev) {
    s.d = clamp((s.d * prev) / pinch(), 2, 32);
    return;
  }
  let x = (e.clientX - a.clientX) * 0.006,
    y = (e.clientY - a.clientY) * 0.006;
  if (mode === "sun" || e.buttons === 2) {
    s.az -= x;
    s.el = clamp(s.el - y, 0.015, 1.55);
  } else if (mode === "ride") {
    s.pan -= x;
    s.tilt = clamp(s.tilt + y, -1.3, 1.3);
  } else {
    s.yaw -= x;
    s.pitch = clamp(s.pitch + y, -0.11, 1.52);
  }
};
canvas.oncontextmenu = (e) => e.preventDefault();
canvas.onwheel = (e) => (s.d = clamp(s.d * Math.exp(e.deltaY * 0.001), 2, 32));
function draw(w, height) {
  let { az, el, yaw, pitch, d, h, pan, tilt, t } = s;
  let target = [0, h * 0.49, 1.36];
  d *= Math.max(1, Math.min(1.53, (0.93 * height) / w));
  let ride = mode === "ride";
  if (film) {
    let c = clock % 24;
    ride = c > 15;
    if (!ride) {
      yaw = 0.35 + c * 0.073;
      pitch = 0.54 - 0.035 * c;
      d = 13 - c * 0.63;
    } else {
      pan = 0.22 * Math.sin(c);
      tilt = 0.07 * Math.sin(c * 2);
    }
  }
  let pos = target.map(
    (x, i) =>
      x +
      d *
        [
          Math.sin(yaw) * Math.cos(pitch),
          Math.sin(pitch),
          Math.cos(yaw) * Math.cos(pitch),
        ][i],
  );
  if (ride) {
    pos = [
      -4.1 + 1.6 * Math.sin(t * 0.75),
      h * 0.36 + 0.07 * Math.sin(t * 2),
      1.42 + 0.12 * Math.cos(t),
    ];
    target = [
      pos[0] + Math.cos(pan),
      pos[1] + Math.tan(tilt),
      pos[2] + Math.sin(pan),
    ];
  }
  s.lightDir = [
    Math.sin(az) * Math.cos(el),
    Math.sin(el),
    -Math.cos(az) * Math.cos(el),
  ];
  render(s, pos, target, w, height);
}
reset();
let last = performance.now();
function tick(now) {
  let dt = Math.min(0.09, (now - last) / 1000);
  last = now;
  if (!paused) {
    s.t += dt * s.speed;
    clock += dt;
    if (open === "motion") {
      let l = panel.lastChild;
      l.children[0].value = s.t;
      l.lastChild.value = s.t.toFixed(2) + " s";
    }
  }
  let scale = Math.min(
    devicePixelRatio,
    Math.sqrt(2100000 / (innerWidth * innerHeight)),
  );
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  draw(Math.floor(innerWidth * scale), Math.floor(innerHeight * scale));
  requestAnimationFrame(tick);
}
if (location.hash === "#thumbs")
  window.thumbs = () =>
    [wave, light].flatMap((fn) =>
      waves.map((_, i) => {
        reset();
        fn(i);
        draw(320, 192);
        return canvas.toDataURL("image/jpeg", 0.91);
      }),
    );
else requestAnimationFrame(tick);
