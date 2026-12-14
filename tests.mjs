import test from "node:test";
import assert from "node:assert/strict";
import {
  envelope,
  profile,
  sample,
  TAU,
  duration,
  landing,
  surfaceHeight,
  impactHistory,
  traceWidth,
  traceSteps,
  traceSpan,
} from "./profile.js";
import { getView } from "./view.js";
import {
  dispersion,
  G,
  setIntervalSeconds,
  groupSpeed,
  travelProgress,
} from "./figures.js";
import { breaks, waves, lights } from "./guide.js";
import { bands, spectrum } from "./spectrum.js";

test("The ocean repeats 448 distinct modes across tile edges and time", () => {
  assert.equal(bands.reduce((n, band) => n + band.count, 0), 448);
  for (const band of bands) {
    const modes = spectrum(band, 4.35);
    assert.deepEqual(modes, spectrum(band, 4.35));
    assert.equal(modes.length, band.count);
    const vectors = new Set(modes.map(({ x, z }) => [x, z].join()));
    assert.equal(vectors.size, band.count);
    for (const { x, z, phase, turns } of modes) {
      assert.ok(Number.isInteger(x) && Number.isInteger(z) && (x || z));
      assert.ok(phase >= 0 && phase < 1);
      assert.ok(Number.isInteger(turns) && turns > 0);
    }
  }
});

test("Every break preserves RMS slope and rounds dispersion to whole cycles", () => {
  const tensionOverDensity = 0.000074; // m³/s²
  for (const { h: height } of waves) {
    for (const band of bands) {
      let variance = 0;
      for (const { x, z, k, amplitude, turns } of spectrum(band, height)) {
        assert.equal(k, (TAU * Math.hypot(x, z)) / band.size);
        assert.ok(amplitude > 0);
        const q = k / height;
        const omega = Math.sqrt(G * q + tensionOverDensity * q ** 3);
        assert.ok(Math.abs(turns - (omega * duration) / TAU) <= 0.5);
        variance += (amplitude * k) ** 2 / 2;
      }
      const relativeError = Math.abs(Math.sqrt(variance) / band.slope - 1);
      assert.ok(relativeError <= band.count * Number.EPSILON);
    }
  }
});

test("Deep water group speed and time to Sri Lanka in the default example", () => {
  assert.equal(groupSpeed(14).toFixed(1), "39.3");
  assert.equal((3000 / groupSpeed(14)).toFixed(1), "76.2");
  assert.equal((3000 / groupSpeed(10)).toFixed(1), "106.7");
  assert.equal(travelProgress(8.4), 1);
  assert.equal(travelProgress(10), 0);
});
test("Shoaling respects dispersion and conserves the period", () => {
  for (let period = 6; period <= 20; period++) {
    let faster = 0;
    for (const depth of [2, 4, 12, 30, 50, 500]) {
      const w = TAU / period,
        { k, c, cg } = dispersion(w, depth);
      assert.ok(Math.abs(G * k * Math.tanh(k * depth) - w * w) < 1e-7);
      assert.ok(c >= faster && cg > 0 && cg <= c);
      assert.ok(Math.abs(c * k - w) < 1e-8);
      faster = c;
    }
  }
});
test("Two swells cancel at a lull and align after one interval", () => {
  for (let a = 6; a <= 20; a++)
    for (let d = 0.5; d <= 4; d += 0.5) {
      const beat = setIntervalSeconds(a, d);
      const f = (t) => Math.cos((TAU * t) / a) + Math.cos((TAU * t) / (a + d));
      assert.ok(Math.abs(f(beat / 2)) < 1e-10);
      assert.ok(
        Math.abs((TAU * beat) / a - (TAU * beat) / (a + d) - TAU) < 1e-10,
      );
    }
});
test("Each break and wave shape loops and the cut follows the rendered profile", () => {
  for (const preset of [...breaks, ...waves]) {
    const row = (phase) =>
      profile(preset, envelope({ ...preset, phase }), -0.35);
    assert.deepEqual(row(0), row(1));
    for (let i = 0; i < 100; i++) {
      const r = row(i / 100);
      for (let q = 0; q <= 6; q++)
        assert.deepEqual(sample(r, q), [r[q * 6], r[q * 6 + 1]]);
      assert.ok(Array.from(r).every(Number.isFinite));
    }
  }
});
test("Every camera stays finite even at the ends of the controls", () => {
  for (const preset of [...breaks, ...waves])
    for (const phase of [0, 0.2, 0.5, 0.8, 1])
      for (const cut of [-2, 1.4])
        for (const aspect of [0.55, 1, 2.5]) {
          const s = {
            ...preset,
            phase,
            cut,
            pan: 0,
            tilt: 0,
            rideFov: 67,
            yaw: 1.1,
            pitch: 0.035,
            dist: 3,
          };
          for (const mode of ["orbit", "ride", "slice"]) {
            const view = getView(s, mode, aspect, null);
            assert.ok(
              [...view.pos, ...view.target, view.fov].every(Number.isFinite),
            );
            assert.ok(view.fov > 0 && view.fov < 120);
          }
        }
});

