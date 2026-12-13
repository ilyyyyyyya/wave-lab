// Times in seconds, lengths in metres except the distance control (km).
export const G = 9.81;
const TAU = Math.PI * 2;
export const groupSpeed = (period) => (3.6 * G * period) / (2 * TAU);
export const setIntervalSeconds = (period, spread) =>
  (period * (period + spread)) / spread;
export const travelSeconds = 10;
export const travelProgress = (time) =>
  Math.min(1, (time % travelSeconds) / 8.4);

const { sin, cos, exp, sqrt, tanh, sinh, round, min, max, abs } = Math;

// Solve omega² = g k tanh(kh). Start above both limiting wavenumbers.
export function dispersion(omega, depth) {
  const k0 = (omega * omega) / G;
  let k = max(k0, sqrt(k0 / depth));
  for (let i = 0; i < 5; i++) {
    const kh = k * depth;
    const m = tanh(kh);
    k -= (k * m - k0) / (m + kh * (1 - m * m));
  }
  const c = omega / k;
  return { k, c, cg: (c * (1 + (2 * k * depth) / sinh(2 * k * depth))) / 2 };
}

export function drawFigure(
  canvas,
  {
    kind,
    time = 0,
    period = 14,
    distance = 3000,
    wind = 30,
    spread = 2,
    depth = 6,
    dark = false,
  },
) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  if (!w || !h) return;
  const dpr = min(2, window.devicePixelRatio || 1);
  if (canvas.width !== round(dpr * w)) canvas.width = round(dpr * w);
  if (canvas.height !== round(dpr * h)) canvas.height = round(dpr * h);
  const ctx = canvas.getContext("2d");
  ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.textBaseline = "middle";
  const ink = dark ? "#f3f3ef" : "#171816";
  const soft = dark ? "#b4b5b2" : "#606360";
  const rule = dark ? "#ffffff36" : "#101a1b30";
  const sea = dark ? "#80c9c1" : "#176f70";
  const accent = dark ? "#ffac78" : "#bd4c19";
  const paper = dark ? "#0e0e0e" : "#ffffff";
  const omega = TAU / period;
  const wavelength = (G * period) / omega;

  function label(text, x, y, colour = ink, align = "left", weight = 500) {
    ctx.textAlign = align;
    ctx.fillStyle = colour;
    ctx.font =
      weight +
      " " +
      (w < 300 ? 12 : 13) +
      'px "Inter Tight", system-ui, sans-serif';
    ctx.fillText(text, x, y);
  }
  function stroke(colour, width = 1, dash = []) {
    ctx.lineWidth = width;
    ctx.strokeStyle = colour;
    ctx.setLineDash(dash);
    ctx.stroke();
  }
  function line(x, y, x2, y2, colour, width, dash) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x2, y2);
    stroke(colour, width, dash);
  }
  function dot(x, y, r, colour, edge, thickness = 1) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    if (colour) {
      ctx.fillStyle = colour;
      ctx.fill();
    }
    if (edge) stroke(edge, thickness);
  }
  function curve(x0, x1, y, colour, width, dash, step = 1) {
    ctx.beginPath();
    for (let x = x0; x <= x1; x += step) ctx.lineTo(x, y(x));
    stroke(colour, width, dash);
  }
  function water(y, start, colour = sea) {
    const fill = ctx.createLinearGradient(0, start, 0, h);
    fill.addColorStop(0, sea + "36");
    fill.addColorStop(1, sea + "06");
    curve(0, w, y, colour, 1.6);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.fillStyle = fill;
    ctx.fill();
  }
  function arrow(x1, y, x2, colour, width = 1.2) {
    line(x1, y, x2, y, colour, width);
    line(x2 - 4, y - 3, x2, y, colour, width);
    line(x2 - 4, y + 3, x2, y, colour, width);
  }

  if (kind === "birth") {
    // Qualitative growth with fetch, with small ripples riding longer waves.
    const u = wind / 60;
    label("Wind", 1, 10, ink, "left", 600);
    label(wind + " km/h", w - 1, 10, accent, "right", 600);
    for (let i = 0; i < 3 && wind > 0; i++) {
      const interval = w / 3;
      const offset =
        (time * u * (96 - i * 13) + i * interval * 0.35) % interval;
      for (let j = -1; j <= 3; j++) {
        const x = j * interval + offset;
        arrow(
          x,
          h * (0.19 + 0.084 * i),
          x + 10 + u * interval * 0.45,
          i === 1 ? accent : rule,
        );
      }
    }
    const level = h * 0.59;
    water((x) => {
      const f = x / w;
      const phase = TAU * (9 * f - 3.5 * f * f);
      const main =
        cos(phase - time * 3.2) + 0.27 * cos(1.72 * phase - time * 4.2 + 0.7);
      const ripple =
        sin(4.7 * phase - time * 6.94) + 0.43 * sin(8.3 * phase - time * 9.2);
      return level - h * (0.135 * u * f * main + 0.019 * sqrt(u) * ripple);
    }, level);
    label("Fetch", 1, h - 12, soft);
    arrow(43, h - 12, w - 3, soft, 1);
    return;
  }

  if (kind === "travel") {
    label("Wavelength " + round(wavelength) + " m", 1, 10, ink, "left", 600);
    label("Crest " + (G / omega).toFixed(1) + " m/s", w - 1, 10, soft, "right");
    // Magnified circular orbits. The same material coordinates define the
    // moving surface, so its highlighted parcel stays on that surface.
    const level = 0.345 * h,
      k = (TAU * 1.62) / w,
      a = 0.095 * h;
    const angle = (x) => k * (x - w / 2) - omega * time;
    const dx = (x) => x - a * sin(angle(x));
    water((x) => {
      // Invert the small horizontal displacement to obtain y at screen x.
      let q = x;
      for (let i = 0; i < 4; i++)
        q -= (dx(q) - x) / (1 - a * k * cos(angle(q)));
      return level - a * cos(angle(q));
    }, level);
    for (let row = 0; row < 3; row++) {
      const dz = row * h * 0.206;
      const y = level + dz,
        r = a * exp(-k * dz);
      for (let col = 0; col < 7; col++) {
        const x = ((col + 0.5) * w) / 7;
        const marked = col === 3;
        dot(x, y, r, null, marked ? accent : rule);
        dot(
          x - r * sin(angle(x)),
          y - r * cos(angle(x)),
          marked ? 3.8 : 2.4,
          marked ? accent : sea,
          marked ? paper : null,
        );
      }
    }
    dot(5, h - 11, 3, accent);
    label("Water motion", 14, h - 11, ink);
    label("Motion exaggerated", w - 1, h - 11, soft, "right");
    return;
  }

  if (kind === "distance") {
    // The envelope moves at cg. In its frame individual crests run ahead.
    const speed = groupSpeed;
    const longest = distance / speed(min(period, 10));
    const elapsed = travelProgress(time) * longest;
    const start = 6,
      end = w - 6;
    label("0 km", 1, 10, soft);
    label(distance.toLocaleString("en-GB") + " km", w - 1, 10, soft, "right");
    line(start, 26, start, h - 30, rule, 1, [2, 4]);
    line(end, 26, end, h - 30, rule, 1, [2, 4]);
    for (const [i, T] of [period, 10].entries()) {
      const v = speed(T),
        hours = distance / v;
      const colour = i === 0 ? sea : ink;
      const y = h * (0.39 + i * 0.34);
      const p = min(1, elapsed / hours);
      const centre = start + p * (end - start);
      line(start, y, end, y, rule);
      line(start, y, centre, y, colour, 1.1);
      if (p < 1) {
        curve(
          start,
          end,
          (x) => {
            const d = x - centre;
            return (
              y - h * 0.068 * exp((-d * d) / 288) * sin((d - centre) * 0.57)
            );
          },
          colour,
          1.4,
        );
      }
      dot(centre, y, 4, p < 1 ? colour : accent, paper);
      label(
        T + " s   ·   " + v.toFixed(1) + " km/h",
        13,
        y - h * 0.141,
        colour,
        "left",
        600,
      );
      label(
        "Arrival " + hours.toFixed(1) + " h",
        w - 13,
        y - h * 0.141,
        ink,
        "right",
      );
    }
    label(elapsed.toFixed(1) + " h elapsed", w / 2, h - 11, soft, "center");
    return;
  }

  if (kind === "sets") {
    // Time series at one point, from constructive interference to the next peak.
    const T2 = period + spread;
    const beat = setIntervalSeconds(period, spread);
    const left = 44,
      right = w - 4,
      width = right - left;
    const at = (x) => ((x - left) / width) * beat;
    const a = (x) => cos(omega * at(x));
    const b = (x) => cos((TAU * at(x)) / T2);
    const xNow = left + ((time % beat) / beat) * width;
    line(xNow, 2, xNow, h * 0.795, rule);
    const mid = h * 0.602,
      amp = h * 0.175;
    for (const sign of [1, -1]) {
      curve(
        left,
        right,
        (x) => mid + sign * amp * abs(cos((Math.PI * at(x)) / beat)),
        accent,
        1,
        [3, 3],
      );
    }
    for (const [name, y, f, colour] of [
      [period + " s", 0.096 * h, (x) => a(x) * h * 0.064, soft],
      [+T2.toFixed(1) + " s", 0.276 * h, (x) => b(x) * h * 0.064, sea],
      ["Both", mid, (x) => ((a(x) + b(x)) * amp) / 2, ink],
    ]) {
      const profile = (x) => y - f(x);
      label(name, 0, y, colour, "left", 600);
      line(left, y, right, y, rule);
      curve(left, right, profile, colour, y === mid ? 1.55 : 1.15, [], 0.5);
      dot(xNow, profile(xNow), 3.4, accent, paper);
    }
    label("Set   0 s", left, h - 13, ink);
    label("Lull", left + width / 2, h - 13, accent, "center");
    label("Set   " + +beat.toFixed(1) + " s", right, h - 13, ink, "right");
    return;
  }

  if (kind === "shoal") {
    // Integrate local wavenumber over the slope. At constant period,
    // conserving wave energy flux makes height proportional to 1/sqrt(cg).
    const offshore = max(80, 0.85 * wavelength);
    const floor = (x) => {
      const u = min(1, max(0, (x / w - 0.08) / 0.8));
      return depth + (offshore - depth) * (1 - u * u * (3 - 2 * u)) ** 2;
    };
    const deep = dispersion(omega, offshore);
    const near = dispersion(omega, depth);
    const level = h * 0.4;
    let phase = -omega * time,
      k = deep.k;
    const heights = [];
    for (let x = 0; x <= w; x++) {
      const wave = dispersion(omega, floor(x));
      if (x) phase += (0.5 * (k + wave.k) * 2.6 * wavelength) / w;
      k = wave.k;
      heights.push(level - h * 0.073 * sqrt(deep.cg / wave.cg) * cos(phase));
    }
    label("Offshore", 1, 9, soft);
    label(depth + " m deep", w - 1, 9, soft, "right");
    label(deep.c.toFixed(1) + " m/s", 1, 27, ink, "left", 600);
    label(near.c.toFixed(1) + " m/s", w - 1, 27, accent, "right", 600);
    water((x) => heights[x], level);
    // Schematic bed. Keep the thinnest layer visible on a phone.
    curve(0, w, (x) => h * (0.57 + 0.24 * sqrt(floor(x) / offshore)), ink, 1.3);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.fillStyle = paper;
    ctx.fill();
    ctx.fillStyle = rule;
    ctx.fill();
    label(
      "Wavelength " + round(TAU / deep.k) + " m",
      4,
      h - 13,
      ink,
      "left",
      600,
    );
    arrow(134, h - 13, w - 49, soft, 1);
    label(round(TAU / near.k) + " m", w - 5, h - 13, ink, "right", 600);
    label("Schematic", w / 2, 9, soft, "center");
  }
}
