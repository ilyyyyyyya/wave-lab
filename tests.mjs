import test from "node:test";
import assert from "node:assert/strict";
import { envelope, profile, sample, TAU } from "./profile.js";
import { getView } from "./view.js";
import {
  dispersion,
  G,
  setIntervalSeconds,
  groupSpeed,
  travelProgress,
} from "./figures.js";
import { breaks, waves } from "./guide.js";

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
          for (const mode of ["shape", "orbit", "ride", "slice"]) {
            const view = getView(s, mode, aspect, null);
            assert.ok(
              [...view.pos, ...view.target, view.fov].every(Number.isFinite),
            );
            assert.ok(view.fov > 0 && view.fov < 120);
          }
        }
});

test("The shape presets change the geometry along and across the crest", () => {
  function row(shape, x, phase = 0.418) {
    const preset = waves.find((w) => w.shape === shape);
    return profile(preset, envelope({ ...preset, phase }), x);
  }
  // Last two fields of each row hold the reach of the lip and the amount of spill.
  assert.equal(row("roller", 0)[39], 0);
  assert.ok(row("crumble", -1)[39] > 0.9);
  assert.ok(row("wall", 0)[38] < row("barrel", 0)[38]);
  for (const x of [-2, 2]) {
    assert.ok(row("wedge", 0)[31] > 1.4 * row("wedge", x)[31]);
    assert.ok(row("split", 0)[39] > row("split", x)[39]);
    assert.ok(row("split", 0)[38] > 2 * row("split", x)[38]);
    assert.ok(Math.abs(row("close", x)[38] - row("close", 0)[38]) < 0.05);
  }
  assert.ok(row("close", 0, 0)[38] < row("close", 0)[38] * 0.3);
  assert.ok(
    sample(row("double", 0), 0.35)[1] > sample(row("barrel", 0), 0.35)[1] + 0.4,
  );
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
          phase: 0.27 + 0.018 * time,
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
