// 해변 장난감: 통통한 삽, 물에 뜨는 배·오리·공, 꽂는 깃발, 불가사리. 전부 코드로 빚은 플라스틱 장난감.
import * as THREE from 'three';
const plastic = (c, o = {}) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.2, ...o });
const mesh = (g, m, p, r, s) => { const o = new THREE.Mesh(g, m); if (p) o.position.set(...p); if (r) o.rotation.set(...r); if (s) o.scale.set(...s); o.castShadow = true; return o; };
const DARK = new THREE.MeshBasicMaterial({ color: 0x1a1a1a });
function face(parent, y, z, s = 1) { for (const sx of [-1, 1]) parent.add(mesh(new THREE.SphereGeometry(0.0028 * s, 8, 6), DARK, [sx * 0.006 * s, y, z])); const sm = mesh(new THREE.TorusGeometry(0.004 * s, 0.001 * s, 6, 12, Math.PI), DARK, [0, y - 0.004 * s, z], [0, 0, Math.PI]); sm.castShadow = false; parent.add(sm); }

export function makeShovel(sandMap) { // 노란 숟갈 + 동그란 얼굴 + 산호색 자루 + 고리 손잡이
  const g = new THREE.Group(), yellow = plastic(0xffc93c), coral = plastic(0xff7a6b), mint = plastic(0x55d6be);
  const scoop = mesh(new THREE.SphereGeometry(0.04, 28, 14, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5), yellow, [0, 0.02, -0.006], null, [0.92, 0.5, 1.12]); scoop.material.side = THREE.DoubleSide; g.add(scoop);
  g.add(mesh(new THREE.TorusGeometry(0.037, 0.004, 8, 28), yellow, [0, 0.02, -0.006], [Math.PI / 2, 0, 0], [1, 1.22, 1]));
  const head = mesh(new THREE.SphereGeometry(0.017, 20, 14), mint, [0, 0.034, 0.045]); g.add(head); face(head, 0.006, 0.0155, 1.15);
  g.add(mesh(new THREE.CapsuleGeometry(0.0085, 0.06, 6, 12), coral, [0, 0.06, 0.082], [Math.PI / 2 - 0.62, 0, 0]));
  g.add(mesh(new THREE.TorusGeometry(0.015, 0.0065, 10, 22), mint, [0, 0.088, 0.122], [0.62, 0, 0]));
  const clump = mesh(new THREE.SphereGeometry(0.03, 16, 10), new THREE.MeshStandardMaterial({ map: sandMap, color: 0xd8c4a2, roughness: 1 }), [0, 0.022, -0.006], null, [0.95, 0.6, 1.15]); g.add(clump); g.userData.clump = clump;
  return g;
}
function boat() { const g = new THREE.Group(), red = plastic(0xe9503f), cream = plastic(0xfff1d6), blue = plastic(0x3f8fe0);
  g.add(mesh(new THREE.SphereGeometry(0.03, 24, 12, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5), red, [0, 0.012, 0], null, [0.75, 0.62, 1.55]));
  g.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.004, 24), cream, [0, 0.013, 0], null, [0.75, 1, 1.55]));
  g.add(mesh(new THREE.BoxGeometry(0.024, 0.016, 0.028), blue, [0, 0.023, 0.006])); g.add(mesh(new THREE.CylinderGeometry(0.005, 0.006, 0.016, 12), plastic(0xffc93c), [0, 0.038, 0.01]));
  g.add(mesh(new THREE.CylinderGeometry(0.0012, 0.0012, 0.03, 6), cream, [0, 0.03, -0.024])); const fl = mesh(new THREE.PlaneGeometry(0.014, 0.01), plastic(0xffffff, { side: THREE.DoubleSide }), [0.007, 0.04, -0.024]); g.add(fl); return g; }
function duck() { const g = new THREE.Group(), y = plastic(0xffd23f), o = plastic(0xff8a2a);
  g.add(mesh(new THREE.SphereGeometry(0.026, 22, 16), y, [0, 0.014, 0], null, [1, 0.82, 1.25])); const head = mesh(new THREE.SphereGeometry(0.017, 20, 14), y, [0, 0.04, -0.018]); g.add(head);
  g.add(mesh(new THREE.ConeGeometry(0.007, 0.014, 10), o, [0, 0.038, -0.037], [-Math.PI / 2, 0, 0], [1.3, 1, 0.6])); g.add(mesh(new THREE.ConeGeometry(0.01, 0.018, 10), y, [0, 0.026, 0.03], [0.9, 0, 0]));
  for (const sx of [-1, 1]) head.add(mesh(new THREE.SphereGeometry(0.003, 8, 6), DARK, [sx * 0.009, 0.004, -0.013])); return g; }
