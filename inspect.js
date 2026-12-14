import { envelope, profile, sample, surfaceHeight } from "./profile.js";

// The live profile in Wave info follows the same cut as Slice.
export function drawTrace(canvas, s) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  if (!w || !h) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const px = Math.round(w * dpr),
    py = Math.round(h * dpr);
  if (canvas.width !== px) canvas.width = px;
  if (canvas.height !== py) canvas.height = py;
  const ctx = canvas.getContext("2d");
  ctx.setTransform(px / w, 0, 0, py / h, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const frame = envelope(s);
  const row = profile(s, frame, s.cut ?? -0.35);
  const front = Math.max(row[6], row[24]),
    back = Math.min(row[12], row[30]);
  const unit = Math.min(
    (w * 0.72) / (front - back),
    (h * 0.78) /
      Math.max(row[31] - row[7], 0.74 * (s.shape ? (s.h / 3) ** 0.63 : 1)),
  );
  const x0 = 0.5 * (w + (front + back) * unit);
  const y0 = h * 0.5 + 0.5 * (row[7] + row[31]) * unit;
  const point = (q) => {
    let [z, y] = sample(row, q);
    // The plunging tip disappears on contact with the water below.
    if (q > 3 && q < 5) y = Math.max(y, surfaceHeight(row, z));
    return [x0 - z * unit, y0 - y * unit];
  };
  const crest = point(5);
  const steps = 12;
  ctx.lineJoin = ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-2, point(0)[1]);
  for (let j = 0; j <= 6 * steps; j++) ctx.lineTo(...point(j / steps));
  ctx.lineTo(w + 2, point(6)[1]);
  const fill = ctx.createLinearGradient(0, crest[1], 0, h);
  fill.addColorStop(0, "#ffffffed");
  fill.addColorStop(0.6, "#ffffff75");
  fill.addColorStop(1, "#ffffff08");
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.lineTo(w + 2, h);
  ctx.lineTo(-2, h);
  ctx.fillStyle = fill;
  ctx.fill();
}
