// The painted look. Surfaces are shaded like gouache: a palette ramp (deep, shade, mid, light)
// instead of physical light, broken up by brush dabs that tilt the normal and shift the tone,
// with worn highlights on bevels and dark contours where a rounded edge turns away.
//
// It also owns the two things the game drives through materials:
//   * world saturation: before L6 the world is an underpainting (cool shadows, warm lights, 35%
//     colour); the L6 awakening floods colour outward from the flower (setWave).
//   * state tint: cyan / red / gold are mixed in after desaturation, so they stay vivid.
import * as THREE from 'three';

// Colours reserved for interaction states (plan 4.5): cyan = hover / legal preview,
// red = illegal / jam, gold = success / awaken. Nothing else in the scene uses them.
export const STATE = { cyan: 0x35d6e6, red: 0xff3030, gold: 0xffbf2e };

// ---------------------------------------------------------------- palettes (sRGB)
// deep: contour and wells, shade: shadow side, mid: local colour, light: lit side, spec: glint,
// patchA / patchB: the off-hue dabs that keep a surface from looking flat.
export const PAL = {
  brass: { deep: '#43291d', shade: '#855a2e', mid: '#c8943d', light: '#f3d183', spec: '#fff0c4', patchA: '#9a8d52', patchB: '#a08f7c' },
  steel: { deep: '#2f3446', shade: '#5f687f', mid: '#98a3b3', light: '#d3dbe4', spec: '#ffffff', patchA: '#a89c8e', patchB: '#7486a6' },
  shaft: { deep: '#262a38', shade: '#4b5267', mid: '#788396', light: '#b9c3d0', spec: '#f4f8ff', patchA: '#8d8377', patchB: '#5f7090' },
  iron: { deep: '#14131b', shade: '#262530', mid: '#3d3c49', light: '#6d6c7c', spec: '#b9bccb', patchA: '#4a4040', patchB: '#364053' },
  stone: { deep: '#6f6a8c', shade: '#a59db6', mid: '#dccabf', light: '#f6e6d6', spec: '#fff8ee', patchA: '#c9b5c0', patchB: '#ecd6bd' },
  stoneDim: { deep: '#59567a', shade: '#8a84a2', mid: '#bfaea9', light: '#e0cfc1', spec: '#fff3e6', patchA: '#aa9aac', patchB: '#cdb7a0' },
  frame: { deep: '#232a40', shade: '#41506d', mid: '#647993', light: '#9db2c6', spec: '#eaf4ff', patchA: '#a86a48', patchB: '#55709a' },
  wood: { deep: '#352733', shade: '#614747', mid: '#8f6c55', light: '#c19b78', spec: '#ecd0a8', patchA: '#7c6660', patchB: '#a07c58' },
  darkWood: { deep: '#261b27', shade: '#443138', mid: '#6b4a40', light: '#a07658', spec: '#dcb586', patchA: '#5e4648', patchB: '#7d583f' },
  slate: { deep: '#171d28', shade: '#273240', mid: '#3c4b59', light: '#5d707c', spec: '#a5bcc4', patchA: '#465a5a', patchB: '#34435c' },
  moss: { deep: '#24454c', shade: '#3f6b54', mid: '#7b9850', light: '#bcc76c', spec: '#eef0b0', patchA: '#5b8a5c', patchB: '#9aab4f' },
  leaf: { deep: '#24484f', shade: '#3e735f', mid: '#6f9f59', light: '#b4cf7c', spec: '#f0f6c0', patchA: '#508a6b', patchB: '#97b352' },
  cream: { deep: '#6e5a5f', shade: '#b3a093', mid: '#ead9bd', light: '#fbf1de', spec: '#ffffff', patchA: '#d6c3b0', patchB: '#f0dcae' },
  ink: { deep: '#15161f', shade: '#23252f', mid: '#363a45', light: '#5a606d', spec: '#a7b0bd', patchA: '#3e3a42', patchB: '#2f3a4a' },
};

export const col = (c) => new THREE.Color(c);
const linear = (p) => ['deep', 'shade', 'mid', 'light', 'spec', 'patchA', 'patchB'].map((k) => { const c = col(p[k] || p.mid); return new THREE.Vector3(c.r, c.g, c.b); });

