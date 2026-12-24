// 진화 수조(12번): 마음에 드는 물고기에 하트를 주면 다음 세대가 그 녀석들을 닮는다. 손님 주문과 닮게 길러 낸다.
import * as THREE from 'three';
import { jellyMaterial, studio, portraitCam, softLook, pointers, rayOf } from '../core/blob.js';
import { ui, save, buzz, el } from '../core/ui.js';
import { audio } from '../core/audio.js';
import { POP, GENS, randomGenome, nextGen, similarity } from './tank-sim.js';

const DARK = new THREE.MeshBasicMaterial({ color: 0x101214 }), WHITE = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25 });
function makeFish(g) { // 옆모습(오른쪽을 본다)
  const f = new THREE.Group(), col = new THREE.Color().setHSL(g[6], 0.5 + 0.45 * g[7], 0.58), fin = new THREE.Color().setHSL((g[6] + 0.06) % 1, 0.55 + 0.4 * g[7], 0.46), mat = jellyMaterial(col), fm = new THREE.MeshPhysicalMaterial({ color: fin, roughness: 0.35, clearcoat: 0.6, side: THREE.DoubleSide });
  const L = 0.55 + g[0] * 0.55, Hh = 0.32 + g[1] * 0.3, body = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), mat); body.scale.set(L, Hh, 0.26 + g[1] * 0.2); body.castShadow = true; f.add(body);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.2 + g[2] * 0.3, 0.3 + g[2] * 0.45, 3), fm); tail.rotation.z = -Math.PI / 2; tail.scale.z = 0.18; tail.position.x = -L - 0.1 - g[2] * 0.16; tail.castShadow = true; f.add(tail); f.userData.tail = tail;
  const dor = new THREE.Mesh(new THREE.ConeGeometry(0.16 + g[3] * 0.16, 0.12 + g[3] * 0.5, 3), fm); dor.scale.z = 0.16; dor.position.set(-0.05, Hh + 0.02 + g[3] * 0.18, 0); f.add(dor);
  for (const sz of [-1, 1]) { const s = new THREE.Mesh(new THREE.ConeGeometry(0.08 + g[4] * 0.12, 0.14 + g[4] * 0.34, 3), fm); s.scale.z = 0.2; s.rotation.set(sz * 0.9, 0, -2.3); s.position.set(0.12, -Hh * 0.45, sz * (0.2 + g[1] * 0.12)); f.add(s); }
  const er = 0.06 + g[5] * 0.09; for (const sz of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(er, 14, 10), WHITE); e.position.set(L * 0.62, Hh * 0.22, sz * (0.2 + g[1] * 0.12)); const p = new THREE.Mesh(new THREE.SphereGeometry(er * 0.55, 10, 8), DARK); p.position.set(er * 0.45, 0, sz * er * 0.5); e.add(p); f.add(e); }
  return f;
}
export async function create(ctx) {
  const { gfx } = ctx, { scene } = studio(gfx, { bg: 0x0f3d4c, floor: 0xc8b88e, key: 0xd9f4ff }), camera = portraitCam(gfx, { fov: 30, pos: [0, 3.4, 12.5], look: [0, 3.1, 0] });
  softLook(gfx, { exposure: 1.2, bloom: 0.45, bloomThr: 1.0, vig: 0.7, tilt: 0.3 }); gfx.look.tint.setRGB(0.92, 1.02, 1.08); scene.fog = new THREE.Fog(0x0f3d4c, 10, 22);
  let seed = (Date.now() % 100000) | 1; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const target = randomGenome(rnd); let pop = Array.from({ length: POP }, () => randomGenome(rnd)), gen = 1, liked = [], over = false, t = 0;
  const slot = i => new THREE.Vector3((i % 2 ? 1 : -1) * 0.82, 1.2 + ((i / 2) | 0) * 1.3, 0), fishes = [], hearts = [];
  const tg = makeFish(target); tg.scale.setScalar(0.5); tg.position.set(0, 5.35, 0); scene.add(tg);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.03, 8, 48), new THREE.MeshBasicMaterial({ color: 0xffd27a })); ring.position.copy(tg.position); ring.scale.set(1.0, 0.6, 1); scene.add(ring);
  const bub = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(Array.from({ length: 180 }, (_, i) => (i % 3 === 1 ? rnd() * 7 : (rnd() - 0.5) * (i % 3 === 0 ? 5 : 3) - (i % 3 === 2 ? 1.5 : 0)))), 3)), new THREE.PointsMaterial({ color: 0xbfeaff, size: 0.06, transparent: true, opacity: 0.6, depthWrite: false })); scene.add(bub);
  ui.clear(); const top = ui.top({ onBack: ctx.home }); const cGen = ui.chip(top, `<b>1</b><small>/ ${GENS}세대</small>`); top.appendChild(el('div', 'grow')); const cSim = ui.chip(top, '<small>가장 닮은 정도</small><b>0%</b>');
  const lab = el('div', '', '손님 주문'); lab.style.cssText = 'position:absolute;left:0;right:0;top:calc(64px + env(safe-area-inset-top));text-align:center;font-size:13px;font-weight:700;color:#ffd27a;text-shadow:0 1px 6px rgba(0,0,0,.6)'; ui.add(lab);
  for (let i = 0; i < POP; i++) { const h = el('div', '', '♥'); h.style.cssText = 'position:absolute;transform:translate(-50%,-50%);font-size:26px;color:#ff6f91;text-shadow:0 2px 8px rgba(0,0,0,.5);opacity:0;transition:opacity .2s,transform .2s'; ui.add(h); hearts.push(h); }
  const v3 = new THREE.Vector3(), place = () => { const r = gfx.canvas.getBoundingClientRect(); for (let i = 0; i < POP; i++) { const p = slot(i); v3.set(p.x + 0.5, p.y + 0.36, 0).project(camera); hearts[i].style.left = ((v3.x * 0.5 + 0.5) * r.width) + 'px'; hearts[i].style.top = ((-v3.y * 0.5 + 0.5) * r.height) + 'px'; } };
  const spawn = () => { for (const f of fishes) scene.remove(f); fishes.length = 0; pop.forEach((g, i) => { const f = makeFish(g); f.scale.setScalar(0.6); f.position.copy(slot(i)); f.position.x -= 3 * (i % 2 ? -1 : 1); f.userData.i = i; f.userData.ph = rnd() * 6; scene.add(f); fishes.push(f); }); liked = []; hearts.forEach(h => h.style.opacity = 0); place();
    cGen.querySelector('b').textContent = gen; cSim.querySelector('b').textContent = Math.round(Math.max(...pop.map(g => similarity(g, target))) * 100) + '%';
    const last = gen >= GENS; ui.hint(last ? '주문과 가장 닮은 한 마리를 누르세요' : gen === 1 ? '주문과 닮은 녀석에게 하트를 주세요<small>두 마리까지. 다음 세대가 그 녀석들을 닮습니다</small>' : ''); ui.opts(last ? null : [{ label: '다음 세대', primary: true, on: next }]); };
  const next = () => { if (over || gen >= GENS) return; pop = nextGen(pop, liked, rnd); gen++; audio.blip(440 + gen * 40, 0.12, 0.12, 'triangle'); buzz(10); spawn(); };
  const submit = i => { over = true; const s = similarity(pop[i], target), stars = s >= 0.88 ? 3 : s >= 0.8 ? 2 : 1; save.set('tank.best', Math.max(save.get('tank.best', 0), Math.round(s * 100))); audio.chime(); buzz(30); ui.hint(''); ui.opts(null); hearts[i].style.opacity = 1;
    ui.card({ title: '손님에게 보여 줬어요', big: '★'.repeat(stars) + '<span style="opacity:.3">' + '★'.repeat(3 - stars) + '</span>', text: `주문과 ${Math.round(s * 100)}% 닮았습니다. 내 최고 ${save.get('tank.best', 0)}%.`, buttons: [{ label: '홈', on: ctx.home }, { label: '새 주문', primary: true, on: () => ctx.start('tank') }] }); };
  const tapFish = i => { if (over) return; audio.unlock(); if (gen >= GENS) return submit(i); const k = liked.indexOf(i); if (k >= 0) liked.splice(k, 1); else { if (liked.length >= 2) hearts[liked.shift()].style.opacity = 0; liked.push(i); } hearts[i].style.opacity = liked.includes(i) ? 1 : 0; audio.blip(liked.includes(i) ? 760 : 380, 0.08, 0.12, 'sine'); buzz(8); };
  const rc = new THREE.Raycaster(), off = pointers(gfx.canvas, { down: e => { rayOf(gfx, camera, e, rc); let best = -1, bd = 0.7; for (let i = 0; i < fishes.length; i++) { const d = rc.ray.distanceToPoint(fishes[i].position); if (d < bd) { bd = d; best = i; } } if (best >= 0) tapFish(best); } });
  spawn();
  return { scene, camera, tapFish, next, get gen() { return gen; }, get over() { return over; }, target, get pop() { return pop; },
    update(dt) { t += dt; fishes.forEach((f, i) => { const p = slot(i), u = f.userData; f.position.x += (p.x + Math.sin(t * 0.7 + u.ph) * 0.18 - f.position.x) * Math.min(1, dt * 3); f.position.y = p.y + Math.sin(t * 1.3 + u.ph) * 0.08; f.rotation.y = Math.sin(t * 2.4 + u.ph) * 0.16 + (liked.includes(i) ? Math.sin(t * 9) * 0.1 : 0); u.tail.rotation.y = Math.sin(t * 6 + u.ph) * 0.5; });
      tg.rotation.y = Math.sin(t * 1.1) * 0.25; tg.userData.tail.rotation.y = Math.sin(t * 6) * 0.5; const b = bub.geometry.attributes.position; for (let i = 0; i < b.count; i++) { let y = b.getY(i) + dt * (0.25 + (i % 5) * 0.06); if (y > 7) y = 0; b.setY(i, y); } b.needsUpdate = true; },
    dispose() { off(); gfx.onResize = null; audio.stopAll(); } };
}
