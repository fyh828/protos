// Frame pipeline: the scene is drawn into an HDR target, bright things bloom, and the result is
// graded like a print (soft shoulder, faint vignette, paper tooth, slightly hand-drawn edges).
// If the GPU cannot keep up, `adapt` lowers the internal resolution step by step.
import * as THREE from 'three';
import { brushTexture } from './paint.js';

const VERT = /* glsl */`varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const pass = (fragmentShader, uniforms, defines = {}) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, defines, depthTest: false, depthWrite: false });

const DOWN = /* glsl */`
varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uPx; uniform float uKnee;
vec3 s(vec2 o) {
  vec3 c = min(texture2D(tSrc, vUv + o * uPx).rgb, vec3(12.0));
  #ifdef FIRST
  float b = max(c.r, max(c.g, c.b));
  c *= smoothstep(uKnee, uKnee + 0.55, b);
  #endif
  return c;
}
void main() { gl_FragColor = vec4(s(vec2(0.0)) * 0.36 + (s(vec2(-1.0, -1.0)) + s(vec2(1.0, -1.0)) + s(vec2(-1.0, 1.0)) + s(vec2(1.0, 1.0))) * 0.16, 1.0); }`;
const UP = /* glsl */`
varying vec2 vUv; uniform sampler2D tSrc, tAdd; uniform vec2 uPx; uniform float uMix;
void main() {
  vec3 c = vec3(0.0);
  c += texture2D(tSrc, vUv + vec2(-1.0, 0.0) * uPx).rgb * 0.125 + texture2D(tSrc, vUv + vec2(1.0, 0.0) * uPx).rgb * 0.125;
  c += texture2D(tSrc, vUv + vec2(0.0, -1.0) * uPx).rgb * 0.125 + texture2D(tSrc, vUv + vec2(0.0, 1.0) * uPx).rgb * 0.125;
  c += (texture2D(tSrc, vUv + vec2(-0.7, -0.7) * uPx).rgb + texture2D(tSrc, vUv + vec2(0.7, -0.7) * uPx).rgb + texture2D(tSrc, vUv + vec2(-0.7, 0.7) * uPx).rgb + texture2D(tSrc, vUv + vec2(0.7, 0.7) * uPx).rgb) * 0.125;
  gl_FragColor = vec4(c * uMix + texture2D(tAdd, vUv).rgb, 1.0);
}`;
const FINAL = /* glsl */`
varying vec2 vUv; uniform sampler2D tSrc, tBloom, uBrush; uniform vec2 uRes; uniform float uBloom, uWobble, uBlur, uDim;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  // edges wander by about a pixel, like a brush following a line
  vec2 px = vUv * uRes;
  vec3 b = texture2D(uBrush, px / 620.0).xyz - 0.5;
  vec2 uv = vUv + b.xy * uWobble / uRes;
  vec3 c = texture2D(tSrc, uv).rgb;
  vec3 g = texture2D(tBloom, vUv).rgb;
  c = mix(c, g, uBlur) + g * uBloom * (1.0 - uBlur);
  // soft shoulder: untouched below 0.78, rolls off to white above
  vec3 over = max(c - 0.78, 0.0);
  c = min(c, 0.78) + 0.22 * (1.0 - exp(-over / 0.30));
  vec2 v = (vUv - vec2(0.5, 0.53)) * vec2(1.0, 0.86);
  float vig = smoothstep(0.32, 0.86, length(v));
  c = mix(c, c * vec3(0.66, 0.66, 0.80), vig * 0.62);
  c *= 1.0 - uDim;
  // paper tooth
  c *= 1.0 + b.z * 0.022 + (hash(px) - 0.5) * 0.022;
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;

