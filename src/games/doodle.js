// 낙서가 걷는다(11번): 한 붓으로 그린 모양이 걷는 법을 스스로 배운다.
import * as THREE from 'three';
import { studio, portraitCam, softLook } from '../core/blob.js';
import { ui, save, buzz, el } from '../core/ui.js';
import { audio } from '../core/audio.js';
import { build, newGenes, fitness, evolve, newState, step, centerX } from './doodle-sim.js';

const GENS = 40;
export async function create(ctx) {
  const { gfx } = ctx, { scene, sun } = studio(gfx, { bg: 0xe9dcc6, floor: 0xf4ead8, key: 0xfff4e0 }), camera = portraitCam(gfx, { fov: 30, pos: [0, 1.9, 10.5], look: [0, 1.3, 0] });
  softLook(gfx, { tilt: 0.35, focusY: 0.55 });
  const marks = new THREE.Group(); for (let i = -60; i <= 60; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(i % 2 ? 0.02 : 0.05, 0.004, i % 2 ? 0.5 : 1.0), new THREE.MeshStandardMaterial({ color: i % 2 ? 0xc9b99c : 0x9c8a6a })); m.position.set(i * 0.5, 0.003, 0.9); marks.add(m); } scene.add(marks);
  const ink = new THREE.MeshPhysicalMaterial({ color: 0x2f3e7a, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.2 }), white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 }), black = new THREE.MeshBasicMaterial({ color: 0x111111 });
  const body = new THREE.Group(); scene.add(body); let C = null, S = null, best = null, gen = 0, phase = 'draw', runT = 0, x0 = 0, bones = [], balls = [], eyes = null, eyeNode = 0;
  const cylGeo = new THREE.CylinderGeometry(0.09, 0.09, 1, 12), ballGeo = new THREE.SphereGeometry(0.115, 16, 12), up = new THREE.Vector3(0, 1, 0), dv = new THREE.Vector3();
  ui.clear(); const top = ui.top({ onBack: ctx.home }); const cGen = ui.chip(top, '<b>낙서</b>'); top.appendChild(el('div', 'grow')); const cDist = ui.chip(top, `<small>내 기록</small><b>${save.get('doodle.best', 0).toFixed(1)} m</b>`);
  // 그리는 종이
  const paper = el('canvas'); paper.style.cssText = 'position:absolute;left:7%;top:20%;width:86%;height:50%;border-radius:18px;background:#fffaf0;box-shadow:0 12px 40px rgba(0,0,0,.28);pointer-events:auto;touch-action:none';
  const drawUI = () => { ui.hint('한 붓으로 아무거나 그리세요<small>다리가 있으면 더 잘 걷습니다. 떼는 순간 살아납니다</small>'); ui.add(paper); const r = paper.getBoundingClientRect(); paper.width = r.width * 2; paper.height = r.height * 2; const g = paper.getContext('2d'); g.clearRect(0, 0, paper.width, paper.height); g.strokeStyle = '#d8cdb8'; g.lineWidth = 3; g.setLineDash([10, 12]); g.beginPath(); g.moveTo(30, paper.height - 60); g.lineTo(paper.width - 30, paper.height - 60); g.stroke(); g.setLineDash([]); };
  let pts = [], drawing = false;
  paper.addEventListener('pointerdown', e => { audio.unlock(); drawing = true; pts = [[e.offsetX, e.offsetY]]; try { paper.setPointerCapture(e.pointerId); } catch (err) { /* 일부 브라우저 */ } });
  paper.addEventListener('pointermove', e => { if (!drawing) return; const l = pts[pts.length - 1]; if (Math.hypot(e.offsetX - l[0], e.offsetY - l[1]) < 3) return; pts.push([e.offsetX, e.offsetY]); const g = paper.getContext('2d'); g.strokeStyle = '#2f3e7a'; g.lineWidth = 16; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(l[0] * 2, l[1] * 2); g.lineTo(e.offsetX * 2, e.offsetY * 2); g.stroke(); });
  const endDraw = () => { if (!drawing) return; drawing = false; let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (len < 60) { ui.toast('조금 더 길게 그려 주세요', 1100); drawUI(); return; } born(pts); };
  paper.addEventListener('pointerup', endDraw); paper.addEventListener('pointercancel', endDraw);
  function born(px) { // 화면 좌표 → 키 2.4쯤 되는 몸
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of px) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); } const sc = 2.4 / Math.max(x1 - x0, y1 - y0, 1);
    C = build(px.map(p => [(p[0] - x0) * sc, (y1 - p[1]) * sc])); S = newState(C); best = { g: newGenes(C), f: 0 }; best.f = fitness(C, best.g); gen = 0; phase = 'learn'; paper.remove(); ui.hint('걷는 법을 배우는 중…<small>세대마다 조금씩 바꿔 보고 더 멀리 간 몸짓을 남깁니다</small>');
    body.clear(); bones = C.bone.map(() => { const m = new THREE.Mesh(cylGeo, ink); m.castShadow = true; body.add(m); return m; }); balls = Array.from({ length: C.N }, () => { const m = new THREE.Mesh(ballGeo, ink); m.castShadow = true; body.add(m); return m; });
    eyeNode = 0; for (let i = 1; i < C.N; i++) if (C.pts[i][1] > C.pts[eyeNode][1]) eyeNode = i; eyes = new THREE.Group(); for (const sx of [-1, 1]) { const w = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 10), white); w.position.set(sx * 0.085, 0.03, 0.1); const b = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), black); b.position.set(0.012, 0, 0.055); w.add(b); eyes.add(w); } body.add(eyes);
    ui.opts([{ label: '다시 그리기', on: redraw }]); audio.chime(); buzz(20); }
  function redraw() { phase = 'draw'; body.clear(); C = null; ui.opts(null); cGen.innerHTML = '<b>낙서</b>'; drawUI(); }
  const pose = () => { for (let i = 0; i < C.N; i++) balls[i].position.set(S.x[i], S.y[i] + 0.11, 0); C.bone.forEach((sp, k) => { const ax = S.x[sp.a], ay = S.y[sp.a] + 0.11, bx = S.x[sp.b], by = S.y[sp.b] + 0.11, m = bones[k]; m.position.set((ax + bx) / 2, (ay + by) / 2, 0); dv.set(bx - ax, by - ay, 0); const L = dv.length() || 1e-3; m.scale.set(1, L, 1); m.quaternion.setFromUnitVectors(up, dv.multiplyScalar(1 / L)); }); eyes.position.set(S.x[eyeNode], S.y[eyeNode] + 0.2, 0.06); };
  const finish = () => { const d = Math.abs(centerX(S) - x0), b = Math.max(save.get('doodle.best', 0), d); save.set('doodle.best', b); phase = 'done'; audio.chime(); ui.hint(''); ui.opts(null);
    ui.card({ title: '10초 걷기 끝', big: d.toFixed(1) + ' m', text: `${GENS}세대 동안 배운 걸음입니다. 내 기록 ${b.toFixed(1)} m. 모양을 바꾸면 걸음도 달라집니다.`, buttons: [{ label: '홈', on: ctx.home }, { label: '다시 그리기', primary: true, on: redraw }] }); };
  drawUI();
  return { scene, camera, get phase() { return phase; }, get gen() { return gen; }, born, get dist() { return C ? Math.abs(centerX(S) - x0) : 0; },
    update(dt) { if (!C) return;
      if (phase === 'learn') { const b = evolve(C, best, gen); if (b !== best) { best = b; audio.blip(500 + gen * 12, 0.05, 0.06, 'triangle'); } gen++; cGen.innerHTML = `<b>${gen}</b><small>세대 · 5초에 ${Math.abs(best.f).toFixed(1)} m</small>`;
        if (gen >= GENS) { phase = 'run'; S = newState(C); x0 = centerX(S); runT = 0; ui.hint('배운 대로 10초 걷기'); ui.opts(null); } }
      const n = Math.max(1, Math.round(Math.min(dt, 0.05) * 240)); for (let i = 0; i < n; i++) step(C, best.g, S, 1 / 240);
      if (!(Math.abs(S.x[0]) < 500)) S = newState(C);
      pose(); const cx = centerX(S); camera.position.x += (cx - camera.position.x) * Math.min(1, dt * 4); camera.lookAt(camera.position.x, 1.3, 0); sun.position.x = camera.position.x - 3; sun.target.position.x = camera.position.x; sun.target.updateMatrixWorld();
      if (phase === 'run') { runT += dt; cGen.innerHTML = `<b>${Math.abs(cx - x0).toFixed(1)} m</b><small>· ${Math.max(0, 10 - runT).toFixed(0)}초</small>`; if (runT >= 10) finish(); } },
    dispose() { paper.remove(); gfx.onResize = null; audio.stopAll(); } };
}
