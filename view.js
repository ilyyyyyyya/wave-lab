import {
  envelope,
  profile,
  sample,
  surfaceHeight,
  clamp,
  mix,
  smooth,
  TAU,
} from "./profile.js";
const { sin, cos, tan, PI } = Math;
export function getView(s, mode, aspect, film) {
  const { yaw, pitch, dist, pan, tilt } = s;
  const f = envelope(s),
    a = f.a;
  const narrow = clamp((1.54 - aspect) / 0.84);
  const portrait = s.shape ? smooth(0.94, 0.44, aspect) : 0;
  const scale = 1 + 0.32 * narrow;
  const framing = 1 + 0.18 * smooth(2, 3.3, aspect);
  const basic = s.kind > 0;
  let centre = basic
    ? [0, 0, 0]
    : [-0.1 - 0.38 * narrow, 0.46 + 0.075 * narrow, 0.46];
  if (s.shape) {
    const hollow = s.shape === "barrel" || s.shape === "bowl";
    const z =
      {
        wall: -0.13 + 0.46 * portrait,
        crumble: 0.22,
        split: 0,
      }[s.shape] ?? 0.46;
    const y = 0.18 + 0.27 * (s.h / 3) ** 0.63;
    centre = [
      hollow ? -0.12 - 0.4 * narrow : 0,
      y + 0.075 * narrow,
      z + (hollow ? 0.22 * narrow + 0.17 * portrait : 0),
    ];
    // The lip and the open shoulder sit on opposite sides of a tall crop.
    if (s.shape === "wall") centre[0] -= 0.9 * portrait;
    if (s.shape === "crumble") centre[0] += 0.3 * portrait;
    if (hollow)
      centre[0] +=
        portrait *
        (0.58 * clamp(f.pocket, -0.55, 1) - (s.shape === "bowl" ? 0.12 : 0.5));
    if (s.shape === "bowl") {
      centre[0] += portrait * (0.53 + 0.21 * f.pocket);
      centre[2] -= 0.4 * portrait;
    }
  }
  function around(y, p, d, focus, fov) {
    const r = d * cos(p);
    const eye = focus[1] + d * sin(p);
    const floor = basic ? 0.33 : 0.35 + 0.76 * smooth(0.28, -0.28, cos(y));
    return {
      pos: [focus[0] + r * sin(y), Math.max(eye, floor), focus[2] + r * cos(y)],
      target: focus,
      fov,
    };
  }
  if (mode === "slice" && film === null) {
    const row = profile(s, f, s.cut);
    const z = mix(row[30], Math.max(row[6], row[24]), 0.5);
    const d = Math.max(
      s.shape ? 2.58 * Math.max(1, row[31]) : 2.64,
      2.98 / aspect,
      (Math.max(Math.abs(row[6] - row[30]), Math.abs(row[24] - row[30])) *
        1.96) /
        aspect,
    );
    const middle = s.shape ? mix(row[7], row[31], 0.48) : 0.385;
    return {
      pos: [s.cut + d, middle, z],
      target: [s.cut, middle, z],
      fov: 39,
      roll: 0,
    };
  }
  function ride() {
    let x =
      f.pocket -
      mix(0.04, 0.89, smooth(0.52, 1, s.curl)) * s.peel +
      0.09 * sin(a * 2);
    if (s.shape === "split") x = Math.max(0, f.pocket - 0.45 * s.peel);
    if (s.shape === "wall") x = -1.4;
    if (s.shape === "crumble") x = -0.44 - 0.44 * cos(a);
    // Run ahead of the closing section and look back along the shoulder.
    // Following the same cross-section all the way would trap the camera
    // between the falling lip and the rising water in the trough.
    const exit = {
      barrel: 2.84, wall: 4.26, bowl: 2.38, split: 2.86,
    }[s.shape];
    const glide = exit
      ? smooth(0.55, s.shape === "split" ? 0.682 : 0.734, f.phase)
        * (1 - smooth(0.825, 0.99, f.phase))
      : 0;
    if (glide) x = mix(x, exit, glide);
    const row = profile(s, f, x),
      base = row[7];
    let z =
      row[12] +
      mix(0.89, 0.47, smooth(0.52, 1, s.curl)) * f.scale +
      0.044 * sin(a * 3);
    let y =
      mix(base, row[31], mix(0.65, 0.394, smooth(0.52, 1, s.curl))) +
      0.024 * sin(a * 4);
    if (s.shape === "crumble") {
      // Stay off the shoulder as the whitewater passes. Following the
      // foam would also follow its return to the start of the loop.
      y = mix(base, row[31], 0.63) + 0.008 * sin(a * 2);
      z = row[12] + 0.53 * f.scale;
    } else if (s.shape) {
      // As the lip drops below eye level, move into the opening between
      // the steep face and the falling sheet.
      const fall =
        smooth(0.9, 0.55, (row[25] - base) / (row[31] - base)) *
        smooth(0.03, 0.24, (row[24] - row[12]) / f.scale);
      y = mix(y, mix(base, row[31], 0.4), fall);
      z = mix(z, mix(row[12], row[24], 0.5), fall);
    }
    // Keep the face in view when a phone crops the sides of the ride.
    const towardFace = {
      crumble: 0.63 + 0.39 * portrait,
      wall: 0.31 * portrait,
      split: 0.48 * portrait,
      barrel: 0.16 * portrait,
      bowl: 0.16 * portrait,
    };
    const turn = glide * smooth(0.665, 0.755, f.phase);
    z += turn * 1.46 * f.scale;
    y += turn * 0.23;
    const aim = 0.12 + 0.085 * sin(a * 2) + pan
      - (towardFace[s.shape] || 0) - 0.85 * glide - 1.46 * turn;
    return {
      pos: [x, y, z],
      target: [
        x + cos(aim),
        y + tan(0.045 + 0.036 * sin(a * 3) + tilt),
        z + sin(aim),
      ],
      roll: 0.035 * sin(a * 3),
      fov: clamp(s.rideFov + narrow * 12 + portrait * 12, 46, 105),
    };
  }
  if (film !== null) {
    // Three shots: travel along the shoulder, a low pass, then the inside.
    let u = film % 24;
    if (u < 9)
      return around(
        0.26 + 0.091 * u,
        0.57 - 0.056 * u,
        (5.1 - 0.27 * u) * scale,
        centre,
        37,
      );
    if (u < 16)
      return around(
        1.21 - 0.084 * (u - 9),
        0.015 + 0.026 * (u - 9),
        (2.55 + 0.08 * cos(u)) * scale,
        centre,
        33,
      );
    return ride();
  }
  if (mode === "ride") return ride();
  const along = { wall: 0.26, barrel: 0.12, bowl: 0.12, split: 0.24 };
  const shoulders = s.shape === "split" ? 1 + 0.12 * portrait : 1;
  return around(
    yaw + (along[s.shape] || 0) * portrait,
    pitch,
    dist * scale * framing * shoulders,
    centre,
    basic ? 46 : 36,
  );
}
export function section(ctx, s, w, h, view) {
  const row = profile(s, envelope(s), s.cut);
  const scale = h / (2 * tan((view.fov * PI) / 360) * (view.pos[0] - s.cut));
  const map = ([z, y]) => [
    w / 2 - (z - view.target[2]) * scale,
    h / 2 - (y - view.target[1]) * scale,
  ];
  // The jet keeps travelling into the water. Only outline its part in air.
  const pt = (q) => {
    const [z, y] = sample(row, q);
    return map([z, q > 3 && q < 5 ? Math.max(y, surfaceHeight(row, z)) : y]);
  };
  ctx.clearRect(0, 0, w, h);
  const fade = ctx.createLinearGradient(0, h * 0.18, 0, h);
  fade.addColorStop(0, "#128c93ea");
  fade.addColorStop(1, "#02182b");
  ctx.beginPath();
  ctx.moveTo(-5, pt(0)[1]);
  for (let j = 0; j <= 384; j++) ctx.lineTo(...pt(j / 64));
  ctx.lineTo(w + 5, pt(6)[1]);
  ctx.lineTo(w + 5, h);
  ctx.lineTo(-5, h);
  ctx.closePath();
  ctx.fillStyle = fade;
  ctx.fill();
  ctx.strokeStyle = "#edfffd";
  ctx.lineWidth = 1.7;
  ctx.stroke();
  const lip = pt(4),
    trough = pt(1),
    crest = pt(5);
  function tag(name, [x, y], dx, dy) {
    const tx = clamp(x + dx, 43, w - 44),
      ty = clamp(
        y + dy,
        s.shape && w <= 735 && h > 520 ? 143 : 72,
        h - (s.shape && h > 520 ? 126 : 88),
      );
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(x, y, 3, 0, TAU);
    ctx.fill();
    ctx.font = '500 13px "Inter Tight", sans-serif';
    const len = ctx.measureText(name).width + 18;
    ctx.fillStyle = "#071920db";
    ctx.beginPath();
    ctx.roundRect(tx - len / 2, ty - 12, len, 24, 5);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.textAlign = "center";
    ctx.fillText(name, tx, ty + 4);
  }
  if (row[38] > 0.39 && row[39] < 0.6) tag("Lip", lip, -54, -26);
  tag("Crest", crest, 65, 25);
  tag("Face", pt(2), 55, 20);
  tag("Trough", trough, 58, 18);
}