function row(shape, x, phase = 0.418) {
  const preset = waves.find((w) => w.shape === shape);
  return profile(preset, envelope({ ...preset, phase }), x);
}
test("The five studies differ in direction, shoulder, impact and spill", () => {
  assert.deepEqual(
    waves.map((w) => [w.name, w.type, !!w.right]),
    [
      ["Queen’s", "Spill", true],
      ["Uluwatu", "Wall", false],
      ["Pipeline", "Barrel", false],
      ["Mavericks", "Bowl", true],
      ["Jaws", "A-frame", true],
    ],
  );
  assert.equal(row("crumble", -1)[39], 1);
  assert.equal(landing(row("crumble", -1))[2], 0);
  assert.ok(row("wall", 0)[38] < row("barrel", 0)[38]);
  assert.ok(row("bowl", 0)[31] > row("bowl", 2)[31] * 1.35);
  for (const x of [-2, 2]) {
    assert.ok(row("split", 0)[39] > row("split", x)[39]);
    assert.ok(row("split", 0)[38] > 2 * row("split", x)[38]);
  }
});
test("Queen’s spills without pulling its crest, face or Ride camera forward", () => {
  const preset = waves.find((w) => w.shape === "crumble");
  const tracks = [[], [], []];
  for (let i = 0; i <= 1440; i++) {
    const s = { ...preset, phase: i / 1440, pan: 0, tilt: 0, rideFov: 67 };
    const line = profile(s, envelope(s), 0);
    tracks[0].push(line[30]);
    tracks[1].push(line[12]);
    tracks[2].push(getView(s, "ride", 16 / 9, null).pos[2]);
  }
  for (const values of tracks) {
    assert.ok(Math.max(...values) - Math.min(...values) < 0.4);
    for (let i = 1; i < values.length; i++)
      assert.ok(Math.abs(values[i] - values[i - 1]) < 0.002);
  }
  // Even at maximum curl, the spill should run over a sloping face.
  for (const h of [1.3, 5])
    for (const curl of [0.1, 1.16]) {
      for (let i = 0; i < 48; i++) {
        const s = { ...preset, h, curl, phase: i / 48 };
        const frame = envelope(s);
        for (const x of [-5, -2, 0, frame.pocket, 2, 5]) {
          const line = profile(s, frame, x);
          for (let j = 2; j <= 36; j += 2) assert.ok(line[j] < line[j - 2]);
          assert.equal(landing(line)[2], 0);
        }
      }
    }
});
test("An airborne lip makes no splash, then the impact reaches the trough and subsides", () => {
  const jet = row("barrel", -0.5);
  const [z, y, power] = landing(jet);
  assert.equal(z, jet[24]);
  assert.ok(jet[25] < y && power > 0.99);
  const air = row("barrel", 0);
  assert.ok(air[25] > landing(air)[1]);
  assert.equal(landing(air)[2], 0);
  assert.equal(landing(row("barrel", -0.5, 0.05))[2], 0);
  assert.ok(row("barrel", -0.5, 0.83)[39] > 0.9);
});
test("The closeout moves along the crest, then leaves a low roller", () => {
  for (const shape of ["wall", "barrel", "bowl", "split"]) {
    let previous = 0;
    for (const x of shape === "split" ? [1, 1.5] : [0.5, 1]) {
      let contact, collapse;
      for (let frame = 500; frame <= 865; frame++) {
        const r = row(shape, x, frame / 1000);
        if (landing(r)[2] > 0.55) contact ??= frame;
        if (r[39] > 0.4) collapse ??= frame;
      }
      assert.ok(contact < collapse, shape + " must hit before collapsing");
      assert.ok(collapse > previous, shape + " must close down the line");
      previous = collapse;
      const spent = row(shape, x, 0.85);
      assert.ok(spent[31] < row(shape, x, 0.55)[31] * 0.45, shape);
      assert.ok(landing(spent)[2] < 0.01, shape);
      assert.ok(row(shape, x, 0.98)[39] < 0.01, shape);
    }
  }
});
test("Spray remembers past impacts through reverse scrubbing, looping and frame skips", () => {
  const s = waves.find((w) => w.shape === "barrel");
  const trace = (phase) =>
    impactHistory(
      { ...s, phase },
      new Float32Array(traceWidth * traceSteps * 4),
    );
  const first = trace(0.418);
  const i = (traceWidth - 1) * 0.45 * 4;
  assert.deepEqual(first.slice(i, i + 4), landing(row("barrel", -0.5)));
  const stride = traceWidth * 4;
  const next = trace(0.418 + traceSpan / (traceSteps - 1));
  assert.deepEqual(next.slice(stride), first.slice(0, -stride));
  assert.deepEqual(trace(1), trace(0));
  assert.deepEqual(trace(0.418), first);
});
test("Ride stays in air as the edited lip folds over", () => {
  // A ray straight up from the camera crosses an even number of water
  // surfaces in air, including both sides of an overhanging sheet.
  for (const preset of waves)
    for (const h of [1.3, 5])
      for (const curl of [0.1, 0.55, 0.75, 0.8, 0.85, 1, 1.16])
        for (let step = 0; step < 36; step++) {
          const s = {
            ...preset,
            phase: step / 36,
            h,
            curl,
            pan: 0,
            tilt: 0,
            rideFov: 67,
          };
          const [x, y, z] = getView(s, "ride", 2, null).pos;
          const row = profile(s, envelope(s), x);
          let [a, b] = sample(row, 0);
          let crossings = 0;
          for (let i = 1; i <= 144; i++) {
            const [c, d] = sample(row, i / 24);
            if (a > z !== c > z && b + ((z - a) * (d - b)) / (c - a) > y)
              crossings++;
            a = c;
            b = d;
          }
          assert.equal(
            crossings % 2,
            0,
            [preset.name, h, curl, step].join(" "),
          );
        }
});

