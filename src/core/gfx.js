// 그리기 엔진: 장면 → (물 굴절 합성) → 빛 번짐 + 틸트시프트 흐림 + 색 보정.
import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const TRI = new THREE.BufferGeometry();
TRI.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
TRI.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const mat = (fs, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false, ...extra });

const FS_COPYDEPTH = `uniform sampler2D tColor; uniform sampler2D tDepth; varying vec2 vUv;
void main(){ gl_FragColor = texture2D(tColor, vUv); gl_FragDepth = texture2D(tDepth, vUv).r; }`;
const FS_DOWN = `uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uThr; varying vec2 vUv;
void main(){ vec2 h = uTexel; vec3 s = texture2D(tSrc, vUv).rgb * 4.0;
  s += texture2D(tSrc, vUv - h).rgb + texture2D(tSrc, vUv + h).rgb + texture2D(tSrc, vUv + vec2(h.x, -h.y)).rgb + texture2D(tSrc, vUv - vec2(h.x, -h.y)).rgb; s *= 0.125;
  if (uThr > 0.0) { float l = max(s.r, max(s.g, s.b)); s *= smoothstep(uThr, uThr * 2.2, l); s = min(s, vec3(12.0)); }
  gl_FragColor = vec4(s, 1.0); }`;
const FS_UP = `uniform sampler2D tLow; uniform sampler2D tHigh; uniform vec2 uTexel; varying vec2 vUv;
void main(){ vec2 h = uTexel; vec3 s = texture2D(tLow, vUv + vec2(-h.x * 2.0, 0.0)).rgb + texture2D(tLow, vUv + vec2(h.x * 2.0, 0.0)).rgb + texture2D(tLow, vUv + vec2(0.0, h.y * 2.0)).rgb + texture2D(tLow, vUv + vec2(0.0, -h.y * 2.0)).rgb;
  s += (texture2D(tLow, vUv + vec2(-h.x, h.y)).rgb + texture2D(tLow, vUv + h).rgb + texture2D(tLow, vUv + vec2(h.x, -h.y)).rgb + texture2D(tLow, vUv - h).rgb) * 2.0;
  gl_FragColor = vec4(s / 12.0 + texture2D(tHigh, vUv).rgb, 1.0); }`;
const FS_FINAL = `uniform sampler2D tMain; uniform sampler2D tHalf; uniform sampler2D tQuart; uniform sampler2D tBloom;
uniform float uExposure, uBloom, uFocusY, uFocusW, uTilt, uVig, uSat, uContrast, uTime, uGrain, uFade; uniform vec3 uTint, uLift; varying vec2 vUv;
vec3 aces(vec3 x){ x *= 0.6; return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  float d = abs(vUv.y - uFocusY); float k = smoothstep(uFocusW, uFocusW + 0.32, d) * uTilt;
  vec3 c = texture2D(tMain, vUv).rgb;
  c = mix(c, texture2D(tHalf, vUv).rgb, smoothstep(0.0, 0.45, k));
  c = mix(c, texture2D(tQuart, vUv).rgb, smoothstep(0.45, 1.0, k));
  c += texture2D(tBloom, vUv).rgb * uBloom;
  c *= uExposure * uTint;
  c = aces(c);
  c = pow(c, vec3(1.0 / 2.2));
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, uSat); c = (c - 0.5) * uContrast + 0.5; c += uLift * (1.0 - l);
  vec2 q = vUv - 0.5; c *= 1.0 - uVig * dot(q, q) * 1.6;
  c += (hash(vUv * 917.0 + uTime) - 0.5) * uGrain;
  gl_FragColor = vec4(clamp(c, 0.0, 1.0) * uFade, 1.0); }`;

export const isMobile = () => matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad/i.test(navigator.userAgent);