function ball() { const geo = new THREE.SphereGeometry(0.03, 30, 20), col = new Float32Array(geo.attributes.position.count * 3), P = [[1, 0.32, 0.3], [1, 1, 1], [0.2, 0.6, 0.95], [1, 0.82, 0.2], [1, 1, 1], [0.25, 0.8, 0.55]], p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = Math.floor(((Math.atan2(p.getZ(i), p.getX(i)) + Math.PI) / (Math.PI * 2)) * 6) % 6, c = Math.abs(p.getY(i)) > 0.0285 ? [1, 1, 1] : P[k]; col.set(c, i * 3); }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); const g = new THREE.Group(); g.add(mesh(geo, plastic(0xffffff, { vertexColors: true }), [0, 0.03, 0])); return g; }
function flag() { const g = new THREE.Group(); g.add(mesh(new THREE.CylinderGeometry(0.0022, 0.0022, 0.12, 6), plastic(0xf3e6c8), [0, 0.05, 0]));
  const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(0.05, 0.016); s.lineTo(0, 0.032); const f = mesh(new THREE.ShapeGeometry(s), plastic(0x37b6ff, { side: THREE.DoubleSide }), [0, 0.076, 0]); g.add(f); return g; }
function star() { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, r = i % 2 ? 0.014 : 0.034; i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.004, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 3 }); geo.rotateX(-Math.PI / 2); const g = new THREE.Group(); g.add(mesh(geo, plastic(0xff8c5a, { roughness: 0.6, clearcoat: 0.2 }), [0, 0.004, 0])); return g; }
export const TOYS = {
  boat: { label: '배', floats: true, draft: 0.008, r: 3.2, make: boat },
  duck: { label: '오리', floats: true, draft: 0.008, r: 2.4, make: duck },
  ball: { label: '공', floats: true, draft: 0.006, r: 2.4, make: ball },
  flag: { label: '깃발', floats: false, r: 1.5, make: flag },
  star: { label: '불가사리', floats: false, r: 2.6, make: star },
};
// 장난감 하나의 한 프레임: 물이 깊으면 떠서 물살을 따라가고, 얕으면 모래 위에 얹힌다
export function floatToy(t, h, dt, W, H, CS) {
  const def = TOYS[t.type], d = h.sample(h.D, t.x, t.z), b = h.sample(h.B, t.x, t.z);
  if (def.floats && d > def.draft) { const k = Math.min(1, dt * 3.5); t.vx += (h.sample(h.vx, t.x, t.z) - t.vx) * k; t.vz += (h.sample(h.vz, t.x, t.z) - t.vz) * k; t.afloat = Math.min(1, t.afloat + dt * 4); t.y += ((b + d - def.draft * 0.6) - t.y) * Math.min(1, dt * 14); }
  else { t.vx *= Math.max(0, 1 - dt * 8); t.vz *= Math.max(0, 1 - dt * 8); t.afloat = Math.max(0, t.afloat - dt * 4); t.y += ((b + (def.floats ? 0 : -0.002)) - t.y) * Math.min(1, dt * 16); }
  t.x += t.vx * dt / CS; t.z += t.vz * dt / CS; if (t.x < 4) { t.x = 4; t.vx = Math.abs(t.vx) * 0.3; } if (t.x > W - 5) { t.x = W - 5; t.vx = -Math.abs(t.vx) * 0.3; } if (t.z < 8) { t.z = 8; t.vz = Math.abs(t.vz) * 0.3 + 0.02; } if (t.z > H - 5) t.z = H - 5;
  const sp = Math.hypot(t.vx, t.vz); if (sp > 0.03 && t.type !== 'ball') { let da = Math.atan2(-t.vx, -t.vz) - t.yaw; while (da > Math.PI) da -= 6.283; while (da < -Math.PI) da += 6.283; t.yaw += da * Math.min(1, dt * 2.2); }
  t.phase += dt;
}