test("Watch and Save follow all three shots, including from Slice", () => {
  for (const preset of [...waves, ...breaks]) {
    for (const aspect of [16 / 9, 9 / 16]) {
      let previous;
      for (const time of [0, 9, 16, 23.96]) {
        const state = {
          ...preset,
          kind: 0,
          phase: 0.14 + 0.018 * time,
          pan: 0,
          tilt: 0,
          rideFov: 67,
          cut: 0,
        };
        const view = getView(state, "slice", aspect, time);
        assert.deepEqual(view, getView(state, "orbit", aspect, time));
        assert.ok(
          [...view.pos, ...view.target, view.fov].every(Number.isFinite),
        );
        assert.notDeepEqual(view.pos, previous);
        previous = view.pos;
      }
    }
  }
});

test("Every wave has a distinct weather preset and view", () => {
  assert.equal(new Set(waves.map((w) => w.weather)).size, waves.length);
  for (const wave of waves) {
    assert.ok(lights.some(([name]) => name === wave.weather));
    assert.equal(wave.view.length, 3);
    assert.ok(wave.view.every(Number.isFinite));
  }
});

test("The lip and Slice use the same water level across the full trough", () => {
  for (const preset of [...waves, ...breaks]) {
    for (let x = -3; x <= 3; x += 0.5) {
      const r = profile(preset, envelope({ ...preset, phase: 0.43 }), x);
      for (let j = 0; j <= 20; j++) {
        const [z, y] = sample(r, j / 20);
        assert.ok(Math.abs(surfaceHeight(r, z) - y) < 0.0012, preset.name);
      }
    }
  }
});