// palette derived from one colour, for painted display parts
export function tone(hex, o = {}) {
  const c = col(hex), hsl = c.getHSL({ h: 0, s: 0, l: 0 });
  const mk = (dh, ds, l) => new THREE.Color().setHSL((hsl.h + dh + 1) % 1, Math.max(0, Math.min(1, hsl.s * ds)), Math.max(0, Math.min(1, l)));
  const toCool = (x, k) => x.lerp(col(o.shadow || '#4a4a78'), k);
  return {
    deep: toCool(mk(0.02, 0.9, hsl.l * 0.32), 0.25), shade: toCool(mk(0.015, 0.95, hsl.l * 0.66), 0.22), mid: c,
    light: mk(-0.015, 1, hsl.l + (1 - hsl.l) * 0.42), spec: mk(-0.02, 0.6, hsl.l + (1 - hsl.l) * 0.85),
    patchA: mk(0.035, 0.85, hsl.l * 0.92), patchB: mk(-0.035, 1.0, Math.min(1, hsl.l * 1.08)),
  };
}

// ---------------------------------------------------------------- brush texture
// Tileable field of overlapping brush dabs. RG = how the dab tilts the surface, B = its tone.
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function brushCanvas(S = 512) {
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d', { alpha: false });
  g.fillStyle = 'rgb(128,128,128)';
  g.fillRect(0, 0, S, S);
  const R = rng(20261219), gauss = () => (R() + R() + R() - 1.5) / 1.5;
  const dab = (x, y, len, wid, ang, alpha) => {
    const ca = Math.cos(ang), sa = Math.sin(ang), n = 9, pts = [];
    // irregular capsule: flat start, ragged end
    for (let i = 0; i < n * 2; i++) {
      const t = i < n ? i / (n - 1) : 1 - (i - n) / (n - 1), side = i < n ? -1 : 1;
      const w = wid * 0.5 * (0.78 + 0.22 * Math.sin(Math.PI * Math.min(1, t * 1.15))) * (0.88 + 0.24 * R());
      const u = (t - 0.5) * len + (t < 0.05 || t > 0.95 ? (R() - 0.5) * len * 0.16 : 0);
      pts.push([x + u * ca - side * w * sa, y + u * sa + side * w * ca]);
    }
    const tint = (v) => Math.max(0, Math.min(255, Math.round(128 + 118 * v)));
    g.fillStyle = `rgba(${tint(gauss())},${tint(gauss())},${tint(gauss() * 1.15)},${alpha})`;
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
      if (x + ox < -len || x + ox > S + len || y + oy < -len || y + oy > S + len) continue;
      g.beginPath();
      pts.forEach(([px, py], i) => (i ? g.lineTo(px + ox, py + oy) : g.moveTo(px + ox, py + oy)));
      g.closePath();
      g.fill();
    }
  };
  const lay = (n, l0, l1, w0, w1, alpha) => { for (let i = 0; i < n; i++) dab(R() * S, R() * S, l0 + R() * (l1 - l0), w0 + R() * (w1 - w0), -0.62 + gauss() * 0.5, alpha); };
  lay(520, 70, 120, 30, 46, 1);
  lay(900, 40, 84, 16, 30, 0.95);
  lay(900, 22, 46, 9, 16, 0.8);
  lay(700, 14, 34, 3, 6, 0.4);
  return c;
}

let brushTex = null;
export function brushTexture() {
  if (brushTex) return brushTex;
  brushTex = new THREE.CanvasTexture(brushCanvas());
  brushTex.wrapS = brushTex.wrapT = THREE.RepeatWrapping;
  brushTex.colorSpace = THREE.NoColorSpace;
  brushTex.anisotropy = 4;
  return brushTex;
}

// ---------------------------------------------------------------- shared uniforms
// Same objects in every painted material, so one write updates the whole world.
export const WORLD = {
  uBrush: { value: null },
  uSat: { value: 0.35 },
  uWave: { value: new THREE.Vector4(0, 0, 0, -1) }, // centre xyz, radius (< 0: off)
  uOrb: { value: new THREE.Vector4(0, 0, 0, 0) },   // awakening orb: position, strength
  uOrbCol: { value: new THREE.Color(0xffcf70) },
  uTime: { value: 0 },
  uDapple: { value: 0.16 },
};

export function setSaturation(s) { WORLD.uSat.value = s; }
export const getSaturation = () => WORLD.uSat.value;
export function setWave(center, radius) { WORLD.uWave.value.set(center?.x ?? 0, center?.y ?? 0, center?.z ?? 0, radius); }

