// 물·모래 격자를 화면에 그린다: 모래(젖음·다짐·물속 빛무늬)와 물(굴절·반사·거품).
import * as THREE from 'three';

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
let NOISE = null;
// 이어 붙는(타일) 잡음 두 장: A = (세포 경계, 구름, 세포 중심, 구름2), B = (잔물결 기울기 x, y)
export function noiseTextures() {
  if (NOISE) return NOISE;
  const N = 256, R = rng(7);
  const lattice = (n) => { const a = new Float32Array(n * n); for (let i = 0; i < a.length; i++) a[i] = R(); return a; };
  const L = [lattice(4), lattice(8), lattice(16), lattice(32), lattice(64)];
  const val = (g, n, x, y) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = g[((yi % n + n) % n) * n + ((xi % n + n) % n)], b = g[((yi % n + n) % n) * n + (((xi + 1) % n + n) % n)], c = g[(((yi + 1) % n + n) % n) * n + ((xi % n + n) % n)], d = g[(((yi + 1) % n + n) % n) * n + (((xi + 1) % n + n) % n)];
    return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy; };
  const fbm = (x, y, o0, oct) => { let s = 0, a = 0.5, t = 0; for (let o = 0; o < oct; o++) { const n = 4 << (o + o0); s += a * val(L[o + o0], n, x * n, y * n); t += a; a *= 0.5; } return s / t; };
  const C = 9, pts = []; for (let i = 0; i < C * C; i++) pts.push([R(), R()]);
  const worley = (x, y) => { const cx = Math.floor(x * C), cy = Math.floor(y * C); let f1 = 9, f2 = 9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const gx = cx + i, gy = cy + j, p = pts[((gy % C + C) % C) * C + ((gx % C + C) % C)], dx = (gx + p[0]) / C - x, dy = (gy + p[1]) / C - y, d = Math.sqrt(dx * dx + dy * dy) * C; if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d; }
    return [f1, f2]; };
  const A = new Uint8Array(N * N * 4), B = new Uint8Array(N * N * 4), hgt = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N, v = y / N, i = (y * N + x) * 4, w = worley(u + 0.04 * (fbm(u, v, 1, 2) - 0.5), v + 0.04 * (fbm(u + 0.5, v + 0.3, 1, 2) - 0.5));
    A[i] = Math.min(255, (w[1] - w[0]) * 255); A[i + 1] = fbm(u, v, 1, 4) * 255; A[i + 2] = Math.min(255, w[0] * 200); A[i + 3] = fbm(u + 0.37, v + 0.71, 0, 4) * 255;
    hgt[y * N + x] = fbm(u, v, 1, 3) + 0.35 * fbm(u + 0.2, v + 0.6, 3, 2); }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 4, dx = hgt[y * N + (x + 1) % N] - hgt[y * N + (x + N - 1) % N], dy = hgt[((y + 1) % N) * N + x] - hgt[((y + N - 1) % N) * N + x];
    B[i] = Math.max(0, Math.min(255, 128 + dx * 2600)); B[i + 1] = Math.max(0, Math.min(255, 128 + dy * 2600)); B[i + 2] = 255; B[i + 3] = 255; }
  const mk = d => { const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; };
  return NOISE = { A: mk(A), B: mk(B) };
}

const HY_DECL = `
uniform sampler2D uHy1; uniform sampler2D uHy2; uniform sampler2D tNoiseA; uniform vec4 uHyRect; uniform float uTime; uniform vec3 uSunDir; uniform vec3 uSunCol;
uniform sampler2D tEnv; uniform float uSheenRefl; uniform float uSparkle;
uniform vec3 uAbsorb; uniform float uCaustic; uniform float uCausticScale; uniform vec3 uDryMul; uniform vec3 uWetMul; uniform float uDapple; uniform float uDappleMin;
varying vec3 vWp;
vec2 hyEq(vec3 d){ return vec2(atan(d.z, d.x) * 0.15915494 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5); }
float hyWeb(vec2 p, float w){ return 1.0 - smoothstep(0.0, w, texture2D(tNoiseA, p).r); }
float hyCaus(vec2 p, float t){ vec2 wob = (texture2D(tNoiseA, p * uCausticScale * 0.37 + t * 0.011).ga - 0.5) * 0.22;
  float a = hyWeb(p * uCausticScale + wob + t * vec2(0.021, 0.013), 0.13); float b = hyWeb(p * uCausticScale * 1.43 - wob * 1.3 - t * vec2(0.017, -0.019) + 0.31, 0.17); return a * b * 2.4 + min(a, b) * 0.5; }
float hyDapple(vec2 p, float t){ float a = texture2D(tNoiseA, p * 0.23 + t * vec2(0.004, 0.002)).g; float b = texture2D(tNoiseA, p * 0.61 - t * vec2(0.003, 0.005) + 0.4).a; return smoothstep(0.38, 0.62, a * 0.65 + b * 0.35); }
`;

