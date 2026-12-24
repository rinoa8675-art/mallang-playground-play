// 홈: 말랑이를 누르고 당기며 논다(25번). 아래 줄에서 다른 놀이를 고른다.
import * as THREE from 'three';
import { Blob, studio, portraitCam, softLook, pointers, rayOf } from '../core/blob.js';
import { ui, save, buzz, el } from '../core/ui.js';
import { audio } from '../core/audio.js';

export async function create(ctx) {
  const { gfx } = ctx, { scene } = studio(gfx, { bg: 0xd9d2c8, floor: 0xe9e2d8 }), camera = portraitCam(gfx, { fov: 30, pos: [0, 2.6, 10.4], look: [0, -0.75, 0] });
  softLook(gfx, { focusY: 0.72, focusW: 0.3, tilt: 0.4 });
  const blob = new Blob({ color: 0x4fd1a8, size: 0.95 }); blob.group.position.y = 0.62 * 0.95; scene.add(blob.group);
  const mem = save.get('home.touch', { x: 0, y: 0.2, n: 0 }); let love = save.get('home.love', 0);
  ui.clear(); const top = ui.top({}); ui.chip(top, '<b>말랑 놀이터</b>'); top.appendChild(el('div', 'grow')); const cLove = ui.chip(top, `<small>친밀도</small><b>${love}</b>`);
  const sheet = el('div', 'sheet'); sheet.appendChild(el('div', 'sheet-h', '<b>놀이 고르기</b><small>실행 가능 ' + Object.values(ctx.GAMES).filter(g => g.status === 'play').length + ' · 개발중 ' + Object.values(ctx.GAMES).filter(g => g.status === 'dev').length + '</small>'));
  const grid = el('div', 'grid2'); sheet.appendChild(grid);
  for (const [id, g] of Object.entries(ctx.GAMES)) { const dev = g.status !== 'play', here = id === 'home';
    const b = el('button', 'gcard' + (dev ? ' dev' : ''), `<span class="tag ${dev ? 'dev' : 'ok'}">${dev ? '개발중' : here ? '지금 화면' : '실행 가능'}</span><b>${g.name}${dev ? ' (개발중)' : ''}</b><small>${g.sub}</small>`); b.type = 'button';
    b.onclick = () => { audio.unlock(); if (dev) { ui.toast(g.name + '은(는) 개발 중입니다', 1300); return; } if (here) { ui.toast('위의 말랑이를 누르고 당겨 보세요', 1300); return; } audio.tap(); ctx.start(id); }; grid.appendChild(b); }
  ui.add(sheet);
  if (love < 3) { const hEl = ui.hint('말랑이를 누르고 당겨 보세요<small>자주 만지는 곳을 기억합니다</small>'); hEl.style.bottom = 'auto'; hEl.style.top = '70px'; }
  const rc = new THREE.Raycaster(), inv = new THREE.Matrix4(), P = { down: false, id: -1, sx: 0, sy: 0, local: new THREE.Vector3(), plane: new THREE.Plane(), hit: new THREE.Vector3(), moved: false }; let idle = 0, askT = 4;
  const off = pointers(gfx.canvas, {
    down: e => { audio.unlock(); rayOf(gfx, camera, e, rc); const h = rc.intersectObject(blob.body)[0]; if (!h) return; P.down = true; P.id = e.pointerId; P.sx = e.clientX; P.sy = e.clientY; P.moved = false; inv.copy(blob.group.matrixWorld).invert(); P.local.copy(h.point).applyMatrix4(inv);
      P.plane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(new THREE.Vector3()).negate(), h.point); blob.press(P.local, 0.26); audio.blip(210, 0.12, 0.2, 'sine', 0.6); audio.burst(700, 0.07, 0.1, 0.8); buzz(10); idle = 0;
      const near = mem.n >= 4 && Math.hypot(P.local.x - mem.x, P.local.y - mem.y) < 0.38; if (near) { blob.happy(1.2); love += 2; audio.blip(880, 0.18, 0.12, 'sine', 1.3); } else love += 1;
      mem.x = (mem.x * mem.n + P.local.x) / (mem.n + 1); mem.y = (mem.y * mem.n + P.local.y) / (mem.n + 1); mem.n = Math.min(40, mem.n + 1); cLove.querySelector('b').textContent = love; ui.hint(''); },
    move: e => { if (!P.down || e.pointerId !== P.id) return; if (Math.hypot(e.clientX - P.sx, e.clientY - P.sy) < 12 && !P.moved) return; P.moved = true; rayOf(gfx, camera, e, rc); if (!rc.ray.intersectPlane(P.plane, P.hit)) return;
      const o = P.hit.clone().applyMatrix4(inv).sub(P.local); if (o.length() > 1.0) o.setLength(1.0); blob.dentT = 0; blob.sqT = 1 - Math.max(0, o.y) * 0.1; blob.stretch(P.local, o); audio.set('rub', Math.min(0.12, o.length() * 0.12), 'bandpass', 500, 2); },
    up: e => { if (!P.down || e.pointerId !== P.id) return; P.down = false; blob.release(); audio.set('rub', 0, 'bandpass', 500, 2); if (P.moved) { audio.blip(160, 0.22, 0.2, 'sine', 1.8); buzz(16); blob.happy(0.5); } save.set('home.touch', mem); save.set('home.love', love); },
  });
  return { scene, camera, blob,
    update(dt) { idle += dt; blob.lookT.set(mem.n >= 4 && idle > 2 ? mem.x * 1.2 : Math.sin(blob.t * 0.5) * 0.4, mem.n >= 4 && idle > 2 ? mem.y : 0);
      if (mem.n >= 4 && idle > askT && !P.down) { blob.stretch(new THREE.Vector3(mem.x, mem.y, 0.8), new THREE.Vector3(0, 0, 0.22)); setTimeout(() => { if (!P.down) blob.release(); }, 260); askT = idle + 5 + Math.random() * 3; } // 늘 만지던 곳을 쑥 내민다
      blob.group.rotation.y = Math.sin(blob.t * 0.4) * 0.12; blob.update(dt); },
    dispose() { off(); gfx.onResize = null; audio.stopAll(); } };
}
