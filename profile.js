// One unit in the geometry is one nominal face height. +z points towards shore.
// A section is six cubic Beziers traced from shore to open ocean.
export const N = 1025,
  span = 8,
  TAU = Math.PI * 2,
  duration = 16;
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const mix = (a, b, u) => a + (b - a) * u;
export function smooth(a, b, x) {
  const u = clamp((x - a) / (b - a));
  return u * u * (3 - 2 * u);
}
const { sin, cos, exp } = Math;
export function envelope(s) {
  const phase = s.phase % 1;
  const a = TAU * phase;
  // In the tracking frame the line of impact advances and recedes over a section of reef.
  const peak = 1 - (0.5 + 0.5 * cos(a)) ** 1.65;
  let pocket =
    (0.48 - 2.4 * (1 - peak) ** 2 + 0.32 * sin(2 * a - 0.45)) * s.peel;
  // In the tracking view the shoulder runs down the reef during the break.
  // Reset only while the swell is rounded, before the next lip forms.
  const advance = smooth(0.04, 0.81, phase) - smooth(0.86, 1, phase);
  if (s.shape) pocket = (-0.82 + 2.17 * advance) * s.peel;
  if (s.shape === "split")
    pocket =
      0.13 + 1.52 * smooth(0.03, 0.71, phase) - 1.52 * smooth(0.85, 1, phase);
  if (s.shape === "bowl") pocket = -0.6 + 1.85 * advance;
  const strength =
    s.curl *
    (s.shape
      ? 0.32 +
        0.68 * smooth(0.04, 0.24, phase) * (1 - smooth(0.76, 0.94, phase))
      : 0.23 + 0.77 * smooth(0.02, 0.51, peak));
  const scale = s.width * (3 / s.h) ** (s.shape ? 0.27 : 0.55);
  return {
    a,
    peak,
    pocket,
    strength,
    phase,
    scale,
    impact: smooth(0.5, 1, strength) * smooth(0.1, 0.85, peak),
  };
}

// A spilling breaker keeps its face as the foam runs down it. The moving
// edge of the whitewater never pulls the water surface towards the beach.
function spillingProfile(s, { a, peak, pocket, scale }, x, buf, idx) {
  const away = smooth(3.2, 7.95, Math.abs(x));
  const curl = smooth(0.1, 1.16, s.curl);
  const d = x + 0.38 * cos(a);
  const rise =
    (s.h / 3) ** 0.63 *
    (0.68 + 0.32 * peak) *
    (0.44 +
      0.56 * exp(-0.105 * d * d) +
      0.022 * sin(2.5 * x + 3 * a) +
      0.009 * sin(5.8 * x + 5 * a));
  const offset =
    0.07 * sin(a - 1.2) + 0.032 * sin(1.8 * x + 2 * a) - 0.032 * d * d;
  const width = scale * (1 + 0.018 * sin(1.4 * x + 2 * a));
  // Steepen the upper face as curl increases, always keeping the crest
  // behind the slope. Both sides of the ridge meet with a horizontal tangent.
  const push = 0.27 * (curl - 0.5) + 0.08 * (peak - 0.7);
  function point(j, z, y) {
    buf[idx + 2 * j] = mix(offset + width * z, 3.5 - j / 3, away);
    buf[idx + 2 * j + 1] = 0.185 + (y - 0.185) * rise * (1 - away);
  }
  point(0, 3, 0.185);
  point(1, 1.8, 0.185);
  point(2, 1.34, 0);
  point(3, 0.87, 0);
  point(4, 0.55, 0);
  point(5, 0.26, 0.18);
  point(6, 0.105 + 0.24 * push, 0.41);
  point(7, 0.005 + 0.46 * push, 0.56);
  point(8, -0.05 + 0.66 * push, 0.68);
  point(9, -0.09 + 0.8 * push, 0.76);
  point(10, -0.12 + 0.9 * push, 0.82);
  point(11, -0.15 + push, 0.88);
  point(12, -0.18 + push, 0.92);
  point(13, -0.21 + push, 0.96);
  point(14, -0.26 + push, 1);
  point(15, -0.36 + push, 1);
  point(16, -1.2, 1);
  point(17, -2.55, 0.185);
  point(18, -4.2, 0.185);
  const side = (x - pocket + 0.09 * sin(3.5 * x + 3 * a)) / s.peel;
  const spill = smooth(0.61, -0.66, side) * smooth(-3.2, -1.5, side);
  buf[idx + 38] = (0.08 + 0.11 * curl) * (1 - away);
  buf[idx + 39] = spill * smooth(0.18, 0.77, peak) * (1 - away);
  return buf;
}