export class Gfx {
  constructor(canvas) {
    this.canvas = canvas;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance' });
    r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.autoClear = true;
    const qs = new URLSearchParams(location.search);
    const mob = isMobile();
    this.q = { dpr: Math.min(devicePixelRatio || 1, mob ? 2 : 2), scale: 1, msaa: mob ? 0 : 4, shadow: mob ? 1536 : 2048, post: true };
    if (qs.get('q') === 'low') { this.q.scale = 0.7; this.q.msaa = 0; this.q.shadow = 1024; }
    this.halfFloat = r.capabilities.isWebGL2 && !!r.extensions.get('EXT_color_buffer_half_float') || !!r.extensions.get('EXT_color_buffer_float');
    this.quad = new THREE.Mesh(TRI, null); this.quad.frustumCulled = false;
    this.qScene = new THREE.Scene(); this.qScene.add(this.quad); this.qCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.waterScene = new THREE.Scene();
    this.look = { exposure: 1, bloom: 0.5, bloomThr: 1.1, focusY: 0.5, focusW: 0.2, tilt: 0.8, vig: 0.45, sat: 1.08, contrast: 1.04, grain: 0.012, tint: new THREE.Color(1, 1, 1), lift: new THREE.Color(0, 0, 0), fade: 1 };
    this.mCopy = mat(FS_COPYDEPTH, { tColor: { value: null }, tDepth: { value: null } }, { depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth });
    this.mDown = mat(FS_DOWN, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uThr: { value: 0 } });
    this.mUp = mat(FS_UP, { tLow: { value: null }, tHigh: { value: null }, uTexel: { value: new THREE.Vector2() } });
    this.mFinal = mat(FS_FINAL, { tMain: { value: null }, tHalf: { value: null }, tQuart: { value: null }, tBloom: { value: null }, uExposure: { value: 1 }, uBloom: { value: 0.5 }, uFocusY: { value: 0.5 }, uFocusW: { value: 0.2 }, uTilt: { value: 1 }, uVig: { value: 0.4 }, uSat: { value: 1 }, uContrast: { value: 1 }, uTime: { value: 0 }, uGrain: { value: 0.01 }, uFade: { value: 1 }, uTint: { value: new THREE.Color(1, 1, 1) }, uLift: { value: new THREE.Color(0, 0, 0) } });
    this.sceneTex = { value: null }; this.res = { value: new THREE.Vector2(1, 1) };
    this.tex = new THREE.TextureLoader(); this.rgbe = new RGBELoader(); this.gltf = new GLTFLoader();
    this.cache = new Map(); this.pmrem = new THREE.PMREMGenerator(r);
    this.frameMs = 16; this.acc = 0; this.accN = 0; this.time = 0;
    this.resize();
    addEventListener('resize', () => this.resize());
  }
  _rt(w, h, o = {}) { return new THREE.WebGLRenderTarget(Math.max(2, w), Math.max(2, h), { type: this.halfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, ...o }); }
  resize() {
    const cw = this.canvas.clientWidth || innerWidth, ch = this.canvas.clientHeight || innerHeight;
    const pr = this.q.dpr * this.q.scale, w = Math.max(2, Math.round(cw * pr)), h = Math.max(2, Math.round(ch * pr));
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h; this.cw = cw; this.ch = ch;
    this.renderer.setPixelRatio(1); this.renderer.setSize(w, h, false);
    for (const k of ['rtA', 'rtB', 'rH', 'rQ', 'b1', 'b2', 'b3', 'u2', 'u1']) this[k]?.dispose();
    const dt = new THREE.DepthTexture(w, h); dt.type = THREE.UnsignedIntType; dt.minFilter = dt.magFilter = THREE.NearestFilter;
    this.rtA = this._rt(w, h, { depthBuffer: true, depthTexture: dt, samples: this.q.msaa });
    this.rtB = this._rt(w, h, { depthBuffer: true });
    this.rH = this._rt(w >> 1, h >> 1); this.rQ = this._rt(w >> 2, h >> 2);
    this.b1 = this._rt(w >> 2, h >> 2); this.b2 = this._rt(w >> 3, h >> 3); this.b3 = this._rt(w >> 4, h >> 4); this.u2 = this._rt(w >> 3, h >> 3); this.u1 = this._rt(w >> 2, h >> 2);
    this.res.value.set(w, h);
    this.onResize?.(cw / ch);
  }
  _pass(m, rt) { this.quad.material = m; this.renderer.setRenderTarget(rt); this.renderer.render(this.qScene, this.qCam); }
  render(scene, camera, dt) {
    const r = this.renderer, L = this.look; this.time += dt;
    const hasWater = this.waterScene.children.length > 0;
    r.setRenderTarget(this.rtA); r.setClearColor(scene.userData.clear ?? 0x000000, 1); r.clear(); r.render(scene, camera);
    let main = this.rtA;
    if (hasWater) {
      this.mCopy.uniforms.tColor.value = this.rtA.texture; this.mCopy.uniforms.tDepth.value = this.rtA.depthTexture;
      r.setRenderTarget(this.rtB); r.clear(); this._pass(this.mCopy, this.rtB);
      this.sceneTex.value = this.rtA.texture;
      const ac = r.autoClear; r.autoClear = false; r.setRenderTarget(this.rtB); r.render(this.waterScene, camera); r.autoClear = ac;
      main = this.rtB;
    }
    const d = this.mDown.uniforms;
    d.uThr.value = 0; d.tSrc.value = main.texture; d.uTexel.value.set(1 / this.w, 1 / this.h); this._pass(this.mDown, this.rH);
    d.tSrc.value = this.rH.texture; d.uTexel.value.set(2 / this.w, 2 / this.h); this._pass(this.mDown, this.rQ);
    d.uThr.value = L.bloomThr; d.tSrc.value = this.rH.texture; this._pass(this.mDown, this.b1);
    d.uThr.value = 0; d.tSrc.value = this.b1.texture; d.uTexel.value.set(4 / this.w, 4 / this.h); this._pass(this.mDown, this.b2);
    d.tSrc.value = this.b2.texture; d.uTexel.value.set(8 / this.w, 8 / this.h); this._pass(this.mDown, this.b3);
    const u = this.mUp.uniforms;
    u.tLow.value = this.b3.texture; u.tHigh.value = this.b2.texture; u.uTexel.value.set(8 / this.w, 8 / this.h); this._pass(this.mUp, this.u2);
    u.tLow.value = this.u2.texture; u.tHigh.value = this.b1.texture; u.uTexel.value.set(4 / this.w, 4 / this.h); this._pass(this.mUp, this.u1);
    const f = this.mFinal.uniforms;
    f.tMain.value = main.texture; f.tHalf.value = this.rH.texture; f.tQuart.value = this.rQ.texture; f.tBloom.value = this.u1.texture;
    f.uExposure.value = L.exposure; f.uBloom.value = L.bloom; f.uFocusY.value = L.focusY; f.uFocusW.value = L.focusW; f.uTilt.value = L.tilt; f.uVig.value = L.vig; f.uSat.value = L.sat; f.uContrast.value = L.contrast; f.uGrain.value = L.grain; f.uTime.value = this.time % 10; f.uFade.value = L.fade; f.uTint.value.copy(L.tint); f.uLift.value.copy(L.lift);
    this._pass(this.mFinal, null);
    // 느리면 해상도를 낮추고, 여유 있으면 되돌린다
    this.acc += dt * 1000; if (++this.accN >= 45) { this.frameMs = this.acc / this.accN; this.acc = 0; this.accN = 0;
      if (!this.lockScale) { if (this.frameMs > 24 && this.q.scale > 0.55) { this.q.scale = Math.max(0.55, this.q.scale - 0.1); this.resize(); } else if (this.frameMs < 13 && this.q.scale < 1) { this.q.scale = Math.min(1, this.q.scale + 0.05); this.resize(); } } }
  }
  // ───── 자료 불러오기 ─────
  texture(url, { srgb = false, repeat = 1, aniso = 8 } = {}) {
    const key = url + srgb; if (this.cache.has(key)) return this.cache.get(key);
    const t = this.tex.load(url); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); t.anisotropy = aniso;
    this.cache.set(key, t); return t;
  }
  textureAsync(url, o) { return new Promise((res, rej) => { const key = url + !!(o && o.srgb); if (this.cache.has(key)) return res(this.cache.get(key)); this.tex.load(url, t => { t.colorSpace = o && o.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; this.cache.set(key, t); res(t); }, undefined, rej); }); }
  // HDR 환경: 조명용(PMREM) + 물 반사용(등장방형). 가장 밝은 곳(해)이 원하는 방위각(azDeg, atan2(z,x))에 오도록 가로로 민다.
  async env(url, azDeg = 0) {
    const key = url + '@' + azDeg; if (this.cache.has(key)) return this.cache.get(key);
    const eq = await this.rgbe.loadAsync(url); eq.mapping = THREE.EquirectangularReflectionMapping; eq.minFilter = eq.magFilter = THREE.LinearFilter; eq.wrapS = THREE.RepeatWrapping;
    const { data, width, height } = eq.image; const hf = THREE.DataUtils.fromHalfFloat;
    const col = new Float32Array(width); let py = 0, rowBest = -1;
    for (let y = 0; y < height; y += 2) { let rs = 0; for (let x = 0; x < width; x += 2) { const i = (y * width + x) * 4, l = hf(data[i]) + hf(data[i + 1]) + hf(data[i + 2]); col[x] += l * l; if (l > rs) rs = l; } if (rs > rowBest) { rowBest = rs; py = y; } }
    let px = 0; for (let x = 0; x < width; x += 2) if (col[x] > col[px]) px = x;
    const want = Math.round(((azDeg / 360) + 0.5) * width), shift = ((want - px) % width + width) % width;
    if (shift) { const row = new Uint16Array(width * 4); for (let y = 0; y < height; y++) { const o = y * width * 4; row.set(data.subarray(o, o + width * 4)); for (let x = 0; x < width; x++) { const d = o + ((x + shift) % width) * 4, sidx = x * 4; data[d] = row[sidx]; data[d + 1] = row[sidx + 1]; data[d + 2] = row[sidx + 2]; data[d + 3] = row[sidx + 3]; } } eq.needsUpdate = true; }
    const pm = this.pmrem.fromEquirectangular(eq).texture;
    const th = ((1 - (py + 0.5) / height) - 0.5) * Math.PI, phi = azDeg * Math.PI / 180;
    const sun = new THREE.Vector3(Math.cos(th) * Math.cos(phi), Math.sin(th), Math.cos(th) * Math.sin(phi));
    const out = { eq, pm, sun, elev: th }; this.cache.set(key, out); return out;
  }
  async glb(url) { if (this.cache.has(url)) return this.cache.get(url); const g = await this.gltf.loadAsync(url); this.cache.set(url, g); return g; }
}
export { THREE };