// GLSL shared by the painted material, the backdrop and the thumbnails
export const GLSL_WORLD = /* glsl */`
uniform float uSat;
uniform vec4 uWave;
vec3 worldTone(vec3 c, float s) {
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  // grisaille: blue-violet shadows, cream lights and a touch more contrast than the colours have
  float k = l * (0.80 + 0.36 * smoothstep(0.03, 0.55, l));
  vec3 under = k * mix(vec3(0.74, 0.88, 1.46), vec3(1.10, 1.0, 0.84), smoothstep(0.015, 0.50, l));
  return mix(under, c, s);
}
float worldSat(vec3 p) {
  if (uWave.w < 0.0) return uSat;
  float d = length((p - uWave.xyz) * vec3(1.0, 1.0, 0.6));
  return mix(uSat, 1.0, 1.0 - smoothstep(uWave.w - 3.0, uWave.w, d));
}
`;

// ---------------------------------------------------------------- painted material
const VERT = /* glsl */`
#include <common>
#include <shadowmap_pars_vertex>
attribute vec3 aPaint;
#ifdef USE_ACOL
attribute vec3 aCol;
varying vec3 vCol;
#endif
varying vec3 vPaint, vObj, vObjN, vViewN, vViewP, vWorld;
#ifdef USE_DECAL
uniform vec4 uDecalBox;
varying vec2 vDecal;
#endif
void main() {
  #include <beginnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <project_vertex>
  vec4 worldPosition = modelMatrix * vec4(transformed, 1.0);
  #include <shadowmap_vertex>
  vPaint = aPaint;
  #ifdef USE_ACOL
  vCol = aCol;
  #endif
  vec3 sc = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));
  vObj = position * sc;
  vObjN = normal;
  vViewN = transformedNormal;
  vViewP = -mvPosition.xyz;
  vWorld = worldPosition.xyz;
  #ifdef USE_DECAL
  vDecal = (position.xy - uDecalBox.xy) / uDecalBox.zw;
  #endif
}`;