// At the end of a plunge the hollow pinches shut at the waterline.
// The remaining volume rolls shoreward in a low, rounded front.
const roller = [
  3, 0.185, 2.45, 0.185, 1.72, 0.09, 1.52, 0.09,
  1.43, 0.09, 1.4, 0.11, 1.38, 0.12,
  1.36, 0.13, 1.34, 0.14, 1.32, 0.14,
  1.31, 0.14, 1.3, 0.13, 1.29, 0.12,
  1.31, 0.47, 1.21, 0.81, 0.91, 0.81,
  0.53, 0.81, -1.98, 0.185, -4.25, 0.185,
];

export function profile(s, frame, x, buf = new Float32Array(40), idx = 0) {
  if (s.shape === "crumble") return spillingProfile(s, frame, x, buf, idx);
  const { a, peak, pocket, strength, scale } = frame;
  const d = x - pocket;
  const shape = s.shape;
  // A concentrated peak, then a second, smaller lift down the line.
  const bowl =
    shape === "bowl"
      ? exp(-1.48 * d * d) + 0.47 * exp(-3.2 * (d - 1.5) ** 2)
      : 0;
  const jitter =
    0.062 * sin(4.3 * x + 15 * a) +
    0.025 * sin(8.4 * x + 28 * a) +
    0.08 * sin(2.3 * x + 7 * a);
  let side = (d + jitter) / s.peel;
  if (shape === "split")
    side = (Math.hypot(x, 0.09) - pocket + 0.43 * jitter) / s.peel;
  if (shape === "bowl") side -= 0.32 * bowl;
  if (shape === "wall") side = 0.08 + 0.34 * d - 0.37 * peak + 0.24 * jitter;
  const hollow = smooth(0.46, 0.98, s.curl);
  const split = shape === "split";
  const falling = smooth(
    mix(0.58, split ? -0.66 : -1.4, hollow),
    mix(-0.75, split ? -1.37 : -2.75, hollow),
    side,
  );
  const breaking = shape
    ? smooth(0.13, 0.47, strength) * smooth(0.05, 0.39, peak)
    : smooth(0.2, 0.47, strength);
  // The last section closes along the reef. Time the front in fixed crest
  // coordinates, so ripples and the moving camera cannot reverse its travel.
  const t = frame.phase;
  const along = split ? Math.hypot(x, 0.09) : x;
  const delay = shape === "wall" ? 0.035 * x : 0.062 * along;
  const age = t - (split ? 0.565 : 0.641) - clamp(delay, -0.055, 0.108)
    - 0.008 * sin(4.3 * x + 0.2) - 0.004 * sin(9.1 * x);
  const edge = shape === "wall" ? 3.45 : shape === "bowl" ? 1.68 : 2.25;
  const active = shape
    ? smooth(edge + 0.55, edge - 0.57, along) * smooth(-4.45, -2.25, x)
    : 0;
  const spent = smooth(0.84, 0.96, t);
  const closing = active * smooth(-0.066, 0.006, age) * (1 - spent);
  const plunge = closing * smooth(0.38, 0.73, s.curl) * (1 - smooth(0.79, 0.85, t));
  // Hold the toe down through contact. The roof falls only after the lip
  // hits, and the face loses height behind the advancing whitewater.
  const release = active * smooth(0.012, 0.105, age);
  const spill = mix(falling * breaking, 1, release) * (1 - spent);
  const earlySpill = falling * breaking * (1 - spent);
  const bend0 =
    smooth(2.15, -0.22, side) * clamp(strength * 1.45) * mix(0.41, 1, hollow);
  const bend = mix(bend0, 1, plunge);
  const freeThrow = clamp(
    strength * (0.23 + 0.96 * smooth(1.31, -1.46, side)),
    0,
    1.14,
  );
  const throwLen = mix(freeThrow, Math.max(1.064, freeThrow), plunge);
  const lip = throwLen * throwLen;

  const lump =
    0.027 * cos(3.4 * x + 11 * a) +
    0.021 * sin(6.5 * x + 22 * a) +
    0.04 * cos(1.7 * x + 5 * a);
  const wave =
    (0.69 + 0.31 * peak) *
    (0.88 + 0.12 * cos(0.85 * d) + lump) *
    (1 - 0.31 * spill);
  let rise = wave * (0.32 + 0.68 * exp(-0.042 * d * d));
  if (shape === "split")
    rise =
      (0.75 + 0.25 * peak) *
      (0.32 + 0.74 * exp(-0.194 * x * x) + lump * 0.38) *
      (1 - 0.24 * spill);
  if (shape === "wall")
    rise = (0.79 + 0.21 * peak) * (0.99 + lump * 0.48) * (1 - 0.19 * spill);
  if (shape === "bowl") rise *= 0.77 + 0.5 * bowl;
  if (shape) {
    const decay = Math.max(
      smooth(0.025, 0.205, age) * active,
      0.84 * smooth(split ? 0.61 : 0.675, 0.835, t),
    ) * (1 - smooth(0.918, 1, t));
    rise *= (s.h / 3) ** 0.63 * (1 - 0.87 * decay);
  }
  const away = smooth(3.2, 7.95, Math.abs(x));
  let lean =
    0.06 * sin(2.91 * x + 9 * a) +
    0.04 * sin(1.5 * x + 5 * a) -
    (0.075 * side * side) / (1 + 0.07 * side * side);
  if (shape === "bowl") lean -= 0.37 * bowl;
  if (shape === "split") lean = 0.18 - 0.15 * Math.hypot(x, 0.09) + 0.12 * lean;
  lean += (0.21 * release + 0.34 * smooth(0.08, 0.245, age) * active) * (1 - spent);
  const base = 0.185;
  const rr = scale * (1 + 0.045 * sin(2 * x + 6 * a));
  const roll = release * (1 - spent);
  // Shore, trough, steep face, hollow, underside, falling lip, outer crest and backslope.
  function point(j, z, y, z2, y2, z3, y3) {
    let u = mix(mix(z, z2, bend), z3, earlySpill);
    let v = mix(mix(y, y2, bend), y3, earlySpill);
    if (roll > 0) {
      u = mix(u, roller[2 * j], roll);
      v = mix(v, roller[2 * j + 1], roll);
    }
    buf[idx + 2 * j] = mix(lean + rr * u, 0.5 + (1 - j / 18) * 6 - 3, away);
    buf[idx + 2 * j + 1] = mix(base + (v - base) * rise, base, away);
  }
  point(0, 3, 0.185, 3, 0.185, 3, 0.185);
  point(1, 1.52, 0.185, 1.65, 0.185, 2.45, 0.185);
  point(2, 1, 0.0, 1, 0.0, 2, 0.19);
  point(3, 0.55, 0, 0.52, 0, 1.85, 0.21);
  point(4, 0.06, 0, 0.24, 0, 1.52, 0.27);
  point(5, -0.28, 0.23, -0.012, 0.15, 1.64, 0.41);
  point(6, -0.62, 0.46, -0.005, 0.445, 1.34, 0.54);
  point(7, -0.92, 0.67, 0, 0.65, 1.21, 0.67);
  point(8, -1.2, 0.84, 0.165, 0.85, 1.24, 0.72);
  point(9, -1.45, 0.93, 0.39, 0.85, 0.94, 0.79);
  // A thrown sheet travels forward as gravity bends it down. The outer
  // surface thins towards the ragged free edge. Cap penetration after contact.
  const tear = 0.014 * sin(53 * x + 25 * a) + 0.009 * cos(77 * x + 29 * a);
  const reach = (0.76 + tear) * throwLen;
  const lower =
    Math.max(-0.105, 0.85 - 0.86 * lip) +
    tear * throwLen -
    0.016 * throwLen * sin(28 * x + 51 * a) -
    0.012 * throwLen * sin(39 * x + 73 * a);
  point(10, -1.56, 0.968, 0.39 + 0.49 * reach, 0.85, 0.86, 0.82);
  point(11, -1.66, 0.99, 0.39 + 0.78 * reach, lower + 0.52 * lip, 0.84, 0.87);
  point(12, -1.75, 0.997, 0.39 + reach, lower, 0.74, 0.88);
  point(
    13,
    -1.81,
    1,
    0.46 + 1.06 * reach,
    lower + 0.11 + 0.46 * lip,
    0.64,
    0.93,
  );
  point(14, -1.86, 1, 0.48 + 0.43 * reach, 1, 0.41, 1);
  point(15, -1.98, 1, 0.14, 1, 0.18, 1);
  point(16, -2.72, 1, -1.05, 1, -0.81, 1);
  point(17, -3.5, 0.185, -2.0, 0.185, -2.22, 0.185);
  point(18, -5, 0.185, -4.2, 0.185, -4.25, 0.185);
  buf[idx + 38] = throwLen * (1 - away) * (1 - roll);
  buf[idx + 39] = spill * (1 - away);
  return buf;
}
export function sample(row, q) {
  const section = Math.min(5, Math.floor(q));
  const u = q - section,
    b = 1 - u,
    i = section * 6;
  return [0, 1].map(
    (j) =>
      row[i + j] * b * b * b +
      3 * row[i + j + 2] * b * b * u +
      3 * row[i + j + 4] * b * u * u +
      row[i + j + 6] * u * u * u,
  );
}

