import * as T from "three";
import { TAU, duration } from "./profile.js";

// Lengths in model space. Adjacent bands meet at about 1 and 0.17 units.
// The reference height fixes the clock even while the user adjusts the face.
export const bands = [
  { size: 26, count: 160, slope: 0.146, angle: 0.19, spread: 0.43 },
  { size: 4.2, count: 144, slope: 0.109, angle: -0.62, spread: 0.65 },
  { size: 0.67, count: 144, slope: 0.079, angle: -1.99, spread: 0.92 },
];
export function spectrum({ size, count, slope, angle, spread }, height) {
  let seed = Math.round(size * 1931);
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const modes = [];
  const used = new Set();
  let energy = 0;
  for (let i = 0; i < count; i++) {
    // Start with the short waves, where there are more lattice points.
    // Avoid repeating any wave vector when rounding onto the periodic tile.
    let x, z, key;
    for (let j = 0; ; j++) {
      if (j === 1024) throw new RangeError("Ocean frequency grid is full");
      const radius = 4 * 6.25 ** (j < 8 ? 1 - (i + rand()) / count : rand());
      const cross = i % 5 === 0 ? -0.86 : 0;
      const theta = angle + cross + (rand() + rand() - 1) * spread * 2;
      x = Math.round(radius * Math.sin(theta));
      z = Math.round(radius * Math.cos(theta));
      key = x * 64 + z;
      if (!used.has(key)) break;
    }
    used.add(key);
    const k = (TAU * Math.hypot(x, z)) / size;
    const perMetre = k / height;
    const omega = Math.sqrt(perMetre * (9.81 + 0.000074 * perMetre ** 2));
    // Whole cycles make the field seamless at the scrubber boundary.
    const turns = Math.max(1, Math.round((duration * omega) / TAU));
    const weight = 0.53 + rand();
    energy += weight * weight;
    modes.push({ x, z, phase: rand(), turns, weight, k });
  }
  for (const m of modes)
    m.amplitude = (slope * Math.sqrt(2 / energy) * m.weight) / m.k;
  return modes;
}

// Evaluate once per texel, never once per screen pixel. Two RGBA8 outputs
// keep filtering, mipmaps and the shadow pass available on mobile WebGL 2.
const tileFS = `
uniform sampler2D modes;
uniform int count;
uniform float time;
in vec2 st;
layout(location=0) out vec4 surface;
layout(location=1) out vec4 drift;
void main(){
 vec4 even=vec4(0.),odd=vec4(0.);
 for(int j=0;j<count;j++){
   vec4 m=texelFetch(modes,ivec2(j,0),0);
   vec4 w=texelFetch(modes,ivec2(j,1),0);
   vec4 lag=texelFetch(modes,ivec2(j,2),0);
   float a=6.28318530718*(dot(st,m.xy)+m.z-time*m.w);
   float c=cos(a),s=-sin(a);
   // Reconstruct earlier convergence at the same moving water parcel.
   even+=vec4(w.z*c,w.w*c,w.w*(lag.xy*c+lag.zw*s));
   odd+=vec4(w.z*w.xy,w.w*w.xy)*s;
 }
 // Height and orbital displacement are relative to tile width. Slopes
 // and the convergence of neighbouring water parcels are dimensionless.
 surface=vec4(32.*even.x, .85*odd.zw, .86*even.y)+.5;
 drift=vec4(34.*odd.xy,.86*even.zw)+.5;
}`;

export function makeOceanTiles(renderer, uniforms) {
  const settings = {
    modes: { value: null }, time: { value: 0 }, count: { value: 0 },
  };
  const quad = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms: settings,
      glslVersion: T.GLSL3,
      vertexShader: `out vec2 st;
        void main(){ st=uv; gl_Position=vec4(position.xy,0.,1.); }`,
      fragmentShader: tileFS,
      depthWrite: false,
      depthTest: false,
    }),
  );
  const camera = new T.Camera();
  const tiles = bands.map((band, i) => {
    const { count } = band;
    const data = new Float32Array(12 * count);
    const modes = new T.DataTexture(data, count, 3, T.RGBAFormat, T.FloatType);
    modes.needsUpdate = true;
    const target = new T.WebGLRenderTarget(96, 96, {
      count: 2, depthBuffer: false,
      wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping,
      minFilter: T.LinearMipmapLinearFilter, generateMipmaps: true,
    });
    uniforms["band" + i].value = target.textures[0];
    uniforms["orbit" + i].value = target.textures[1];
    return { modes, count, target, band };
  });
  let last, reference;
  return (phase, height) => {
    if (height !== reference) {
      reference = height;
      last = undefined;
      for (const { modes, count, band } of tiles) {
        const { size } = band;
        const data = modes.image.data;
        spectrum(band, height).forEach(({ x, z, phase, turns, amplitude, k }, j) => {
          const length = Math.hypot(x, z);
          data.set([x, z, phase, turns], j * 4);
          data.set([x / length, z / length, amplitude / size, amplitude * k],
            (j + count) * 4);
          const a = (TAU * turns * 0.17) / duration;
          data.set([Math.cos(a), Math.cos(2.7*a), Math.sin(a), Math.sin(2.7*a)],
            (j + 2 * count) * 4);
        });
        modes.needsUpdate = true;
      }
    }
    const t = phase % 1;
    if (t === last) return;
    last = settings.time.value = t;
    for (const { modes, count, target } of tiles) {
      settings.count.value = count;
      settings.modes.value = modes;
      quad.material.uniformsNeedUpdate = true;
      renderer.setRenderTarget(target);
      renderer.render(quad, camera);
    }
    renderer.setRenderTarget(null);
  };
}