const FRAG = /* glsl */`
#include <common>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
uniform mat3 normalMatrix;
uniform sampler2D uBrush;
uniform vec3 uPal[7];
#ifdef USE_ALT
uniform vec3 uAlt[7];
#endif
uniform vec3 uSeed;
uniform vec4 uDab;      // scale, tilt, tone, patch amount
uniform vec4 uFeel;     // metal, edge wear, contour, base tone
uniform vec4 uTint;     // state colour, strength
uniform float uOpacity;
uniform float uGlow;
uniform float uTime, uDapple;
uniform vec4 uOrb;
uniform vec3 uOrbCol;
varying vec3 vPaint, vObj, vObjN, vViewN, vViewP, vWorld;
#ifdef USE_ACOL
varying vec3 vCol;
#endif
#ifdef USE_DECAL
uniform sampler2D uDecal;
varying vec2 vDecal;
#endif
${GLSL_WORLD}

vec3 toWorld(vec3 v) { return normalize((vec4(v, 0.0) * viewMatrix).xyz); }

float keyShadow(vec2 brush) {
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
  if (!receiveShadow) return 1.0;
  vec3 sc = vDirectionalShadowCoord[0].xyz / vDirectionalShadowCoord[0].w;
  sc.z += directionalLightShadows[0].shadowBias;
  if (sc.x < 0.0 || sc.x > 1.0 || sc.y < 0.0 || sc.y > 1.0 || sc.z > 1.0) return 1.0;
  vec2 tx = directionalLightShadows[0].shadowRadius / directionalLightShadows[0].shadowMapSize;
  sc.xy += brush * tx * 0.9;   // ragged, hand-painted shadow edge
  float s = 0.0;
  #define TAP(X, Y) s += texture(directionalShadowMap[0], vec3(sc.xy + vec2(X, Y) * tx, sc.z));
  TAP(0.0, 0.0) TAP(-0.61, 0.31) TAP(0.55, 0.52) TAP(0.24, -0.69) TAP(-0.42, -0.55)
  TAP(0.93, -0.12) TAP(-0.95, -0.24) TAP(-0.12, 0.92) TAP(0.72, -0.71) TAP(-0.77, 0.75)
  return s * 0.1;
  #else
  return 1.0;
  #endif
}

vec3 ramp(vec3 p[7], float t) {
  vec3 c = mix(p[0], p[1], smoothstep(0.02, 0.28, t));
  c = mix(c, p[2], smoothstep(0.22, 0.56, t));
  return mix(c, p[3], smoothstep(0.54, 1.02, t));
}

void main() {
  // ---- brush dabs, projected from three sides in object space
  vec3 on = normalize(vObjN);
  vec3 bw = pow(abs(on), vec3(5.0));
  bw /= bw.x + bw.y + bw.z;
  vec3 q = vObj * uDab.x + uSeed;
  vec3 bx = texture2D(uBrush, q.zy).xyz - 0.5, by = texture2D(uBrush, q.xz + 0.37).xyz - 0.5, bz = texture2D(uBrush, q.xy + 0.71).xyz - 0.5;
  vec3 tilt = vec3(0.0, bx.y, bx.x) * bw.x + vec3(by.x, 0.0, by.y) * bw.y + vec3(bz.x, bz.y, 0.0) * bw.z;
  float dab = (bx.z * bw.x + by.z * bw.y + bz.z * bw.z) * 2.0;           // -1..1
  vec2 lq = bw.z > 0.45 ? q.xy : (bw.y > 0.45 ? q.xz : q.zy);
  vec3 big = texture2D(uBrush, lq * 0.27 + 0.13).xyz - 0.5;              // large colour patches

  vec3 V = normalize(vViewP);
  vec3 Ng = normalize(vViewN);
  #ifdef DOUBLE_SIDED
  Ng *= gl_FrontFacing ? 1.0 : -1.0;
  #endif
  vec3 N = normalize(Ng + normalMatrix * tilt * uDab.y);
  vec3 Nw = toWorld(N);
  float ndv = clamp(dot(Ng, V), 0.0, 1.0);

  // ---- light
  // clamped: on edge-on slivers MSAA evaluates varyings outside the triangle, far out of range
  float edge = clamp(vPaint.x, 0.0, 1.0), occ = clamp(vPaint.y, 0.0, 1.0);
  vec3 L = vec3(0.0, 0.7, 0.7), key3 = vec3(1.0);
  #if NUM_DIR_LIGHTS > 0
  L = directionalLights[0].direction;
  #endif
  float shadow = keyShadow(tilt.xy * 2.0);
  // light through leaves: slow, soft, only just there
  vec2 lp = vec2(vWorld.x + vWorld.z * 0.3, vWorld.y - vWorld.z * 0.8) * 0.043;
  float leaves = texture2D(uBrush, lp + vec2(sin(uTime * 0.11), cos(uTime * 0.09)) * 0.012).z;
  shadow *= 1.0 - uDapple * smoothstep(0.52, 0.42, leaves);

  float wrap = smoothstep(-0.30, 1.0, dot(N, L));
  float hemi = 0.5 + 0.5 * Nw.y;
  float lit = wrap * shadow;
  float t = (0.13 + 0.17 * hemi) * (1.0 - 0.85 * occ) + 0.54 * lit * (1.0 - 0.62 * occ) + uFeel.w;

  // ---- metal: soft sky / ground reflection and a broad glint, both broken by the dabs
  vec3 H = normalize(L + V);
  float ndh = max(dot(N, H), 0.0);
  float metal = uFeel.x;
  vec3 Rw = toWorld(reflect(-V, N));
  float sky = smoothstep(-0.75, 0.9, Rw.y);
  t += metal * ((sky - 0.46) * 0.40 * (1.0 - 0.6 * occ));
  float glint = pow(ndh, 14.0) * (0.35 + 0.65 * shadow);
  t += metal * glint * 0.22;
  t += dab * uDab.z * (0.55 + 0.45 * lit);

  // ---- colour
  vec3 pal[7];
  for (int i = 0; i < 7; i++) {
    pal[i] = uPal[i];
    #ifdef USE_ALT
    pal[i] = mix(pal[i], uAlt[i], clamp(vPaint.z, 0.0, 1.0));
    #endif
  }
  vec3 c = ramp(pal, clamp(t, 0.0, 1.1));
  float bright = 0.35 + 0.75 * clamp(t, 0.0, 1.0);
  c = mix(c, pal[5] * bright * 1.25, smoothstep(0.10, 0.34, big.z + dab * 0.10) * uDab.w);
  c = mix(c, pal[6] * bright * 1.25, smoothstep(0.12, 0.34, big.x - dab * 0.10) * uDab.w);
  #ifdef USE_ACOL
  c *= clamp(vCol, 0.0, 1.5);
  #endif
  #ifdef USE_DECAL
  vec4 d = texture2D(uDecal, vDecal);
  c = mix(c, d.rgb * mix(vec3(0.42, 0.42, 0.62), vec3(1.12, 1.08, 1.0), smoothstep(0.1, 0.8, t)), d.a);
  #endif

  // worn, chipped highlight along bevels and the bright glint on metal
  float wear = edge * uFeel.y * smoothstep(-0.75, 0.35, dab + big.y * 1.2);
  c = mix(c, pal[3], wear * (0.22 + 0.62 * lit));
  c += pal[4] * wear * lit * (0.05 + 0.20 * metal);
  c += pal[4] * metal * pow(ndh, 46.0) * shadow * 0.42;
  // dark contour where a rounded edge turns away from the eye
  c = mix(c, pal[0], (1.0 - smoothstep(0.10, 0.46, ndv)) * uFeel.z);

  // warm light from the awakening orb
  if (uOrb.w > 0.0) {
    vec3 od = uOrb.xyz - vWorld;
    float r2 = dot(od, od);
    c += (pal[2] * 0.7 + 0.12) * uOrbCol * uOrb.w * (0.35 + 0.65 * max(dot(Nw, normalize(od)), 0.0)) / (1.0 + r2 * 0.55);
  }

  c = worldTone(c, worldSat(vWorld));
  // state tint on top of the (possibly grey) world
  float lum = dot(c, vec3(0.3, 0.6, 0.1));
  c = mix(c, uTint.rgb * (0.16 + 1.15 * lum), uTint.a * 0.72);
  c += uTint.rgb * uTint.a * (0.05 + 0.55 * pow(1.0 - ndv, 2.0) + 0.30 * edge);
  c += pal[2] * uGlow;
  gl_FragColor = vec4(c, uOpacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// kind: how the surface behaves under the brush
const FEEL = {
  metal: { metal: 1, edge: 1, contour: 0.75, base: 0, scale: 0.23, tilt: 0.5, tone: 0.115, patch: 0.42 },
  stone: { metal: 0, edge: 0.9, contour: 0.15, base: 0.03, scale: 0.17, tilt: 0.75, tone: 0.15, patch: 0.55 },
  wood: { metal: 0, edge: 0.7, contour: 0.35, base: 0, scale: 0.26, tilt: 0.5, tone: 0.15, patch: 0.45 },
  matte: { metal: 0, edge: 0.55, contour: 0.35, base: 0.02, scale: 0.30, tilt: 0.5, tone: 0.12, patch: 0.3 },
  leaf: { metal: 0, edge: 0, contour: 0, base: 0.02, scale: 0.42, tilt: 0.9, tone: 0.2, patch: 0.5 },
  enamel: { metal: 0.35, edge: 0.9, contour: 0.55, base: 0.05, scale: 0.30, tilt: 0.35, tone: 0.09, patch: 0.22 },
};

// opts: { pal, alt?, feel, seed?, side?, vcol?, decal?, decalBox?, opacity?, ...FEEL overrides }
export function painted(opts) {
  const f = { ...FEEL[opts.feel || 'matte'], ...opts };
  if (!WORLD.uBrush.value) WORLD.uBrush.value = brushTexture();
  const R = rng(opts.seed ?? 7);
  const uniforms = {
    ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights),
    ...WORLD,
    uPal: { value: linear(typeof f.pal === 'string' ? PAL[f.pal] : f.pal) },
    uSeed: { value: new THREE.Vector3(R(), R(), R()) },
    uDab: { value: new THREE.Vector4(f.scale, f.tilt, f.tone, f.patch) },
    uFeel: { value: new THREE.Vector4(f.metal, f.edge, f.contour, f.base) },
    uTint: { value: new THREE.Vector4(0, 0, 0, 0) },
    uOpacity: { value: f.opacity ?? 1 },
    uGlow: { value: 0 },
  };
  const defines = {};
  if (f.alt) { defines.USE_ALT = ''; uniforms.uAlt = { value: linear(typeof f.alt === 'string' ? PAL[f.alt] : f.alt) }; }
  if (f.vcol) defines.USE_ACOL = '';
  if (f.decal) { defines.USE_DECAL = ''; uniforms.uDecal = { value: f.decal }; uniforms.uDecalBox = { value: new THREE.Vector4(...f.decalBox) }; }
  const m = new THREE.ShaderMaterial({
    uniforms, defines, vertexShader: VERT, fragmentShader: FRAG, lights: true,
    side: f.side ?? THREE.FrontSide, transparent: (f.opacity ?? 1) < 1,
  });
  m.userData = { painted: true, opts };
  return m;
}

// free the GPU side of everything under root, except geometry and materials marked as shared
export function disposeTree(root) {
  root.traverse((o) => {
    if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose();
    if (o.material) for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (!m.userData.shared) m.dispose();
  });
}

// State tint on a part or any group of painted meshes: null clears it.
const tintCol = new THREE.Color();
export function setTint(obj, color, strength = 0.6) {
  obj.traverse((o) => {
    const u = o.isMesh && o.material && o.material.uniforms && o.material.uniforms.uTint;
    if (!u) return;
    if (color == null) u.value.set(0, 0, 0, 0);
    else { tintCol.setHex(color); u.value.set(tintCol.r, tintCol.g, tintCol.b, Math.max(0, Math.min(1, strength))); }
  });
}
