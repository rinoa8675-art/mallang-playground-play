// 술래잡기(10번): 덮개 여섯 중 하나에 숨는다. 술래는 내 버릇을 배워 두 곳을 들춰 본다.
import * as THREE from 'three';
import { Blob, studio, portraitCam, softLook, pointers, rayOf } from '../core/blob.js';
import { ui, save, buzz, el } from '../core/ui.js';
import { audio } from '../core/audio.js';
import { SPOTS, newModel, predict, choose, learn } from './hide-sim.js';

const ROUNDS = 10, COLORS = [0xf2b5a0, 0xf6d98b, 0xa9d8b8, 0x9fc9ee, 0xc9b3ec, 0xf3a9c4];
export async function create(ctx) {
  const { gfx } = ctx, { scene } = studio(gfx, { bg: 0x3a3340, floor: 0x6b5a4c, key: 0xffe2c0 }), camera = portraitCam(gfx, { fov: 30, pos: [0, 8.0, 9.0], look: [0, 0.2, 0.25] });
  softLook(gfx, { exposure: 1.15, vig: 0.6, focusY: 0.5, tilt: 0.5 }); scene.fog = null;
  const pos = []; for (let i = 0; i < SPOTS; i++) pos.push(new THREE.Vector3((i % 3 - 1) * 1.2, 0, i < 3 ? -1.0 : 0.6));
  const domeGeo = new THREE.SphereGeometry(0.5, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), knobGeo = new THREE.SphereGeometry(0.085, 16, 12);
  const domes = pos.map((p, i) => { const g = new THREE.Group(), m = new THREE.MeshPhysicalMaterial({ color: COLORS[i], roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.3, side: THREE.DoubleSide }); const d = new THREE.Mesh(domeGeo, m); d.castShadow = true; d.receiveShadow = true; const k = new THREE.Mesh(knobGeo, m); k.position.y = 0.53; k.castShadow = true; g.add(d, k); g.position.copy(p); g.userData.i = i; scene.add(g); return g; });
  const me = new Blob({ color: 0x4fd1a8, size: 0.34 }), it = new Blob({ color: 0x9a7be0, size: 0.46 }); const HOME = new THREE.Vector3(0, 0.21, 1.9), ITHOME = new THREE.Vector3(-1.2, 0.29, -2.3);
  me.group.position.copy(HOME); it.group.position.copy(ITHOME); scene.add(me.group, it.group);
  const model = Object.assign(newModel(), save.get('hide.model', {})); if (!model.trans || model.trans.length !== SPOTS) Object.assign(model, newModel());
  ui.clear(); const top = ui.top({ onBack: ctx.home }); const cRound = ui.chip(top, `<b>1</b><small>/ ${ROUNDS}판</small>`); top.appendChild(el('div', 'grow')); const cHit = ui.chip(top, `<small>술래 눈치</small><b>${Math.round(model.hit * 100)}%</b>`);
  const labels = pos.map(() => { const d = el('div', '', ''); d.style.cssText = 'position:absolute;transform:translate(-50%,-50%);font-weight:800;font-size:15px;text-shadow:0 1px 8px rgba(0,0,0,.7);opacity:0;transition:opacity .3s;font-variant-numeric:tabular-nums'; ui.add(d); return d; });
  const v3 = new THREE.Vector3(), place = () => { const r = gfx.canvas.getBoundingClientRect(); pos.forEach((p, i) => { v3.set(p.x, 0.95, p.z).project(camera); labels[i].style.left = ((v3.x * 0.5 + 0.5) * r.width) + 'px'; labels[i].style.top = ((-v3.y * 0.5 + 0.5) * r.height) + 'px'; }); }; place();
  // 간단한 움직임 예약
  const tweens = []; const tw = (dur, fn, done) => tweens.push({ t: 0, dur, fn, done }); const ease = x => x * x * (3 - 2 * x);
  const lift = (i, up, dur = 0.3) => { const d = domes[i], y0 = d.position.y, y1 = up ? 1.0 : 0, r0 = d.rotation.z, r1 = up ? 0.5 : 0; tw(dur, k => { d.position.y = y0 + (y1 - y0) * ease(k); d.rotation.z = r0 + (r1 - r0) * ease(k); }); };
  const hop = (b, to, dur, h = 0.9, done) => { const from = b.group.position.clone(); tw(dur, k => { b.group.position.lerpVectors(from, to, ease(k)); b.group.position.y += Math.sin(k * Math.PI) * h; }, () => { b.bump(0.5); done && done(); }); };
  let state = 'choose', round = 0, safe = 0, prev = -1, wasFound = false, timer = 5, spot = -1, over = false;
  const begin = () => { state = 'choose'; timer = 5; cRound.querySelector('b').textContent = round + 1; labels.forEach(l => l.style.opacity = 0); me.group.visible = true; ui.hint(round === 0 ? '숨을 곳을 고르세요<small>술래는 두 곳만 들춰 봅니다. 내 버릇을 점점 배웁니다</small>' : '어디에 숨을까요?'); it.lookT.set(0, 0.6); };
  const finish = () => { over = true; save.set('hide.model', model); save.set('hide.best', Math.max(save.get('hide.best', 0), safe)); audio.chime(); ui.hint('');
    ui.card({ title: `${ROUNDS}판 중 ${safe}번 안 들켰어요`, big: `${safe} / ${ROUNDS}`, text: `술래 눈치 ${Math.round(model.hit * 100)}% (찍기만 해도 33%). 늘 가던 곳, 가던 순서를 바꿔 보세요.`, buttons: [{ label: '홈', on: ctx.home }, { label: '한 번 더', primary: true, on: () => ctx.start('hide') }] }); };
  const seek = () => { state = 'seek'; ui.hint(''); const p = predict(model, prev, wasFound), picks = choose(p); p.forEach((v, i) => { labels[i].textContent = Math.round(v * 100) + '%'; }); let k = 0, found = false;
    const step = () => { if (k >= picks.length || found) return done(); const i = picks[k++]; labels[i].style.opacity = 1; hop(it, new THREE.Vector3(pos[i].x - 0.42, 0.29, pos[i].z + 0.55), 0.55, 0.7, () => { lift(i, true); audio.blip(420, 0.08, 0.12, 'triangle'); tw(0.55, () => {}, () => { if (i === spot) { found = true; me.group.visible = true; me.bump(0.8); it.happy(1.5); audio.blip(300, 0.3, 0.2, 'sawtooth', 0.5); buzz(60); ui.toast('들켰다!', 1000); tw(0.9, () => {}, step); } else { lift(i, false); audio.blip(240, 0.08, 0.08, 'sine'); tw(0.4, () => {}, step); } }); }); };
    const done = () => { labels.forEach(l => l.style.opacity = 1); if (!found) { safe++; lift(spot, true); me.group.visible = true; me.happy(1.5); audio.blip(660, 0.14, 0.14, 'sine', 1.4); ui.toast('안 들켰다!', 1000); buzz(20); }
      learn(model, prev, wasFound, spot, found); prev = spot; wasFound = found; cHit.querySelector('b').textContent = Math.round(model.hit * 100) + '%'; round++;
      tw(1.5, () => {}, () => { domes.forEach((d, i) => { if (d.position.y > 0.01) lift(i, false, 0.25); }); hop(it, ITHOME, 0.5, 0.6); me.group.visible = true; hop(me, HOME, 0.45, 0.6, () => { if (round >= ROUNDS) finish(); else begin(); }); }); };
    it.lookT.set(0, -0.3); tw(0.5, () => {}, step); };
  const hide = i => { if (state !== 'choose') return; state = 'hiding'; spot = i; audio.tap(); buzz(8); ui.hint(''); lift(i, true, 0.22); hop(me, new THREE.Vector3(pos[i].x, 0.21, pos[i].z), 0.5, 0.8, () => { lift(i, false, 0.22); tw(0.3, () => {}, () => { me.group.visible = false; seek(); }); }); };
  const rc = new THREE.Raycaster(); const off = pointers(gfx.canvas, { down: e => { audio.unlock(); if (state !== 'choose') return; rayOf(gfx, camera, e, rc); const h = rc.intersectObjects(domes, true)[0]; if (h) hide(h.object.parent.userData.i); } });
  begin();
  return { scene, camera, model, get state() { return state; }, get round() { return round; }, get over() { return over; }, hide,
    update(dt) { if (state === 'choose' && !over) { timer -= dt; if (timer <= 0) hide((Math.random() * SPOTS) | 0); }
      for (let i = tweens.length - 1; i >= 0; i--) { const w = tweens[i]; w.t += dt; const k = Math.min(1, w.t / w.dur); w.fn(k); if (k >= 1) { tweens.splice(i, 1); w.done && w.done(); } }
      me.update(dt); it.update(dt); },
    dispose() { off(); gfx.onResize = null; audio.stopAll(); } };
}
