// 말랑이: 누르면 들어가고 당기면 늘어나는 젤리 생물. 여러 놀이에서 같은 캐릭터로 쓴다.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

let GEO = null;
function bodyGeo() { // 살짝 눌린 공 + 귀 두 개 + 평평한 바닥
  if (GEO) return GEO; const g = new THREE.SphereGeometry(1, 72, 48), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = v.clone().normalize();
    let r = 1; for (const sx of [-1, 1]) { const d = n.distanceTo(new THREE.Vector3(sx * 0.52, 0.8, 0.12).normalize()); r += 0.26 * Math.exp(-(d * d) / 0.05); }
    v.copy(n).multiplyScalar(r); v.x *= 1.1; v.y *= 0.9; if (v.y < -0.62) v.y = -0.62 - (v.y + 0.62) * 0.25; p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals(); return GEO = g;
}
export function jellyMaterial(color, opt = {}) {
  const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.3, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.22, sheen: 0.5, sheenColor: new THREE.Color(1, 1, 1), sheenRoughness: 0.4, envMapIntensity: 1.1, ...opt });
  const U = m.userData.U = { uSquash: { value: 1 }, uShear: { value: new THREE.Vector2() }, uDent: { value: new THREE.Vector4(0, 0, 0, 0) }, uPullP: { value: new THREE.Vector3() }, uPullO: { value: new THREE.Vector3() }, uWob: { value: 0 }, uRim: { value: new THREE.Color(color).multiplyScalar(0.6) } };
  m.onBeforeCompile = sh => { Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uSquash; uniform vec2 uShear; uniform vec4 uDent; uniform vec3 uPullP; uniform vec3 uPullO; uniform float uWob;')
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
  { vec3 dd = position - uDent.xyz; float fall = exp(-dot(dd, dd) / 0.11); objectNormal = normalize(objectNormal + dd * (uDent.w * fall * 9.0)); }`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  { vec3 dd = position - uDent.xyz; float fall = exp(-dot(dd, dd) / 0.11); transformed -= normalize(uDent.xyz + vec3(0.0001)) * uDent.w * fall;
    transformed += normalize(position) * uDent.w * 0.16 * (1.0 - fall);
    vec3 dp = position - uPullP; transformed += uPullO * exp(-dot(dp, dp) / 0.32);
    float hgt = position.y + 0.62; float inv = 1.0 / sqrt(max(uSquash, 0.3));
    transformed.y = -0.62 + (transformed.y + 0.62) * uSquash; transformed.xz *= mix(1.0, inv, clamp(hgt * 0.9, 0.0, 1.0) * 0.6 + 0.4);
    transformed.xz += uShear * hgt * hgt * 0.45; transformed.x += sin(position.y * 5.0 + uWob) * 0.012; }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uRim;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  { float fr = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 2.2); totalEmissiveRadiance += uRim * (0.1 + fr * 0.85); }`);
  };
  m.customProgramCacheKey = () => 'jelly'; return m;
}
export class Blob {
  constructor({ color = 0x58d6b0, size = 1 } = {}) {
    this.group = new THREE.Group(); this.size = size; this.group.scale.setScalar(size);
    this.mat = jellyMaterial(color); this.U = this.mat.userData.U;
    this.body = new THREE.Mesh(bodyGeo(), this.mat); this.body.castShadow = true; this.body.receiveShadow = true; this.group.add(this.body);
    const dark = new THREE.MeshPhysicalMaterial({ color: 0x0b0d10, roughness: 0.08, clearcoat: 1 }), white = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.face = new THREE.Group(); this.group.add(this.face); this.eyes = [];
    for (const sx of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.15, 24, 16), dark); e.scale.set(0.82, 1.08, 0.5); e.position.set(sx * 0.36, 0.1, 0.9); const hl = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), white); hl.position.set(0.045, 0.06, 0.13); e.add(hl); const h2 = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), white); h2.position.set(-0.05, -0.05, 0.14); e.add(h2); this.face.add(e); this.eyes.push(e); }
    this.mouth = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.022, 8, 20, Math.PI), dark); this.mouth.rotation.z = Math.PI; this.mouth.position.set(0, -0.16, 0.99); this.face.add(this.mouth);
    const pink = new THREE.MeshBasicMaterial({ color: 0xff5f86, transparent: true, opacity: 0.5, depthWrite: false });
    for (const sx of [-1, 1]) { const b = new THREE.Mesh(new THREE.CircleGeometry(0.13, 20), pink); b.position.set(sx * 0.62, -0.12, 0.83); b.rotation.y = sx * 0.6; b.scale.y = 0.6; this.face.add(b); }
    this.sq = 1; this.sqV = 0; this.sqT = 1; this.shear = new THREE.Vector2(); this.shearV = new THREE.Vector2(); this.dent = 0; this.dentT = 0; this.pullT = new THREE.Vector3(); this.pull = new THREE.Vector3(); this.pullV = new THREE.Vector3();
    this.blink = 2 + Math.random() * 3; this.look = new THREE.Vector2(); this.lookT = new THREE.Vector2(); this.t = Math.random() * 10; this.mood = 0; this.prev = new THREE.Vector3(); this.first = true;
  }
  setColor(c) { this.mat.color.set(c); this.U.uRim.value.set(c).multiplyScalar(0.6); }
  press(local, depth) { this.U.uDent.value.set(local.x, local.y, local.z, this.U.uDent.value.w); this.dentT = depth; this.sqT = 1 - depth * 0.35; }
  release() { this.dentT = 0; this.sqT = 1; this.pullT.set(0, 0, 0); }
  stretch(local, offset) { this.U.uPullP.value.copy(local); this.pullT.copy(offset); }
  bump(v = 0.6) { this.sqV -= v * 6; } // 툭 치거나 착지할 때
  happy(v = 1) { this.mood = Math.min(1.5, this.mood + v); }
  update(dt) {
    this.t += dt; const k = 150, c = 9;
    this.sqV += ((this.sqT - this.sq) * k - this.sqV * c) * dt; this.sq += this.sqV * dt; this.sq = Math.max(0.45, Math.min(1.6, this.sq));
    const p = this.group.position; if (this.first) { this.prev.copy(p); this.first = false; }
    const vx = (p.x - this.prev.x) / Math.max(dt, 1e-3), vz = (p.z - this.prev.z) / Math.max(dt, 1e-3); this.prev.copy(p);
    this.shearV.x += ((-vx * 0.12 / this.size - this.shear.x) * 90 - this.shearV.x * 7) * dt; this.shearV.y += ((-vz * 0.12 / this.size - this.shear.y) * 90 - this.shearV.y * 7) * dt; this.shear.addScaledVector(this.shearV, dt);
    this.dent += (this.dentT - this.dent) * Math.min(1, dt * 22);
    this.pullV.x += ((this.pullT.x - this.pull.x) * 170 - this.pullV.x * 8) * dt; this.pullV.y += ((this.pullT.y - this.pull.y) * 170 - this.pullV.y * 8) * dt; this.pullV.z += ((this.pullT.z - this.pull.z) * 170 - this.pullV.z * 8) * dt; this.pull.addScaledVector(this.pullV, dt);
    const U = this.U; U.uSquash.value = this.sq * (1 + Math.sin(this.t * 2.1) * 0.012); U.uShear.value.copy(this.shear); U.uDent.value.w = this.dent; U.uPullO.value.copy(this.pull); U.uWob.value = this.t * 3;
    // 얼굴은 몸의 눌림·기울어짐을 따라간다
    const inv = 1 / Math.sqrt(this.sq); this.face.scale.set(inv, this.sq, inv); this.face.position.set(this.shear.x * 0.25 + this.pull.x * 0.3, -0.62 * (1 - this.sq) + this.pull.y * 0.3, this.shear.y * 0.25);
    this.blink -= dt; const bl = this.blink < 0.12 ? 0.12 : 1; if (this.blink < 0) this.blink = 2 + Math.random() * 4;
    this.mood = Math.max(0, this.mood - dt * 0.5); const smile = this.mood > 0.2 || this.dent > 0.15;
    this.look.lerp(this.lookT, Math.min(1, dt * 6));
    for (const e of this.eyes) { e.scale.y = 1.08 * (smile ? 0.55 : bl); e.position.x = Math.sign(e.position.x) * 0.36 + this.look.x * 0.05; e.position.y = 0.1 + this.look.y * 0.04; }
    this.mouth.scale.set(1 + this.mood * 0.5, 1 + this.mood * 0.9 + this.dent * 1.5, 1);
  }
}
// 부드러운 스튜디오 배경: 둥근 바닥, 키 라이트, 방 조명 반사
export function studio(gfx, { bg = 0xcfd6d2, floor = 0xdfe4e0, key = 0xfff1df } = {}) {
  const scene = new THREE.Scene(); scene.userData.clear = bg; scene.background = new THREE.Color(bg);
  if (!gfx.roomEnv) gfx.roomEnv = gfx.pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
  scene.environment = gfx.roomEnv; scene.environmentIntensity = 0.75;
  const fl = new THREE.Mesh(new THREE.CircleGeometry(14, 64), new THREE.MeshStandardMaterial({ color: floor, roughness: 0.85 })); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; scene.add(fl);
  scene.fog = new THREE.Fog(bg, 7, 15);
  const sun = new THREE.DirectionalLight(key, 2.6); sun.position.set(-3, 6, 4); sun.castShadow = true; sun.shadow.mapSize.set(gfx.q.shadow, gfx.q.shadow); const c = sun.shadow.camera; c.left = -4; c.right = 4; c.top = 4; c.bottom = -4; c.near = 1; c.far = 20; sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02; sun.shadow.radius = 6; scene.add(sun);
  const rim = new THREE.DirectionalLight(0xbfd8ff, 1.1); rim.position.set(4, 3, -4); scene.add(rim);
  return { scene, sun, floor: fl };
}
export function portraitCam(gfx, { fov = 30, pos = [0, 2.2, 7.5], look = [0, 0.7, 0] } = {}) {
  const cam = new THREE.PerspectiveCamera(fov, 9 / 16, 0.1, 60); const fit = asp => { cam.aspect = asp; cam.fov = fov + Math.max(0, Math.min(1, (0.5625 - asp) / 0.12)) * 4; cam.position.set(...pos); cam.lookAt(...look); cam.updateProjectionMatrix(); };
  fit(gfx.cw / gfx.ch); gfx.onResize = fit; return cam;
}
export function softLook(gfx, o = {}) { Object.assign(gfx.look, { exposure: 1.05, bloom: 0.28, bloomThr: 1.3, focusY: 0.5, focusW: 0.34, tilt: 0.45, vig: 0.45, sat: 1.08, contrast: 1.04, grain: 0.01 }, o); gfx.look.tint.setRGB(1, 1, 1); gfx.look.lift.setRGB(0, 0, 0); }
// 캔버스 손가락 이벤트를 걸고, 한 번에 뗄 수 있게 돌려준다
export function pointers(canvas, { down, move, up }) {
  const d = e => down && down(e), m = e => move && move(e), u = e => up && up(e);
  canvas.addEventListener('pointerdown', d); canvas.addEventListener('pointermove', m); canvas.addEventListener('pointerup', u); canvas.addEventListener('pointercancel', u);
  return () => { canvas.removeEventListener('pointerdown', d); canvas.removeEventListener('pointermove', m); canvas.removeEventListener('pointerup', u); canvas.removeEventListener('pointercancel', u); };
}
export function rayOf(gfx, camera, e, rc = new THREE.Raycaster()) { const r = gfx.canvas.getBoundingClientRect(); rc.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height * 2 - 1)), camera); return rc; }