const WATER_VS = `uniform sampler2D uHy1; uniform vec4 uHyRect; varying vec3 vWp; varying vec2 vHuv;
void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vHuv = (wp.xz - uHyRect.xy) * uHyRect.zw; wp.y = texture2D(uHy1, vHuv).r + 0.0005; vWp = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`;
const WATER_FS = `uniform sampler2D uHy1, uHy2, tScene, tEnv, tNoiseA, tNoiseB; uniform vec4 uHyRect; uniform vec2 uRes, uHyTexel;
uniform float uSpec, uSkyMin, uTime, uCell, uEnvI, uRefr, uRipple, uRs, uFs, uScatK, uFoamGain; uniform vec3 uSunDir, uSunCol, uScatter, uDeep, uAmb;
varying vec3 vWp; varying vec2 vHuv;
vec2 eqUv(vec3 d){ return vec2(atan(d.z, d.x) * 0.15915494 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5); }
void main(){
  vec4 h1 = texture2D(uHy1, vHuv); vec4 h2 = texture2D(uHy2, vHuv);
  float depth = h1.g, foam = h1.b * uFoamGain;
  float aW = smoothstep(0.0003, 0.0032, depth);
  if (aW < 0.004 && foam < 0.02) discard;
  vec2 vel = h2.rg; float ph = fract(uTime * 0.45), w = abs(1.0 - 2.0 * ph);
  vec2 wuv = vWp.xz, fa = wuv - vel * ph * 0.6, fb = wuv - vel * fract(ph + 0.5) * 0.6;
  vec2 r1 = mix(texture2D(tNoiseB, fa * uRs + vec2(0.0, uTime * 0.02)).rg, texture2D(tNoiseB, fb * uRs + 0.37).rg, w) * 2.0 - 1.0;
  vec2 r2 = texture2D(tNoiseB, wuv * uRs * 2.7 + uTime * vec2(0.03, -0.05)).rg * 2.0 - 1.0;
  float rs = uRipple * (0.2 + 0.8 * smoothstep(0.0, 0.03, depth)) * (0.7 + min(length(vel), 1.5));
  float hx = texture2D(uHy1, vHuv + vec2(uHyTexel.x, 0.0)).r - texture2D(uHy1, vHuv - vec2(uHyTexel.x, 0.0)).r;
  float hz = texture2D(uHy1, vHuv + vec2(0.0, uHyTexel.y)).r - texture2D(uHy1, vHuv - vec2(0.0, uHyTexel.y)).r;
  vec2 slope = vec2(hx, hz) / (2.0 * uCell) * aW;
  vec3 n = normalize(vec3(-slope.x + (r1.x + 0.6 * r2.x) * rs, 1.0, -slope.y + (r1.y + 0.6 * r2.y) * rs));
  vec3 V = normalize(cameraPosition - vWp); float nv = max(dot(n, V), 0.0);
  float fres = 0.02 + 0.98 * pow(1.0 - nv, 5.0);
  vec2 suv = gl_FragCoord.xy / uRes;
  vec3 under = texture2D(tScene, suv + n.xz * uRefr * clamp(depth / 0.03, 0.0, 1.0)).rgb;
  vec3 wlit = uAmb * 0.55 + uSunCol * 0.2;
  vec3 wcol = mix(uScatter, uDeep, smoothstep(0.05, 0.2, depth)) * wlit;
  under = mix(under, wcol, 1.0 - exp(-depth * uScatK));
  vec3 R = reflect(-V, n); R.y = abs(R.y);
  vec3 env = texture2D(tEnv, eqUv(R)).rgb * uEnvI;
  float sd = max(dot(R, uSunDir), 0.0); vec3 spec = uSunCol * (pow(sd, 1400.0) * 60.0 + pow(sd, 90.0) * 0.5) * uSpec;
  vec3 col = mix(under, env, clamp(fres + uSkyMin * aW, 0.0, 1.0)) + spec * aW;
  float cloud = texture2D(tNoiseA, wuv * uFs * 0.45).g;
  float sp = length(vel);
  float edge = (1.0 - smoothstep(0.0008, 0.006, depth)) * smoothstep(0.04, 0.22, sp) * smoothstep(0.0, 0.0006, depth);
  foam += edge * 0.9;
  float n1 = mix(texture2D(tNoiseA, fa * uFs).b, texture2D(tNoiseA, fb * uFs + 0.5).b, w);
  float n2 = mix(texture2D(tNoiseA, fa * uFs * 2.3 + 0.2).b, texture2D(tNoiseA, fb * uFs * 2.3 + 0.7).b, w);
  float pat = clamp(0.55 * n1 + 0.45 * n2 + (cloud - 0.5) * 0.9, 0.0, 1.0);
  float fm = smoothstep(0.0, 0.22, foam - (1.0 - pat) * 0.9);
  vec3 foamCol = (uAmb + uSunCol * (0.35 + 0.65 * max(dot(n, uSunDir), 0.0))) * 0.9;
  col = mix(col, foamCol, fm * 0.94);
  gl_FragColor = vec4(col, max(aW, fm));
}`;

