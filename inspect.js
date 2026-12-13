import { envelope, profile, sample, surfaceHeight, smooth } from "./profile.js";

// Look along the crest in the same direction as the 3D slice. Fit the
// section uniformly, so a hollow keeps its true aspect ratio on either canvas.
function render(canvas, s, small) {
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
    (w * (small ? 0.72 : 0.54)) / (front - back),
    (h * (small ? 0.78 : 0.61)) /
      Math.max(row[31] - row[7], 0.74 * (s.shape ? (s.h / 3) ** 0.63 : 1)),
  );
  const x0 = 0.5 * (w + (front + back) * unit);
  const y0 = h * (small ? 0.5 : 0.475) + 0.5 * (row[7] + row[31]) * unit;
  const point = (q) => {
    let [z, y] = sample(row, q);
    // The plunging tip disappears on contact with the water below.
    if (q > 3 && q < 5) y = Math.max(y, surfaceHeight(row, z));
    return [x0 - z * unit, y0 - y * unit];
  };
  const crest = point(5),
    lip = point(4),
    face = point(2),
    trough = point(1);
  const steps = small ? 12 : 36;
  ctx.lineJoin = ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-2, point(0)[1]);
  for (let j = 0; j <= 6 * steps; j++) ctx.lineTo(...point(j / steps));
  ctx.lineTo(w + 2, point(6)[1]);
  const fill = ctx.createLinearGradient(0, crest[1], 0, h);
  fill.addColorStop(0, small ? "#ffffffed" : "#60d7d89c");
  fill.addColorStop(0.6, small ? "#ffffff75" : "#299aaf51");
  fill.addColorStop(1, small ? "#ffffff08" : "#22758b08");
  ctx.strokeStyle = small ? "#fff" : "#c6f7f6";
  ctx.lineWidth = small ? 1.1 : 1.4;
  ctx.stroke();
  ctx.lineTo(w + 2, h);
  ctx.lineTo(-2, h);
  ctx.fillStyle = fill;
  ctx.fill();
  if (small) return;

  ctx.font = '500 12px "Inter Tight", system-ui, sans-serif';
  ctx.textBaseline = "middle";
  function mark(name, [x, y], side, by) {
    const tx = side < 0 ? 3 : w - 3;
    const end = tx - side * (ctx.measureText(name).width + 6);
    const bend = end - side * 10;
    ctx.strokeStyle = "#e2f5ff9e";
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(bend, by);
    ctx.lineTo(end, by);
    ctx.stroke();
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(x, y, 2.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#0d2734a6";
    ctx.stroke();
    ctx.textAlign = side < 0 ? "left" : "right";
    ctx.fillText(name, tx, by);
  }
  // The tip and crest merge into one landmark on a rounded swell.
  ctx.globalAlpha =
    smooth(0.37, 0.49, row[38]) *
    smooth(0.61, 0.48, row[39]) *
    smooth(0, 7, face[0] - lip[0]) *
    smooth(2, 7, lip[1] - crest[1]);
  if (ctx.globalAlpha) mark("Lip", lip, -1, Math.max(16, lip[1] - 29));
  ctx.globalAlpha = 1;
  mark("Crest", crest, 1, Math.max(12, crest[1] - 24));
  mark("Face", face, 1, Math.min(h - 14, face[1] + 23));
  mark("Trough", trough, -1, Math.min(h - 13, trough[1] + 30));
}

export function drawSection(canvas, s) {
  render(canvas, s, false);
}

export function drawTrace(canvas, s) {
  render(canvas, s, true);
}
