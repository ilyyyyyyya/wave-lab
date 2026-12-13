import {
  envelope,
  profile,
  sample,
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
  const scale = 1 + 0.32 * narrow;
  const framing = 1 + 0.18 * smooth(2, 3.3, aspect);
  const basic = s.kind > 0;
  let centre = basic
    ? [0, 0, 0]
    : [-0.1 - 0.38 * narrow, 0.46 + 0.075 * narrow, 0.46];
  if (s.shape) {
    const z =
      {
        roller: -1.19,
        wall: -0.13,
        double: 0.94,
        crumble: 0.22,
        split: 0,
        wedge: 0.13,
        close: 0.18,
      }[s.shape] ?? 0.46;
    const y =
      0.18 + 0.27 * (s.h / 3) ** 0.63 + (s.shape === "wedge" ? 0.07 : 0);
    centre = [
      s.shape === "barrel" ? -0.12 - 0.4 * narrow : 0,
      y + 0.075 * narrow,
      z,
    ];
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
    const z = mix(row[30], row[6], 0.52);
    const d = Math.max(
      s.shape ? 2.58 * Math.max(1, row[31]) : 2.64,
      2.98 / aspect,
      ((row[6] - row[30]) * 1.78) / aspect,
    );
    const middle = s.shape ? mix(row[7], row[31], 0.4) : 0.385;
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
    if (s.shape === "roller") x = -1.3;
    if (s.shape === "split") x = Math.max(0, f.pocket - 0.45 * s.peel);
    if (s.shape === "wedge") x = f.pocket;
    if (s.shape === "close" || s.shape === "wall") x = -1.4;
    const row = profile(s, f, x),
      base = row[7];
    let z =
      row[12] +
      mix(0.89, 0.47, smooth(0.52, 1, s.curl)) * f.scale +
      0.044 * sin(a * 3);
    if (s.shape === "double") z = row[12] + 0.44 * f.scale;
    let y =
      mix(
        base,
        row[31],
        s.shape === "double" ? 0.57 : mix(0.65, 0.394, smooth(0.52, 1, s.curl)),
      ) +
      0.024 * sin(a * 4);
    if (s.shape) {
      // As the lip drops below eye level, move into the opening between
      // the steep face and the falling sheet. A closeout has no exit.
      const fall =
        smooth(0.9, 0.55, (row[25] - base) / (row[31] - base)) *
        smooth(0.03, 0.24, (row[24] - row[12]) / f.scale);
      y = mix(y, mix(base, row[31], 0.4), fall);
      z = mix(z, mix(row[12], row[24], 0.5), fall);
      if (s.shape === "close") {
        z = Math.max(z, row[24] + 0.27);
        y = Math.max(y, base + 0.29);
      }
    }
    const aim = 0.12 + 0.085 * sin(a * 2) + pan;
    return {
      pos: [x, y, z],
      target: [
        x + cos(aim),
        y + tan(0.045 + 0.036 * sin(a * 3) + tilt),
        z + sin(aim),
      ],
      roll: 0.035 * sin(a * 3),
      fov: clamp(s.rideFov + narrow * 12, 46, 98),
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
  return around(yaw, pitch, dist * scale * framing, centre, basic ? 46 : 36);
}
export function section(ctx, s, w, h, view) {
  const row = profile(s, envelope(s), s.cut);
  const scale = h / (2 * tan((view.fov * PI) / 360) * (view.pos[0] - s.cut));
  const map = ([z, y]) => [
    w / 2 - (z - view.target[2]) * scale,
    h / 2 - (y - view.target[1]) * scale,
  ];
  const pt = (q) => map(sample(row, q));
  ctx.clearRect(0, 0, w, h);
  const fade = ctx.createLinearGradient(0, h * 0.18, 0, h);
  fade.addColorStop(0, "#128c93ea");
  fade.addColorStop(1, "#02182b");
  ctx.beginPath();
  ctx.moveTo(-5, pt(0)[1]);
  for (let q = 0; q < 6; q += 0.016) ctx.lineTo(...pt(q));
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
      ty = clamp(y + dy, 72, h - (w < 761 ? 122 : 82));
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
