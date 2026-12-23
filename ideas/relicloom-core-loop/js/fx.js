// Light effects: every glow in the game (power pulse, awakening orb, sparks, jam marks, drifting
// motes) is a camera-facing quad in one batch. Callers add glows between begin() and end() every
// frame, so nothing is ever left behind when a run stops or a level unloads.
import * as THREE from 'three';
import { WORLD } from './paint.js';

const CAP = 1200;
const VERT = /* glsl */`
attribute vec3 iPos; attribute vec4 iCol; attribute vec4 iShape; // half size, core strength, always on top, cover
attribute vec2 iKind; // KIND, turn in radians
varying vec2 vP; varying vec4 vC; varying vec2 vCore; varying vec2 vKind;
void main() {
  vP = position.xy; vC = iCol; vCore = iShape.yw; vKind = iKind;
  vec4 mv = viewMatrix * vec4(iPos, 1.0);
  mv.xy += position.xy * iShape.x;
  gl_Position = projectionMatrix * mv;
  if (iShape.z > 0.5) gl_Position.z = -0.999 * gl_Position.w;
}`;
const FRAG = /* glsl */`
varying vec2 vP; varying vec4 vC; varying vec2 vCore; varying vec2 vKind;
void main() {
  float r = length(vP);
  if (r > 1.0) discard;
  if (vKind.x > 0.5) {
    float a = atan(vP.y, vP.x) + vKind.y, k;
    if (vKind.x < 1.5) {        // RING: one loose brush stroke, thicker and thinner on its way round
      float w = vCore.x * (0.72 + 0.28 * sin(a * 3.0 + 1.0) * sin(a * 5.0));
      float d = (r - 0.84 - 0.012 * sin(a * 4.0)) / max(w, 0.004);
      k = exp(-d * d) + 0.30 * exp(-d * d * 0.09);
    } else if (vKind.x < 2.5) { // RAYS: uneven shafts of light that fade outward
      float s = 0.5 + 0.5 * sin(a * 9.0 + 1.7 * sin(a * 2.0));
      k = (pow(s, 3.0) * 0.8 + 0.2) * pow(1.0 - r, 1.7) * smoothstep(0.05, 0.22, r);
    } else {                    // CLASH: a jagged impact star, dark contour, pale in the middle
      const float N = 8.0, SEG = 6.2831853 / N;
      float i = floor(a / SEG + 0.5), t = abs(a - i * SEG), id = mod(i, N);
      float len = (mod(id, 2.0) < 0.5 ? 0.90 : 0.58) * (1.0 + 0.11 * sin(id * 2.4));
      vec2 q = r * vec2(cos(t), sin(t)), tip = vec2(len, 0.0), dent = 0.29 * vec2(cos(SEG * 0.5), sin(SEG * 0.5)), e = dent - tip;
      float d = ((q.x - tip.x) * e.y - (q.y - tip.y) * e.x) / length(e); // < 0 inside the star
      float aa = max(fwidth(d), 0.012);
      vec3 c = mix(vec3(0.24, 0.012, 0.030), vC.rgb, smoothstep(-0.030, -0.030 - aa * 2.0, d));
      c = mix(c, vec3(1.0, 0.84, 0.62), smoothstep(-0.085, -0.105 - aa, d));
      float al = max(smoothstep(aa, -aa, d), 0.42 * pow(1.0 - r, 1.6)) * min(vC.a, 1.0);
      gl_FragColor = vec4(mix(vC.rgb, c, smoothstep(aa, -aa, d)) * al, al * vCore.y);
      return;
    }
    gl_FragColor = vec4(vC.rgb * vC.a * k, min(1.0, vC.a * k) * vCore.y);
    return;
  }
  float f = 1.0 - r; f *= f;
  float a = vC.a * (f * f * 0.9 + smoothstep(0.34, 0.06, r) * vCore.x);
  // premultiplied: cover 0 only adds light, cover 1 also hides the bright stone behind, so a
  // coloured glow keeps its colour there instead of washing out to white
  gl_FragColor = vec4(vC.rgb * a, min(1.0, vC.a * (f * 1.5 + smoothstep(0.40, 0.10, r) * vCore.x)) * vCore.y);
}`;

export const KIND = { GLOW: 0, RING: 1, RAYS: 2, CLASH: 3 };

