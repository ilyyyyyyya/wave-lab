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
  const a = TAU * s.phase;
  // In the tracking frame the line of impact advances and recedes over a section of reef.
  const peak = 1 - (0.5 + 0.5 * cos(a)) ** 1.65;
  const pocket =
    (0.48 - 2.4 * (1 - peak) ** 2 + 0.32 * sin(2 * a - 0.45)) * s.peel;
  const strength = s.curl * (0.23 + 0.77 * smooth(0.02, 0.51, peak));
  const scale = s.width * (3 / s.h) ** 0.55;
  return {
    a,
    peak,
    pocket,
    strength,
    scale,
    impact: smooth(0.5, 1, strength) * smooth(0.1, 0.85, peak),
  };
}

export function profile(s, frame, x, buf = new Float32Array(40), idx = 0) {
  const { a, peak, pocket, strength, scale } = frame;
  const d = x - pocket;
  const jitter =
    0.062 * sin(4.3 * x + 15 * a) +
    0.025 * sin(8.4 * x + 28 * a) +
    0.08 * sin(2.3 * x + 7 * a);
  const side = (d + jitter) / s.peel;
  const hollow = smooth(0.46, 0.98, s.curl);
  const spill =
    smooth(mix(0.58, -1.4, hollow), mix(-0.75, -2.75, hollow), side) *
    smooth(0.2, 0.47, strength);
  const bend =
    smooth(2.15, -0.22, side) * clamp(strength * 1.45) * mix(0.41, 1, hollow);
  const throwLen = clamp(
    strength * (0.23 + 0.96 * smooth(1.31, -1.46, side)),
    0,
    1.14,
  );
  const lip = throwLen * throwLen;

  const lump =
    0.027 * cos(3.4 * x + 11 * a) +
    0.021 * sin(6.5 * x + 22 * a) +
    0.04 * cos(1.7 * x + 5 * a);
  const wave =
    (0.69 + 0.31 * peak) *
    (0.88 + 0.12 * cos(0.85 * d) + lump) *
    (1 - 0.31 * spill);
  const rise = wave * (0.32 + 0.68 * exp(-0.042 * d * d));
  const away = smooth(3.2, 7.95, Math.abs(x));
  const lean =
    0.06 * sin(2.91 * x + 9 * a) +
    0.04 * sin(1.5 * x + 5 * a) -
    (0.075 * side * side) / (1 + 0.07 * side * side);
  const base = 0.185;
  const rr = scale * (1 + 0.045 * sin(2 * x + 6 * a));
  // Shore, trough, steep face, hollow, underside, falling lip, outer crest and backslope.
  function point(j, z, y, z2, y2, z3, y3) {
    const u = mix(mix(z, z2, bend), z3, spill);
    const v = mix(mix(y, y2, bend), y3, spill);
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
  const reach = 0.76 * throwLen;
  const lower =
    0.85 -
    0.86 * lip -
    0.016 * throwLen * sin(28 * x + 51 * a) -
    0.012 * throwLen * sin(39 * x + 73 * a);
  point(10, -1.56, 0.968, 0.39 + 0.49 * reach, 0.85, 0.86, 0.82);
  point(11, -1.66, 0.99, 0.39 + 0.9 * reach, lower + 0.5 * lip, 0.84, 0.87);
  point(12, -1.75, 0.997, 0.39 + reach, lower, 0.74, 0.88);
  point(
    13,
    -1.81,
    1,
    0.48 + 1.12 * reach,
    lower + 0.13 + 0.49 * lip,
    0.64,
    0.93,
  );
  point(14, -1.86, 1, 0.48 + 0.43 * reach, 1, 0.41, 1);
  point(15, -1.98, 1, 0.14, 1, 0.18, 1);
  point(16, -2.72, 1, -1.05, 1, -0.81, 1);
  point(17, -3.5, 0.185, -2.0, 0.185, -2.22, 0.185);
  point(18, -5, 0.185, -4.2, 0.185, -4.25, 0.185);
  buf[idx + 38] = throwLen * (1 - away);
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