export class HydroView {
  constructor(gfx, hydro, opt = {}) {
    this.gfx = gfx; this.h = hydro; const { W, H, cs, n } = hydro;
    this.ox = -(W - 1) * cs / 2; this.oz = -(H - 1) * cs / 2;
    const N = noiseTextures();
    this.d1 = new Uint16Array(n * 4); this.d2 = new Uint16Array(n * 4);
    const mk = d => { const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true; return t; };
    this.t1 = mk(this.d1); this.t2 = mk(this.d2);
    this.U = { // 모든 재질이 함께 쓰는 값
      uHy1: { value: this.t1 }, uHy2: { value: this.t2 }, tNoiseA: { value: N.A }, tNoiseB: { value: N.B },
      uHyRect: { value: new THREE.Vector4(this.ox - cs / 2, this.oz - cs / 2, 1 / (W * cs), 1 / (H * cs)) }, uHyTexel: { value: new THREE.Vector2(1 / W, 1 / H) },
      uTime: { value: 0 }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) },
      uAbsorb: { value: new THREE.Vector3(14, 5, 3.5) }, uCaustic: { value: 1 }, uCausticScale: { value: 1.6 },
      tEnv: { value: null }, uSheenRefl: { value: 1.6 }, uSparkle: { value: 1 },
      uDryMul: { value: new THREE.Vector3(2.2, 2.05, 1.8) }, uWetMul: { value: new THREE.Vector3(0.9, 0.86, 0.8) }, uDapple: { value: 0 }, uDappleMin: { value: 0.42 },
    };
    // 모래
    const g = this.geo = new THREE.PlaneGeometry((W - 1) * cs, (H - 1) * cs, W - 1, H - 1); g.rotateX(-Math.PI / 2);
    const uv = g.attributes.uv; const rep = opt.uvPerMeter ?? 1.6;
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) uv.setXY(z * W + x, x * cs * rep, z * cs * rep);
    g.setAttribute('aAO', new THREE.BufferAttribute(new Float32Array(n).fill(1), 1));
    this.pos = g.attributes.position; this.nor = g.attributes.normal; this.ao = g.attributes.aAO;
    this.pos.setUsage(THREE.DynamicDrawUsage); this.nor.setUsage(THREE.DynamicDrawUsage);
    this.blur = new Float32Array(n); this.tmp = new Float32Array(n);
    if (opt.sandMaterial) { this.sand = new THREE.Mesh(g, this.hook(opt.sandMaterial, { sand: true, dapple: !!opt.dapple })); this.sand.receiveShadow = true; this.sand.castShadow = true; this.sand.frustumCulled = false; }
    // 물
    const wg = new THREE.PlaneGeometry((W - 1) * cs, (H - 1) * cs, W - 1, H - 1); wg.rotateX(-Math.PI / 2);
    this.WU = { ...this.U, tScene: gfx.sceneTex, uRes: gfx.res, uCell: { value: cs }, uEnvI: { value: 1 }, uSkyMin: { value: 0.04 }, uSpec: { value: 1 }, uRefr: { value: 0.035 }, uRipple: { value: 0.16 }, uRs: { value: 1.9 }, uFs: { value: 2.4 }, uScatK: { value: 5 }, uFoamGain: { value: 1 }, uScatter: { value: new THREE.Color(0.1, 0.32, 0.34) }, uDeep: { value: new THREE.Color(0.03, 0.2, 0.3) }, uAmb: { value: new THREE.Color(0.5, 0.55, 0.6) } };
    this.water = new THREE.Mesh(wg, new THREE.ShaderMaterial({ vertexShader: WATER_VS, fragmentShader: WATER_FS, uniforms: this.WU, transparent: true, depthWrite: false }));
    this.water.frustumCulled = false; this.water.renderOrder = 5;
    this.aoTick = 0; this.sync(0, true);
  }
  // 젖음·물속 표현을 일반 재질에 끼워 넣는다
  hook(m, { sand = false, dapple = false } = {}) {
    const U = this.U;
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;' + (sand ? '\nattribute float aAO; varying float vAO;' : ''))
        .replace('#include <project_vertex>', `#include <project_vertex>\n#ifdef USE_INSTANCING\n vWp = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;\n#else\n vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#endif\n${sand ? 'vAO = aAO;' : ''}`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + HY_DECL + (sand ? '\nvarying float vAO;' : ''))
        .replace('#include <map_fragment>', `#include <map_fragment>
  vec2 hyUv = (vWp.xz - uHyRect.xy) * uHyRect.zw; vec4 hy1 = texture2D(uHy1, hyUv); vec4 hy2 = texture2D(uHy2, hyUv);
  float hyIn = step(0.0, hyUv.x) * step(hyUv.x, 1.0) * step(0.0, hyUv.y) * step(hyUv.y, 1.0);
  float hyUnder = clamp(hy1.r - vWp.y, 0.0, 1.0) * smoothstep(0.0005, 0.003, hy1.g);
  float hyWet = ${sand ? 'hy2.b' : 'max(smoothstep(0.0, 0.002, hyUnder), smoothstep(0.03, 0.0, vWp.y - hy1.r) * step(0.001, hy1.g) * 0.8)'};
  float hySheen = ${sand ? 'hy1.a' : 'hyWet'};
  ${sand ? `float hyComp = hy2.a;
  diffuseColor.rgb *= mix(uDryMul, uWetMul, smoothstep(0.05, 0.75, hyWet));
  diffuseColor.rgb *= mix(1.0, 0.88, hyComp) * mix(0.55, 1.0, vAO);` : 'diffuseColor.rgb *= mix(1.0, 0.62, hyWet);'}
  ${dapple ? 'float hyDap = hyDapple(vWp.xz, uTime); diffuseColor.rgb *= mix(uDappleMin, 1.18, hyDap);' : 'float hyDap = 1.0;'}
  diffuseColor.rgb *= exp(-hyUnder * uAbsorb);`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  roughnessFactor = mix(roughnessFactor, ${sand ? '0.5' : '0.22'}, hyWet * 0.8);
  roughnessFactor = mix(roughnessFactor, 0.07, hySheen * ${sand ? '0.92' : '0.5'} * (1.0 - step(0.0005, hyUnder)));
  roughnessFactor = mix(roughnessFactor, 0.95, smoothstep(0.0, 0.004, hyUnder));`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  { float cz = hyCaus(vWp.xz + uSunDir.xz * hyUnder * 0.8, uTime) * smoothstep(0.0, 0.02, hyUnder) * exp(-hyUnder * 3.0);
    totalEmissiveRadiance += diffuseColor.rgb * uSunCol * cz * uCaustic * hyDap; }
  ${sand ? `{ vec2 gc = floor(vWp.xz * 520.0); float gh = fract(sin(dot(gc, vec2(127.1, 311.7))) * 43758.5453);
    vec3 gn = normalize(normal + (vec3(fract(gh * 7.3), fract(gh * 13.7), fract(gh * 29.1)) - 0.5) * 1.3);
    float gl = step(0.994, gh) * uSparkle * pow(max(dot(gn, normalize(normalize(vViewPosition) + (viewMatrix * vec4(uSunDir, 0.0)).xyz)), 0.0), 40.0);
    totalEmissiveRadiance += uSunCol * gl * 1.4 * (1.0 - hyWet * 0.7) * (1.0 - step(0.0005, hyUnder)); }` : ''}
  { vec3 vw = normalize(cameraPosition - vWp); vec3 nw = inverseTransformDirection(normal, viewMatrix); vec3 rw = reflect(-vw, nw); rw.y = abs(rw.y);
    float fr = 0.05 + 0.95 * pow(1.0 - max(dot(nw, vw), 0.0), 4.0);
    totalEmissiveRadiance += texture2D(tEnv, hyEq(rw)).rgb * fr * hySheen * uSheenRefl * (1.0 - smoothstep(0.0, 0.003, hyUnder)); }`);
      if (sand) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  #ifdef USE_NORMALMAP_TANGENTSPACE
  { vec3 dn = texture2D(normalMap, vNormalMapUv * 3.7).xyz * 2.0 - 1.0; normal = normalize(normal + tbn * vec3(dn.xy * 0.55 * (1.0 - 0.6 * hyComp), 0.0)); }
  #endif`);
    };
    m.customProgramCacheKey = () => 'hy' + (sand ? 's' : '') + (dapple ? 'd' : '');
    return m;
  }
  setSun(dir, col) { this.U.uSunDir.value.copy(dir).normalize(); this.U.uSunCol.value.copy(col); }
  // 물리 → 화면. full=false 면 물만(모래 꼴은 바뀐 줄만) 갱신
  sync(dt, full) {
    const h = this.h, { W, H, n, B, S, D, Fo, Sh, vx, vz, Wt, C } = h, cs = h.cs, d1 = this.d1, d2 = this.d2, hf = THREE.DataUtils.toHalfFloat;
    this.U.uTime.value += dt;
    for (let i = 0, j = 0; i < n; i++, j += 4) {
      const t = B[i] + S[i], d = D[i];
      d1[j] = hf(t + d); d1[j + 1] = hf(d); d1[j + 2] = hf(Fo[i]); d1[j + 3] = hf(Sh[i]);
      d2[j] = hf(vx[i]); d2[j + 1] = hf(vz[i]); d2[j + 2] = hf(Wt[i]); d2[j + 3] = hf(C[i]);
    }
    // 물가의 마른 칸에는 옆 칸의 수면을 이어 붙인다(가파른 둑에서 물이 벽처럼 서 보이지 않게). 물은 지형에 가려 정확한 물가선에서 끊긴다.
    const zA = Math.max(1, h.zA - 1), zB = Math.min(H - 2, h.zB + 1), thin = hf(0.004);
    for (let z = zA; z <= zB; z++) for (let x = 1, i = z * W + 1; x < W - 1; x++, i++) {
      if (D[i] > 0.0008) continue; let s = -1e9, f = 0;
      if (D[i - 1] > 0.0015) { const v = B[i - 1] + S[i - 1] + D[i - 1]; if (v > s) { s = v; f = Fo[i - 1]; } }
      if (D[i + 1] > 0.0015) { const v = B[i + 1] + S[i + 1] + D[i + 1]; if (v > s) { s = v; f = Fo[i + 1]; } }
      if (D[i - W] > 0.0015) { const v = B[i - W] + S[i - W] + D[i - W]; if (v > s) { s = v; f = Fo[i - W]; } }
      if (D[i + W] > 0.0015) { const v = B[i + W] + S[i + W] + D[i + W]; if (v > s) { s = v; f = Fo[i + W]; } }
      if (s > -1e8 && B[i] + S[i] > s + 0.004) { const j = i * 4; d1[j] = hf(s); d1[j + 1] = thin; d1[j + 2] = hf(f); }
    }
    this.t1.needsUpdate = true; this.t2.needsUpdate = true;
    if (!this.sand) return;
    const z0 = full ? 0 : Math.max(0, h.sA - 2), z1 = full ? H - 1 : Math.min(H - 1, h.sB + 2); if (z1 < z0) return;
    const p = this.pos.array, nr = this.nor.array, k = 1 / (2 * cs);
    for (let z = z0; z <= z1; z++) for (let x = 0, i = z * W; x < W; x++, i++) {
      p[i * 3 + 1] = B[i];
      const l = B[x > 0 ? i - 1 : i], r = B[x < W - 1 ? i + 1 : i], u = B[z > 0 ? i - W : i], dn = B[z < H - 1 ? i + W : i];
      const nx = -(r - l) * k, nz = -(dn - u) * k, il = 1 / Math.sqrt(nx * nx + 1 + nz * nz);
      nr[i * 3] = nx * il; nr[i * 3 + 1] = il; nr[i * 3 + 2] = nz * il;
    }
    this.pos.needsUpdate = true; this.nor.needsUpdate = true;
    if (full || (this.aoTick++ % 6) === 0) this._ao(z0, z1);
  }
  _ao(z0, z1) { // 높이 차이로 만든 간이 그늘: 벽 아래·골 안쪽이 어두워진다
    const { W, H, B } = this.h, t = this.tmp, b = this.blur, ao = this.ao.array, r = 3;
    const a = Math.max(0, z0 - r), e = Math.min(H - 1, z1 + r);
    for (let z = a; z <= e; z++) { const o = z * W; let s = 0; for (let x = 0; x <= r && x < W; x++) s += B[o + x]; let c = Math.min(W, r + 1);
      for (let x = 0; x < W; x++) { t[o + x] = s / c; const add = x + r + 1, rem = x - r; if (add < W) { s += B[o + add]; c++; } if (rem >= 0) { s -= B[o + rem]; c--; } } }
    for (let x = 0; x < W; x++) { let s = 0, c = 0; for (let z = a; z <= Math.min(e, a + r); z++) { s += t[z * W + x]; c++; }
      for (let z = a; z <= e; z++) { b[z * W + x] = s / c; const add = z + r + 1, rem = z - r; if (add <= e) { s += t[add * W + x]; c++; } if (rem >= a) { s -= t[rem * W + x]; c--; } } }
    for (let z = z0; z <= z1; z++) for (let x = 0, i = z * W; x < W; x++, i++) { const v = 1 - (b[i] - B[i]) * 42; ao[i] = v < 0.25 ? 0.25 : v > 1 ? 1 : v; }
    this.ao.needsUpdate = true;
  }
  toGrid(wx, wz) { return [(wx - this.ox) / this.h.cs, (wz - this.oz) / this.h.cs]; }
  toWorld(gx, gz) { return [this.ox + gx * this.h.cs, this.oz + gz * this.h.cs]; }
  // 화면 광선과 모래면이 만나는 곳(칸 좌표). 못 찾으면 null
  pick(ray) {
    const h = this.h; let t = 0; const o = ray.origin, d = ray.direction; if (d.y >= -1e-4) return null;
    t = (0.1 - o.y) / d.y; let px = 0, pz = 0;
    for (let k = 0; k < 6; k++) { px = o.x + d.x * t; pz = o.z + d.z * t; const g = this.toGrid(px, pz); const y = h.sample(h.B, g[0], g[1]) + h.sample(h.S, g[0], g[1]); t += (y - (o.y + d.y * t)) / d.y; }
    px = o.x + d.x * t; pz = o.z + d.z * t; const g = this.toGrid(px, pz);
    if (g[0] < 0 || g[0] > h.W - 1 || g[1] < 0 || g[1] > h.H - 1) return null;
    return { gx: g[0], gz: g[1], x: px, y: o.y + d.y * t, z: pz };
  }
  dispose() { this.geo.dispose(); this.water.geometry.dispose(); this.water.material.dispose(); this.t1.dispose(); this.t2.dispose(); }
}