// Find the height of the receiving surface directly under the lip. The first
// Bezier runs monotonically from shore to trough, so it can be inverted.
// This is in model space, before small wind ripples are added.
export function surfaceHeight(row, z) {
  if (z <= row[6]) return row[7];
  if (z >= row[0]) return row[1];
  let lo = 0,
    hi = 1;
  for (let j = 0; j < 8; j++) {
    const t = (hi + lo) * 0.5,
      v = 1 - t;
    const x =
      v * v * v * row[0] +
      3 * v * v * t * row[2] +
      3 * v * t * t * row[4] +
      t * t * t * row[6];
    if (x > z) lo = t;
    else hi = t;
  }
  const t = (lo + hi) * 0.5,
    v = 1 - t;
  return (
    v * v * v * row[1] +
    3 * v * v * t * row[3] +
    3 * v * t * t * row[5] +
    t * t * t * row[7]
  );
}
export function landing(row, out = new Float32Array(4)) {
  const z = Math.max(row[6], row[24]);
  const y = surfaceHeight(row, z);
  const gap = (row[25] - y) / Math.max(0.1, row[31] - row[7]);
  out[0] = z;
  out[1] = y;
  out[2] = smooth(0.7, 0.96, row[38]) * smooth(0.035, -0.045, gap);
  out[3] = row[39];
  return out;
}

// Rebuild a short history from the same profile at earlier times. Playback,
// reverse scrubbing and export agree, independent of the device's frame rate.
export const traceWidth = 321,
  traceSteps = 7,
  traceSpan = 0.1;
export function impactHistory(s, output) {
  const row = new Float32Array(40),
    hit = new Float32Array(4);
  let i = 0;
  for (let j = 0; j < traceSteps; j++) {
    const t = s.phase - (j * traceSpan) / (traceSteps - 1);
    const frame = envelope({ ...s, phase: t - Math.floor(t) });
    for (let k = 0; k < traceWidth; k++) {
      const x = (k / (traceWidth - 1) - 0.5) * 10;
      profile(s, frame, x, row);
      landing(row, hit);
      output.set(hit, i);
      i += 4;
    }
  }
  return output;
}