export class Fx {
  constructor() {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const inst = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(CAP * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; };
    g.setAttribute('iPos', this.aPos = inst(3));
    g.setAttribute('iCol', this.aCol = inst(4));
    g.setAttribute('iShape', this.aShape = inst(4));
    g.setAttribute('iKind', this.aKind = inst(2));
    this.geo = g;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, transparent: true, depthWrite: false }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 30;
    this.sparks = [];
    this.n = 0;
  }
  begin() { this.n = 0; }
  // glow: position, half size, colour, brightness; core = sharp hot centre, top = draw over
  // everything, cover = how much it hides what is behind (0 = light only). For a RING, core is the
  // width of the stroke.
  add(p, size, c, a, core = 0, top = false, cover = 0, kind = KIND.GLOW, turn = 0) {
    if (this.n >= CAP || a <= 0.002) return;
    const i = this.n++;
    this.aPos.array.set([p.x, p.y, p.z], i * 3);
    this.aCol.array.set([c.r, c.g, c.b, a], i * 4);
    this.aShape.array.set([size, core, top ? 1 : 0, cover], i * 4);
    this.aKind.array.set([kind, turn], i * 2);
  }
  end() {
    this.geo.instanceCount = this.n;
    for (const a of [this.aPos, this.aCol, this.aShape, this.aKind]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; }
  }
  clear() { this.sparks.length = 0; }

  // ---- sparks: short-lived particles that fall and fade
  burst(at, { n = 80, speed = 4, life = 1.4, size = 0.14, gravity = 1.6, colors = [GOLD, CREAM], up = 0.2 } = {}) {
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5 + up, Math.random() - 0.35).normalize().multiplyScalar(speed * (0.35 + Math.random() * 0.75));
      this.sparks.push({ p: at.clone(), v, t: 0, life: life * (0.55 + Math.random() * 0.6), size: size * (0.5 + Math.random()), g: gravity, c: colors[i % colors.length], tw: Math.random() * 6 });
    }
  }
  update(dt) {
    this.sparks = this.sparks.filter((s) => {
      s.t += dt;
      if (s.t >= s.life) return false;
      s.v.multiplyScalar(Math.exp(-dt * 2.0)); s.v.y -= s.g * dt;
      s.p.addScaledVector(s.v, dt);
      const k = s.t / s.life;
      this.add(s.p, s.size * (1 - 0.4 * k), s.c, (1 - k) * (0.75 + 0.25 * Math.sin(s.t * 30 + s.tw)) * 1.6, 1.4, false, 0.55);
      return true;
    });
  }
  // dust drifting through the light; stateless, so it costs nothing to keep
  motes(t, box) {
    const w = box.maxX - box.minX, h = box.maxY - box.minY;
    for (let i = 0; i < 38; i++) {
      const a = (i * 0.618034) % 1, b = (i * 0.754877) % 1, c = (i * 0.569840) % 1;
      const x = box.minX + (((a + t * (0.004 + 0.006 * b)) % 1) * w), y = box.minY + (((b + t * (0.006 + 0.008 * c)) % 1) * h);
      P.set(x + 0.4 * Math.sin(t * 0.5 + i), y, 1.2 + c * 4 + 0.3 * Math.sin(t * 0.31 + i * 2));
      const edge = Math.min(1, 4 * Math.min((x - box.minX) / w, 1 - (x - box.minX) / w, (y - box.minY) / h, 1 - (y - box.minY) / h));
      this.add(P, 0.05 + 0.05 * c, CREAM, 0.34 * edge * (0.5 + 0.5 * Math.sin(t * (0.6 + a) + i * 3)), 0.9);
    }
  }
}
const P = new THREE.Vector3();
export const GOLD = new THREE.Color(0xffae35), CREAM = new THREE.Color(0xfff0d2), WARM = new THREE.Color(0xffcd86), JAM = new THREE.Color(0xff2a1e);

// ---------------------------------------------------------------- awakening orb
// A pearl that lights the painted world around it (WORLD.uOrb) without a real light, so no
// shader ever has to recompile when it appears.
export function createOrb() {
  const g = new THREE.Group();
  const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.36, 40, 28), new THREE.ShaderMaterial({
    uniforms: { uTime: WORLD.uTime },
    vertexShader: /* glsl */`varying vec3 vN, vV, vO; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -mv.xyz; vO = position; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */`
      varying vec3 vN, vV, vO; uniform float uTime;
      void main() {
        vec3 n = normalize(vN); float ndv = clamp(dot(n, normalize(vV)), 0.0, 1.0);
        // stays below white, so the swirl is still there after the bloom
        float swirl = smoothstep(0.35, 0.75, 0.5 + 0.5 * sin(vO.y * 12.0 + 2.6 * sin(vO.x * 8.0 + uTime * 0.9) + uTime * 1.3));
        vec3 c = mix(vec3(0.95, 0.36, 0.05), vec3(1.0, 0.76, 0.36), smoothstep(0.05, 0.80, ndv));
        c = mix(c, vec3(1.0, 0.52, 0.30), swirl * 0.55);
        float hi = smoothstep(0.93, 0.985, dot(n, normalize(vec3(-0.42, 0.60, 0.68))));
        gl_FragColor = vec4(c * (0.70 + 0.16 * ndv) + hi * vec3(0.55, 0.52, 0.42), 1.0);
      }`,
  }));
  const hit = new THREE.Mesh(new THREE.SphereGeometry(0.95, 10, 8), new THREE.MeshBasicMaterial({ visible: false }));
  hit.userData.isOrbHit = true;
  g.add(pearl, hit);
  g.userData = { hit, pearl };
  return g;
}
export function lightOrb(p, strength) { WORLD.uOrb.value.set(p?.x ?? 0, p?.y ?? 0, p?.z ?? 0, strength); }

// ---------------------------------------------------------------- goal demo veil
// Dims the real machine, then clears depth so the ivory goal demo draws in front of it all and
// still hides its own back faces.
export function createVeil(opacity = 0.6) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { uA: { value: 0 } },
    vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'varying vec2 vP; uniform float uA; void main() { gl_FragColor = vec4(0.030, 0.042, 0.075, uA * (0.86 + 0.14 * dot(vP, vP))); }',
    transparent: true, depthTest: false, depthWrite: false,
  }));
  m.frustumCulled = false;
  m.renderOrder = 15;
  m.onAfterRender = (r) => r.clearDepth();
  m.userData.fade = (k) => { m.material.uniforms.uA.value = opacity * k; };
  return m;
}