const LEVELS = 4;
export class Pipeline {
  constructor(renderer) {
    this.r = renderer;
    this.scale = 1;
    this.tier = 0;
    this.blur = 0;                 // 0..1: soft backdrop behind the menu
    this.dim = 0;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.quad = new THREE.Mesh(tri);
    this.quad.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.add(this.quad);
    this.main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.down = Array.from({ length: LEVELS }, () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }));
    this.up = Array.from({ length: LEVELS - 1 }, () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }));
    this.mFirst = pass(DOWN, { tSrc: { value: null }, uPx: { value: new THREE.Vector2() }, uKnee: { value: 0.94 } }, { FIRST: '' });
    this.mDown = pass(DOWN, { tSrc: { value: null }, uPx: { value: new THREE.Vector2() }, uKnee: { value: 0 } });
    this.mUp = pass(UP, { tSrc: { value: null }, tAdd: { value: null }, uPx: { value: new THREE.Vector2() }, uMix: { value: 0.8 } });
    this.mFinal = pass(FINAL, { tSrc: { value: null }, tBloom: { value: null }, uBrush: { value: brushTexture() }, uRes: { value: new THREE.Vector2() }, uBloom: { value: 0.55 }, uWobble: { value: 1.5 }, uBlur: { value: 0 }, uDim: { value: 0 } });
    this.times = [];
    this.seen = [];                // mean frame time measured at each tier
    this.settled = false;
    this.watchFrom = performance.now() + 2500; // loading and shader compiling say nothing about the GPU
  }

  resize(w, h) {
    this.w = w; this.h = h;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.r.setPixelRatio(dpr);
    this.r.setSize(w, h, false);
    const W = Math.max(2, Math.round(w * dpr * this.scale)), H = Math.max(2, Math.round(h * dpr * this.scale));
    this.main.setSize(W, H);
    let a = W, b = H;
    this.down.forEach((t, i) => { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); t.setSize(a, b); if (this.up[i]) this.up[i].setSize(a, b); });
    this.mFinal.uniforms.uRes.value.set(w * dpr, h * dpr);
    this.mFinal.uniforms.uWobble.value = 1.35 * dpr;
  }

  blit(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }

  render(scene, camera) {
    const r = this.r;
    r.setRenderTarget(this.main);
    r.render(scene, camera);
    const auto = r.shadowMap.autoUpdate; // the passes below must not touch the shadow map
    r.shadowMap.autoUpdate = false;
    let src = this.main;
    const set = (m, t) => { m.uniforms.tSrc.value = t.texture; m.uniforms.uPx.value.set(1 / t.width, 1 / t.height); };
    // the first pass keeps only glows; with the menu open it keeps everything and doubles as blur
    this.mFirst.uniforms.uKnee.value = this.blur > 0.001 ? THREE.MathUtils.lerp(0.94, -0.6, Math.min(1, this.blur * 3)) : 0.94;
    this.down.forEach((t, i) => { const m = i === 0 ? this.mFirst : this.mDown; set(m, src); this.blit(m, t); src = t; });
    for (let i = LEVELS - 2; i >= 0; i--) {
      set(this.mUp, src);
      this.mUp.uniforms.tAdd.value = this.blur > 0.001 ? src.texture : this.down[i].texture;
      this.mUp.uniforms.uMix.value = this.blur > 0.001 ? 0 : 0.8;
      this.blit(this.mUp, this.up[i]);
      src = this.up[i];
    }
    const f = this.mFinal.uniforms;
    f.tSrc.value = this.main.texture; f.tBloom.value = src.texture; f.uBlur.value = this.blur; f.uDim.value = this.dim;
    this.blit(this.mFinal, null);
    r.shadowMap.autoUpdate = auto;
  }

  setTier(tier) {
    this.tier = tier;
    this.scale = [1, 0.82, 0.68, 0.56, 0.48][tier];
    const samples = tier < 2 ? 4 : 0;
    if (this.main.samples !== samples) { this.main.dispose(); this.main.samples = samples; }
    this.resize(this.w, this.h);
  }

  // Watch real frame times and lower the internal resolution when the GPU cannot keep up. If two
  // steps down barely help, pixels are not the problem (a battery saver's 30 fps cap, a busy CPU):
  // take the sharper picture back and leave it alone.
  adapt(ms) {
    if (this.settled || document.hidden || ms > 400 || performance.now() < this.watchFrom) { this.times.length = 0; return; }
    this.times.push(ms);
    if (this.times.length < 70) return;
    const t = this.times.sort((a, b) => a - b).slice(7, 63), mean = t.reduce((s, x) => s + x, 0) / t.length; // without the hitches
    this.times = [];
    this.seen[this.tier] = mean;
    if (mean > this.seen[this.tier - 2] * 0.85) { this.settled = true; this.setTier(this.tier - 2); }
    else if (mean > 24 && this.tier < 4) this.setTier(this.tier + 1);
  }
}
