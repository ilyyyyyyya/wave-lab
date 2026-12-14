import { envelope, profile, sample, surfaceHeight, landing, smooth } from "./profile.js";

// A fixed screen of thresholds keeps the dots still as the water moves.
const bayer = [
   0,  8,  2, 10,
  12,  4, 14,  6,
   3, 11,  1,  9,
  15,  7, 13,  5,
];

function dither(ctx, w, h) {
  const image = ctx.getImageData(0, 0, w, h);
  const data = image.data;
  for (let y = 0, i = 0; y < h; y++) {
    const fade = smooth(0, 0.09, y / h) * (1 - smooth(0.77, 1, y / h));
    for (let x = 0; x < w; x++, i += 4) {
      const edge = smooth(0, w * 0.13, Math.min(x, w - x));
      const threshold = bayer[(x & 3) + (y & 3) * 4] * 16 + 8;
      data[i + 3] = data[i] * fade * edge > threshold ? 255 : 0;
      data[i] = data[i + 1] = data[i + 2] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
}

// One grid cell per CSS pixel. Build the illustration from the same six
// curves as Slice, without reading the main WebGL canvas back from the GPU.
export function drawTrace(canvas, s) {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const frame = envelope(s);
  const row = profile(s, frame, s.cut ?? -0.35);
  const scale = Math.min(
    0.7 * h / Math.max(row[31] - row[7], 0.68 * (s.h / 3) ** 0.63),
    0.5 * w / (Math.max(row[6], row[24]) - Math.min(row[12], row[30])),
  );
  const cx = w * 0.46 + 0.5 * scale * (row[30] + Math.max(row[6], row[24]));
  const cy = h * 0.81 + row[7] * scale;
  // Keep the hollow to scale and fit the long backslope into the card.
  const crest = cx - row[30] * scale;
  const back = Math.min(scale, (w - crest) / (row[30] - row[36]));
  const steps = 24;
  const curve = Array.from({ length: steps * 6 + 1 }, (_, i) => {
    const q = i / steps;
    let [z, y] = sample(row, q);
    if (q > 3 && q < 5) y = Math.max(y, surfaceHeight(row, z));
    const px = q > 5 ? crest + (row[30] - z) * back : cx - z * scale;
    return [px, cy - y * scale];
  });
  const line = new Path2D();
  line.moveTo(-1, curve[0][1]);
  for (const [x, y] of curve) line.lineTo(x, y);
  line.lineTo(w + 1, curve[6 * steps][1]);
  const water = new Path2D(line);
  water.lineTo(w + 1, h);
  water.lineTo(-1, h);
  ctx.fillStyle = "black";
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  if (s.right && !s.section) ctx.setTransform(-1, 0, 0, 1, w, 0);
  const grad = ctx.createLinearGradient(0, curve[5 * steps][1], 0, h);
  grad.addColorStop(0, "#fff");
  grad.addColorStop(0.16, "#999");
  grad.addColorStop(0.55, "#313131");
  grad.addColorStop(0.8, "#101010");
  grad.addColorStop(1, "#000");
  ctx.fillStyle = grad;
  ctx.fill(water);
  ctx.save();
  ctx.clip(water);
  ctx.lineCap = "round";
  // Bands of light curl around the hollow and follow the face.
  for (let j = 0; j < 17; j++) {
    const u = j / 17;
    ctx.strokeStyle = j % 3 ? "#0004" : "#fff5";
    ctx.lineWidth = 0.9 + 3 * u;
    const offset = u * u * h;
    ctx.save();
    ctx.translate(offset * 0.61, offset * 0.52 + Math.sin(5 * frame.a + j) * 1.1);
    ctx.stroke(line);
    ctx.restore();
  }
  ctx.restore();
  ctx.lineJoin = "round";
  ctx.lineWidth = 1.7;
  ctx.strokeStyle = "#fff";
  ctx.stroke(line);

  // Seed the spray in profile space so it follows the scrubber both ways.
  let seed = 157;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  ctx.fillStyle = "#fff";
  const [hitZ, hitY, impact] = landing(row);
  const spill = row[39];
  for (let j = 0; j < 400; j++) {
    const age = (rand() + frame.phase * 8) % 1;
    const r = rand(), speed = rand(), lift = rand(), radius = rand();
    let x, y, power;
    if (j % 2) {
      [x, y] = curve[Math.round((4.48 + r * 0.64) * steps)];
      x += h * age * (0.18 + 0.49 * speed) * s.wind;
      power = Math.max(row[38], 0.9 * spill);
    } else if (s.shape === "crumble" || spill > impact) {
      [x, y] = curve[Math.round((4.72 - 2.8 * r * spill) * steps)];
      x -= age * h * speed * 0.14;
      power = spill;
    } else {
      x = cx - hitZ * scale - age * h * (0.07 + speed * 0.62);
      y = cy - hitY * scale;
      power = impact;
    }
    const size = (0.7 + radius * 2.4) * (1 - age) * power;
    ctx.fillRect(x, y - h * age * (1 - age) * lift * 0.78, size, size);
  }
  ctx.restore();
  dither(ctx, w, h);
}
