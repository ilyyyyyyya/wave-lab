// Independent loop lengths keep the undertow, breaking sheet and wash drifting
// past one another. Bake the filters once, including the tiny air-pocket pops.
function surfBand(context, seconds, bottom, top, width, texture) {
  const rate = 24000;
  const frames = Math.round(rate * seconds);
  const overlap = 1200;
  const buffer = context.createBuffer(2, frames, rate);
  const low = 1 - Math.exp((-2 * Math.PI * bottom) / rate);
  const high = 1 - Math.exp((-2 * Math.PI * top) / rate);
  let seed = bottom;
  function noise() {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return seed / 2147483648;
  }

  const centre = new Float32Array(frames + overlap);
  for (let i = 0; i < centre.length; i++) centre[i] = noise();
  for (let channel = 0; channel < 2; channel++) {
    const samples = buffer.getChannelData(channel);
    const data = new Float32Array(centre.length);
    let bass = 0,
      air = 0,
      band = 0,
      amp = 1,
      flutter = 1;
    const interval = Math.round(rate * (0.12 - texture * 0.1));
    for (let i = 0; i < data.length; i++) {
      if (i % interval === 0) flutter = 1 + texture * noise();
      amp += (flutter - amp) * (4 / interval);
      const x = centre[i] * (1 - width) + width * noise();
      bass += low * (x - bass);
      air += high * (x - air);
      band += high * (air - bass - band);
      data[i] = band * amp;
    }
    if (bottom === 440) {
      for (
        let start = 0;
        start < frames;
        start += 48 + Math.floor(300 * (noise() + 1))
      ) {
        const frequency = (2 * Math.PI * (1500 + 950 * noise())) / rate;
        const volume = 0.09 * (1 + noise());
        for (let i = 0; i < 240; i++) {
          const envelope = i * 0.065 * Math.exp(-i / 33);
          data[start + i] +=
            volume * envelope * Math.sin(frequency * i * (1 + i * 0.0006));
        }
      }
    }
    let power = 0;
    for (let i = 0; i < frames; i++) {
      const t = Math.min(i / overlap, 1);
      const sample =
        i < overlap ? data[frames + i] * (1 - t) + data[i] * t : data[i];
      samples[i] = sample;
      power += sample * sample;
    }
    const scale = 0.12 / Math.sqrt(power / frames);
    for (let i = 0; i < frames; i++) samples[i] *= scale;
  }
  return buffer;
}

// Use the same filters and gain curves for live playback and the film.
function mixer(context) {
  let master, cover;
  const layers = [];
  const attack = [0.17, 0.06, 0.34, 0.09];
  const release = [0.52, 0.32, 1.25, 0.45];
  let lastPitch, lastRide;

  master = context.createGain();
  master.gain.value = 0;
  master.connect(context.destination);
  cover = context.createBiquadFilter();
  cover.type = "lowpass";
  cover.Q.value = -5;
  cover.connect(master);
  for (const settings of [
    [6.13, 40, 125, 0.24, 0.38],
    [5.37, 115, 540, 0.53, 0.58],
    [7.41, 440, 2300, 0.69, 0.78],
    [4.57, 2100, 7800, 0.76, 0.98],
  ]) {
    const source = context.createBufferSource();
    const gain = context.createGain();
    gain.gain.value = 0;
    source.buffer = surfBand(context, ...settings);
    source.loop = true;
    source.connect(gain).connect(cover);
    source.start();
    layers.push({ source, gain, previous: 0 });
  }

  function mix(next, now) {
    const { phase, impact, wind, ride, speed } = next;
    const swell = 0.92 + 0.08 * Math.sin(Math.PI * 4 * phase);
    const pitch = 0.86 + 0.14 * Math.sqrt(speed);
    const levels = [
      (0.14 + 0.28 * impact + 0.12 * ride) * swell,
      0.065 + 0.35 * impact + 0.055 * ride,
      0.11 + 0.21 * impact,
      (0.015 + 0.047 * impact + 0.026 * wind) * (1 - 0.4 * ride),
    ];
    // The wash lingers after the initial thud. Muffle the air inside the barrel.
    if (lastRide !== ride)
      cover.frequency.setTargetAtTime(10500 - 8200 * ride, now, 0.14);
    layers.forEach((layer, i) => {
      if (lastPitch !== pitch)
        layer.source.playbackRate.setTargetAtTime(pitch, now, 0.12);
      if (Math.abs(levels[i] - layer.previous) < 0.0001) return;
      const decay = levels[i] > layer.previous ? attack[i] : release[i];
      layer.gain.gain.setTargetAtTime(levels[i], now, decay / pitch);
      layer.previous = levels[i];
    });
    lastPitch = pitch;
    lastRide = ride;
  }
  return { master, mix };
}

export function renderSurf(seconds, stateAt) {
  const context = new OfflineAudioContext(2, seconds * 48000, 48000);
  const { master, mix } = mixer(context);
  master.gain.setValueAtTime(0, 0);
  master.gain.linearRampToValueAtTime(1, 0.4);
  master.gain.setValueAtTime(1, seconds - 0.65);
  master.gain.linearRampToValueAtTime(0, seconds);
  for (let step = 0; step < seconds * 24; step++) {
    const time = step / 24;
    mix(stateAt(time), time);
  }
  return context.startRendering();
}

export function createSurfAudio() {
  let context, master, mix, timer;
  let enabled = false;
  let state = {
    phase: 0,
    impact: 0,
    wind: 1,
    ride: 0,
    playing: false,
    speed: 1,
  };
  function init() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) throw new Error("Web Audio is unavailable");
    context = new Audio();
    ({ master, mix } = mixer(context));
    document.addEventListener("visibilitychange", visibility);
  }

  function visibility() {
    clearTimeout(timer);
    const active = enabled && !document.hidden;
    master.gain.setTargetAtTime(
      active && state.playing ? 1 : 0,
      context.currentTime,
      0.045,
    );
    if (!active) {
      timer = setTimeout(() => context?.suspend().catch(() => {}), 280);
    } else if (context.state !== "running") {
      context.resume().catch(() => {});
    }
  }

  function update(next) {
    const changed = state.playing !== next.playing;
    state = { ...next };
    if (!enabled || document.hidden) return;
    if (changed) visibility();
    if (!state.playing) return;
    mix(next, context.currentTime);
  }

  async function enable(on) {
    if (!context && !on) return;
    if (!context) init();
    enabled = on;
    clearTimeout(timer);
    if (on) await context.resume();
    if (!context || on !== enabled) return;
    visibility();
    update(state);
  }

  function dispose() {
    enabled = false;
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", visibility);
    context?.close().catch(() => {});
    context = null;
    master = mix = null;
  }

  return { enable, update, dispose };
}
