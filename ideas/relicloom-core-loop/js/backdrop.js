// The painted world behind the bench: three layers (sky, far islets, near islets and clouds)
// that slide against each other as the camera moves. Drawn first, as one full-screen triangle.
// The layers are painted by tools/paint-assets.py.
import * as THREE from 'three';
import { WORLD, GLSL_WORLD } from './paint.js';

const VERT = /* glsl */`
uniform mat4 uInvVP;
varying vec2 vUv; varying vec3 vNear, vFar;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  vec4 a = uInvVP * vec4(position.xy, -1.0, 1.0), b = uInvVP * vec4(position.xy, 1.0, 1.0);
  vNear = a.xyz / a.w; vFar = b.xyz / b.w;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;
const FRAG = /* glsl */`
uniform sampler2D tSky, tFar, tNear;
uniform vec4 uWin;    // centre and size of the visible window in picture coordinates
uniform vec2 uShift;  // parallax
uniform float uTime, uReady;
varying vec2 vUv; varying vec3 vNear, vFar;
${GLSL_WORLD}
void main() {
  vec2 p = uWin.xy + (vUv - 0.5) * uWin.zw;
  vec3 c = texture2D(tSky, p + uShift * 0.35).rgb;
  vec4 f = texture2D(tFar, p + uShift * 0.8 + vec2(0.0, sin(uTime * 0.21) * 0.0016));
  c = mix(c, f.rgb, f.a);
  vec4 n = texture2D(tNear, p + uShift * 1.5 + vec2(sin(uTime * 0.05) * 0.003, sin(uTime * 0.27 + 1.0) * 0.0022));
  c = mix(c, n.rgb, n.a);
  c = mix(vec3(0.55, 0.68, 0.72), c, uReady);
  // stay a step behind the workbench
  c = mix(c, vec3(0.74, 0.79, 0.83), 0.10);
  float s = uSat;
  if (uWave.w >= 0.0) { // colour returns through the sky as the wave passes
    vec3 d = vFar - vNear;
    s = worldSat(vNear + d * ((uWave.z - 3.0 - vNear.z) / min(d.z, -1e-3)));
  }
  gl_FragColor = vec4(worldTone(c, s), 1.0);
}`;

export function createBackdrop(base = './assets/') {
  const uniforms = {
    uSat: WORLD.uSat, uWave: WORLD.uWave, uTime: WORLD.uTime,
    tSky: { value: null }, tFar: { value: null }, tNear: { value: null },
    uWin: { value: new THREE.Vector4(0.5, 0.6, 0.8, 0.8) }, uShift: { value: new THREE.Vector2() },
    uInvVP: { value: new THREE.Matrix4() }, uReady: { value: 0 },
  };
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, depthTest: false, depthWrite: false }));
  mesh.frustumCulled = false;
  mesh.renderOrder = -100;
  const loader = new THREE.TextureLoader();
  const load = (name) => new Promise((res) => loader.load(base + name, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; res(t); }, undefined, () => res(null)));
  const ready = Promise.all(['sky.webp', 'far.webp', 'near.webp'].map(load)).then(([a, b, c]) => {
    if (!a || !b || !c) return false; // a flat sky is a fine fallback
    uniforms.tSky.value = a; uniforms.tFar.value = b; uniforms.tNear.value = c;
    uniforms.uReady.value = 1;
    return true;
  });
  const inv = uniforms.uInvVP.value;
  return {
    mesh, ready,
    update(camera, rig) {
      inv.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
      let h = 0.80, w = (h * camera.aspect) / (2048 / 1152);
      if (w > 0.84) { h *= 0.84 / w; w = 0.84; }
      const az = (rig.az + rig.lean.x * 0.02) / 1.05, el = rig.el - rig.lean.y * 0.012;
      // looking further down shows more of the cloud sea
      const cy = 0.56 - 0.20 * THREE.MathUtils.smoothstep(el, 0.17, 1.4);
      uniforms.uWin.value.set(0.5, Math.max(h / 2, Math.min(1 - h / 2, cy)), w, h);
      uniforms.uShift.value.set(az * 0.050, -(el - 0.35) * 0.03);
    },
  };
}
