// 훈수 씨름(15번): AI 말랑이 둘이 밀어낸다. 나는 판 사이에 훈수 한 마디만 고른다. 내 선수는 그 말대로 가상 대련을 하며 실제로 배운다.
import * as THREE from 'three';
import { Blob, studio, portraitCam, softLook } from '../core/blob.js';
import { ui, save, buzz, el } from '../core/ui.js';
import { audio } from '../core/audio.js';
import { RING, mkRnd, newTheta, ADVICE, Sim, coach, rivalOf, describe } from './sumo-sim.js';

export async function create(ctx) {
  const { gfx } = ctx, { scene } = studio(gfx, { bg: 0x2e2a33, floor: 0x4a4038, key: 0xffe6c4 }), camera = portraitCam(gfx, { fov: 38, pos: [0, 9.6, 10.8], look: [0, 0.2, 0.6] });
  softLook(gfx, { exposure: 1.15, vig: 0.65, tilt: 0.45 }); scene.fog = null;
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(RING + 0.15, RING + 0.3, 0.3, 64), new THREE.MeshStandardMaterial({ color: 0xd9c39a, roughness: 0.9 })); ring.position.y = 0.15; ring.receiveShadow = true; ring.castShadow = true; scene.add(ring);
  const rope = new THREE.Mesh(new THREE.TorusGeometry(RING + 0.06, 0.055, 10, 80), new THREE.MeshStandardMaterial({ color: 0xf1e3bf, roughness: 0.8 })); rope.rotation.x = Math.PI / 2; rope.position.y = 0.32; rope.castShadow = true; scene.add(rope);
  const SZ = 0.5, me = new Blob({ color: 0x4fd1a8, size: SZ }), foe = new Blob({ color: 0xff9a5c, size: SZ }); scene.add(me.group, foe.group); const blobs = [me, foe];
  let rank = save.get('sumo.rank', 1), theta = save.get('sumo.theta', null) || newTheta(mkRnd(42)); const rival = rivalOf(rank);
  let score = [0, 0], round = 0, sim = null, state = 'advice', over = false, seed = (Date.now() % 9973) + 1, acc = 0, wait = 0;
  ui.clear(); const top = ui.top({ onBack: ctx.home }); const cRank = ui.chip(top, `<b>${rank}번째 상대</b>`); top.appendChild(el('div', 'grow')); const cScore = ui.chip(top, '<small>나</small><b>0 : 0</b><small>상대</small>');
  const pose = () => { if (!sim) { me.group.position.set(-1, 0.3 + 0.62 * SZ, 0); foe.group.position.set(1, 0.3 + 0.62 * SZ, 0); me.group.rotation.y = Math.PI / 2; foe.group.rotation.y = -Math.PI / 2; return; }
    for (let i = 0; i < 2; i++) { const p = sim.p[i], o = sim.p[1 - i], b = blobs[i], out = Math.hypot(p.x, p.z) > RING + 0.12; b.group.position.set(p.x, (out ? Math.max(-0.6, b.group.position.y - 0.08) : 0.3 + 0.62 * SZ), p.z); b.group.rotation.y = Math.atan2(o.x - p.x, o.z - p.z); } };
  const ask = () => { state = 'advice'; sim = null; pose(); const picks = ADVICE.slice().sort(() => Math.random() - 0.5).slice(0, 3);
    ui.hint(`${round + 1}판 전에 훈수 한 마디<small>상대는 ${describe(rival)}입니다</small>`).style.bottom = '150px';
    ui.opts(picks.map(a => ({ label: a.label, on: () => { ui.opts(null); audio.tap(); buzz(10); const r = coach(theta, rival, a, seed++); theta = r.theta; save.set('sumo.theta', theta);
      ui.hint(`"${a.label}"<small>가상 대련 ${r.bouts}판 · 이길 확률 ${Math.round(r.before * 100)}% → ${Math.round(r.after * 100)}%</small>`); state = 'ready'; wait = 1.6; } }))); };
  const endRound = w => { score[w]++; round++; cScore.querySelector('b').textContent = `${score[0]} : ${score[1]}`; blobs[w].happy(1.5); audio.blip(w === 0 ? 700 : 260, 0.25, 0.18, w === 0 ? 'sine' : 'sawtooth', w === 0 ? 1.4 : 0.6); buzz(40); ui.toast(w === 0 ? '밀어냈다!' : '밀려났다…', 1100); state = 'between'; wait = 1.7; };
  const finish = () => { if (over) return; over = true; state = 'done'; const win = score[0] > score[1]; if (win) { rank++; save.set('sumo.rank', rank); audio.chime(); } ui.hint(''); ui.opts(null);
    ui.card({ title: win ? '이겼어요' : '졌어요', big: `${score[0]} : ${score[1]}`, text: win ? `다음은 ${rank}번째 상대입니다. 내 선수는 배운 것을 기억합니다.` : '상대 버릇을 보고 다른 훈수를 골라 보세요. 배운 것은 남아 있습니다.', buttons: [{ label: '홈', on: ctx.home }, { label: win ? '다음 상대' : '다시 붙기', primary: true, on: () => ctx.start('sumo') }] }); };
  pose(); ask();
  return { scene, camera, get state() { return state; }, get over() { return over; }, get score() { return score; },
    update(dt) { if (state === 'ready' || state === 'between') { wait -= dt; if (wait <= 0) { if (state === 'between') { if (score[0] >= 2 || score[1] >= 2 || round >= 3) finish(); else ask(); } else { sim = new Sim(theta, rival, mkRnd(seed++ * 31 + 7)); state = 'fight'; ui.hint(''); audio.blip(520, 0.1, 0.14, 'triangle'); } } }
      if (state === 'fight' && sim) { acc += Math.min(dt, 0.05); while (acc >= 1 / 60) { sim.step(1 / 60); acc -= 1 / 60; if (sim.hit > 0.19) { me.bump(0.5 + sim.hitPow); foe.bump(0.5 + sim.hitPow); audio.thump(0.4 + sim.hitPow * 0.6); buzz(12); } }
        if (sim.winner >= 0) endRound(sim.winner); }
      pose(); me.update(dt); foe.update(dt); },
    dispose() { gfx.onResize = null; audio.stopAll(); } };
}
