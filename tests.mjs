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
import { breaks } from "./guide.js";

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
test("Each break loops and the cut follows the rendered profile", () => {
  for (const preset of breaks) {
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
  for (const preset of breaks)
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
