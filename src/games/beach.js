// 해변 모래 방벽: 밀어서 쌓고, 꾹 눌러 다지고, 삽으로 퍼 옮겨 파도에서 모래성을 지킨다.
import * as THREE from 'three';
import { HydroView } from '../core/hydroview.js';
import { ui, save, buzz, el } from '../core/ui.js';
import { audio } from '../core/audio.js';
import { makeShovel, TOYS, floatToy } from '../core/toys.js';

import { W, H, CS, HX, HZ, base, CASTLE, castleVolume, Surf, seep, newBeach, TIDE_END } from './beach-sim.js';

export async function create(ctx) {
  const { gfx } = ctx, scene = new THREE.Scene(); scene.userData.clear = 0x8a7a66;
  const camera = new THREE.PerspectiveCamera(34, 9 / 16, 0.1, 30);
  const az = Math.atan2(-0.86, -0.5) * 180 / Math.PI;
  const [env, sandD, sandN, shell, stones, bucket] = await Promise.all([gfx.env('assets/env_beach.hdr', az), gfx.textureAsync('assets/sand_diff.webp', { srgb: true }), gfx.textureAsync('assets/sand_nor.webp'), gfx.glb('assets/lambis_shell.glb'), gfx.glb('assets/namaqualand_stones_01.glb'), gfx.glb('assets/wooden_bucket_01.glb')]);
  scene.environment = env.pm; scene.environmentIntensity = 0.6;
  const el0 = 17 * Math.PI / 180, a0 = az * Math.PI / 180, sunDir = new THREE.Vector3(Math.cos(el0) * Math.cos(a0), Math.sin(el0), Math.cos(el0) * Math.sin(a0));
  const sunCol = new THREE.Color(1.0, 0.78, 0.55);
  const sun = new THREE.DirectionalLight(sunCol, 7.5); sun.position.copy(sunDir).multiplyScalar(6); sun.target.position.set(0, 0, 0); scene.add(sun, sun.target);
  sun.castShadow = true; sun.shadow.mapSize.set(gfx.q.shadow, gfx.q.shadow); const sc = sun.shadow.camera; sc.left = -1.3; sc.right = 1.3; sc.top = 1.7; sc.bottom = -1.7; sc.near = 1; sc.far = 12; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.006; sun.shadow.radius = 3;

  const day = save.get('beach.day', 1), h = newBeach(), surf = new Surf(day);
  const sandMat = new THREE.MeshStandardMaterial({ map: sandD, normalMap: sandN, normalScale: new THREE.Vector2(1.5, 1.5), roughness: 0.94, metalness: 0 });
  const view = new HydroView(gfx, h, { sandMaterial: sandMat, uvPerMeter: 2.6 });
  view.setSun(sunDir, sunCol.clone().multiplyScalar(2.6));
  view.U.tEnv.value = env.eq; view.WU.uEnvI.value = 1.0; view.WU.uSkyMin.value = 0.09; view.WU.uScatter.value.set(0.16, 0.62, 0.6); view.WU.uDeep.value.set(0.04, 0.3, 0.42); view.WU.uScatK.value = 16; view.WU.uRefr.value = 0.025; view.WU.uRipple.value = 0.34; view.WU.uRs.value = 3.0; view.WU.uFs.value = 3.4;
  view.WU.uAmb.value.set(0.9, 0.86, 0.8); view.U.uCausticScale.value = 4.2; view.U.uCaustic.value = 0.4; view.U.uAbsorb.value.set(9, 3.2, 2.4);
  view.U.uDryMul.value.set(2.75, 2.3, 1.72); view.U.uWetMul.value.set(1.0, 0.84, 0.66); view.U.uSheenRefl.value = 0.75; view.U.uSparkle.value = 0.8;
  scene.add(view.sand);
  // 격자 바깥까지 이어지는 물과 모래
  view.water.geometry.dispose(); const wg = new THREE.PlaneGeometry(5, 5.6, 200, 224); wg.rotateX(-Math.PI / 2); wg.translate(0, 0, -HZ - 2.8 + 2 * HZ + 0.0); view.water.geometry = wg;
  gfx.waterScene.add(view.water);
  const ag = new THREE.PlaneGeometry(6, 7, 120, 140); ag.rotateX(-Math.PI / 2); ag.translate(0, 0, -0.6); const ap = ag.attributes.position, auv = ag.attributes.uv;
  for (let i = 0; i < ap.count; i++) { const x = ap.getX(i), z = ap.getZ(i); ap.setY(i, base(x, z) - 0.004); auv.setXY(i, (x + HX) * 2.6, (z + HZ) * 2.6); } ag.computeVertexNormals();
  ag.setAttribute('aAO', new THREE.BufferAttribute(new Float32Array(ap.count).fill(1), 1));
  const apron = new THREE.Mesh(ag, view.hook(sandMat.clone(), { sand: true })); apron.receiveShadow = true; scene.add(apron);
  // 소품: 조개, 조약돌, 나무 양동이
  const props = new THREE.Group(); scene.add(props);
  const place = (src, x, z, s, ry, sink = 0.2, rx = 0) => { const o = src.clone(true); o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; m.material = view.hook(m.material.clone()); } }); o.scale.setScalar(s); const bb = new THREE.Box3().setFromObject(o); o.rotation.set(rx, ry, 0); o.position.set(x, base(x, z) - bb.min.y - (bb.max.y - bb.min.y) * sink, z); props.add(o); return o; };
  const shellM = shell.scene, st = stones.scene.children.length ? stones.scene.children : [stones.scene];
  place(shellM, -0.27, 0.52, 0.75, 0.6, 0.25); place(shellM, 0.3, -0.02, 0.55, 2.4, 0.3); place(shellM, -0.31, -0.3, 0.5, 4.0, 0.35);
  const stoneAt = (k, x, z, s, ry) => { const m = st[k % st.length].clone(); m.position.set(0, 0, 0); const g = new THREE.Group(); g.add(m); const bb = new THREE.Box3().setFromObject(m); m.position.sub(bb.getCenter(new THREE.Vector3())); return place(g, x, z, s, ry, 0.35); };
  { let sd = 5; const rr = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    for (const side of [-1, 1]) for (let k = 0; k < 9; k++) { const z = -0.95 + k * 0.2 + (rr() - 0.5) * 0.1, x = side * (0.43 + rr() * 0.1 + (k % 3 === 0 ? 0.03 : 0)); stoneAt((k + (side > 0 ? 2 : 0)) % 5, x, z, 1.5 + rr() * 1.6, rr() * 6.28); }
    stoneAt(1, 0.3, 0.62, 0.7, 2); stoneAt(3, -0.32, 0.7, 0.6, 1); }
  const bk = place(bucket.scene, 0.29, 0.5, 0.3, 0.7, 0.06, 0);
  // 깃발
  const flag = new THREE.Group(); const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0022, 0.11, 6), new THREE.MeshStandardMaterial({ color: 0xd8c7a6, roughness: 0.6 })); pole.position.y = 0.055; pole.castShadow = true;
  const cg = new THREE.PlaneGeometry(0.055, 0.034, 8, 3); cg.translate(0.0275, 0, 0); const cloth = new THREE.Mesh(cg, new THREE.MeshStandardMaterial({ color: 0xe5463c, roughness: 0.7, side: THREE.DoubleSide })); cloth.position.y = 0.09; cloth.castShadow = true; flag.add(pole, cloth); scene.add(flag);
  const cw = view.toWorld(CASTLE.gx, CASTLE.gz); flag.position.set(cw[0], 0, cw[1]); const cloth0 = cg.attributes.position.array.slice();
  // 손자국 고리, 삽, 모래 알갱이
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.036, 0.041, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthTest: false })); ring.rotation.x = -Math.PI / 2; ring.renderOrder = 9; scene.add(ring);
  const shovel = makeShovel(sandD); shovel.scale.setScalar(1.7); shovel.visible = false; scene.add(shovel);
  const NP = 260, pg = new THREE.BufferGeometry(), pp = new Float32Array(NP * 3).fill(-9), pv = new Float32Array(NP * 3), pl = new Float32Array(NP); pg.setAttribute('position', new THREE.BufferAttribute(pp, 3)); let pi = 0;
  const grains = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xd9c4a0, size: 0.008, sizeAttenuation: true, transparent: true, opacity: 0.9, depthWrite: false })); grains.frustumCulled = false; scene.add(grains);
  const puff = (x, y, z, n, sp) => { for (let k = 0; k < n; k++) { const i = pi = (pi + 1) % NP, a = Math.random() * 6.28, r = Math.random() * sp; pp[i * 3] = x + Math.cos(a) * 0.02; pp[i * 3 + 1] = y + 0.004; pp[i * 3 + 2] = z + Math.sin(a) * 0.02; pv[i * 3] = Math.cos(a) * r; pv[i * 3 + 1] = 0.25 + Math.random() * 0.5 * sp * 2; pv[i * 3 + 2] = Math.sin(a) * r; pl[i] = 0.5; } };

  const fit = asp => { camera.aspect = asp; const tall = Math.max(0, Math.min(1, (0.5625 - asp) / 0.12)); camera.fov = 34 + tall * 4; const d = 2.25, pitch = 52 * Math.PI / 180, tx = 0, ty = 0.05, tz = 0.02; camera.position.set(tx, ty + d * Math.sin(pitch), tz + d * Math.cos(pitch)); camera.lookAt(tx, ty, tz); camera.updateProjectionMatrix(); };
  fit(gfx.cw / gfx.ch); gfx.onResize = fit;
  Object.assign(gfx.look, { exposure: 1.15, bloom: 0.34, bloomThr: 1.6, focusY: 0.5, focusW: 0.3, tilt: 0.7, vig: 0.55, sat: 1.12, contrast: 1.08, grain: 0.012 }); gfx.look.tint.setRGB(1.03, 1.0, 0.95); gfx.look.lift.setRGB(0.0, 0.012, 0.022);

  // ───── 화면 글자 ─────
  ui.clear(); const top = ui.top({ onBack: ctx.home });
  const cWave = ui.chip(top, `<b>${day}일째</b><small>밀물</small><span class="bar"><i style="width:0%"></i></span>`); top.appendChild(el('div', 'grow'));
  const cHp = ui.chip(top, '<small>모래성</small><span class="bar"><i style="width:100%"></i></span>');
  let tool = 'hand', toyType = 'boat'; const toys = []; let dragToy = null;
  const palette = el('div', 'opts'); palette.style.bottom = 'calc(92px + env(safe-area-inset-bottom))'; palette.style.display = 'none';
  const pbtn = Object.entries(TOYS).map(([id, d]) => { const b = el('button', 'opt' + (id === toyType ? ' pri' : ''), d.label); b.type = 'button'; b.style.minHeight = '38px'; b.onclick = () => { toyType = id; pbtn.forEach(x => x.classList.toggle('pri', x === b)); audio.tap(); }; palette.appendChild(b); return b; });
  ui.tools([{ id: 'hand', label: '손', sub: '밀기 · 꾹 누르기' }, { id: 'shovel', label: '삽', sub: '퍼서 옮기기' }, { id: 'toy', label: '장난감', sub: '놓기 · 띄우기' }], id => { tool = id; palette.style.display = id === 'toy' ? 'flex' : 'none'; audio.tap(); if (id === 'toy' && !toys.length) ui.hint('장난감을 골라 모래나 물 위에 놓으세요<small>배·오리·공은 물에 뜹니다</small>'); }); ui.add(palette);
  const addToy = (type, g) => { if (toys.length >= 16) { const old = toys.shift(); scene.remove(old.mesh); } const m = TOYS[type].make(); m.scale.setScalar(1.5); scene.add(m); const t = { type, mesh: m, x: g.gx, z: g.gz, y: g.y, vx: 0, vz: 0, yaw: Math.random() * 6.28, afloat: 0, phase: Math.random() * 6 }; toys.push(t); return t; };
  ui.hint('모래를 밀어 둑을 쌓으세요<small>꾹 누르면 단단해져 파도에 잘 안 쓸립니다</small>');
  let acted = 0, over = false, hp = 1, hpT = 0, packT = 0;

  // ───── 손가락 ─────
  const rc = new THREE.Raycaster(), ndc = new THREE.Vector2(); const P = { down: false, id: -1, sx: 0, sy: 0, moved: 0, g: null, last: null, t: 0, carry: 0, from: null };
  const pick = e => { const r = gfx.canvas.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height * 2 - 1)); rc.setFromCamera(ndc, camera); return view.pick(rc.ray); };
  const clampG = g => { g.gx = Math.max(6, Math.min(W - 7, g.gx)); g.gz = Math.max(10, Math.min(H - 7, g.gz)); return g; };
  const onDown = e => { if (over) return; audio.unlock(); const g = pick(e); if (!g) return; clampG(g); P.down = true; P.id = e.pointerId; P.sx = e.clientX; P.sy = e.clientY; P.moved = 0; P.g = g; P.last = g; P.t = 0; packT = 0;
    if (tool === 'toy') { let best = null, bd = 7; for (const t of toys) { const d = Math.hypot(t.x - g.gx, t.z - g.gz); if (d < bd) { bd = d; best = t; } } dragToy = best || addToy(toyType, g); dragToy.x = g.gx; dragToy.z = g.gz; dragToy.vx = dragToy.vz = 0; audio.blip(520, 0.07, 0.1, 'triangle'); buzz(8); acted++; ui.hint(''); }
    if (tool === 'shovel') { P.carry = h.scoop(g.gx, g.gz, 3.8, 0.034); P.from = g; if (P.carry > 0) { audio.burst(900, 0.16, 0.22, 0.7); buzz(8); puff(g.x, g.y, g.z, 8, 0.25); } }
    try { gfx.canvas.setPointerCapture(e.pointerId); } catch (err) { /* 일부 브라우저 */ } };
  const onMove = e => { if (!P.down || e.pointerId !== P.id) return; const g = pick(e); if (!g) return; clampG(g); P.moved = Math.max(P.moved, Math.hypot(e.clientX - P.sx, e.clientY - P.sy));
    if (tool === 'toy' && dragToy) { dragToy.x = g.gx; dragToy.z = g.gz; }
    if (tool === 'hand' && P.moved > 7) { let dx = g.gx - P.last.gx, dz = g.gz - P.last.gz; const len = Math.hypot(dx, dz), n = Math.max(1, Math.ceil(len / 1.6));
      if (len > 0.05) { for (let k = 1; k <= n; k++) h.plow(P.last.gx + dx * k / n, P.last.gz + dz * k / n, dx / n, dz / n, 4.4, 0.02); P.speed = len; if (Math.random() < 0.5) puff(g.x, g.y, g.z, 2, 0.2); acted++; } }
    P.last = g; P.g = g; };
  const onUp = e => { if (!P.down || e.pointerId !== P.id) return; P.down = false; const g = P.g;
    if (dragToy) { const wet = h.sample(h.D, dragToy.x, dragToy.z) > 0.006; wet ? audio.plop(0.7) : audio.thump(0.35); dragToy = null; }
    if (tool === 'shovel' && P.carry > 0) { h.dump(g.gx, g.gz, 4.2, P.carry); P.carry = 0; audio.thump(0.7); buzz(10); puff(g.x, g.y + 0.02, g.z, 14, 0.3); acted += 3; }
    P.speed = 0; };
  const cv = gfx.canvas; cv.addEventListener('pointerdown', onDown); cv.addEventListener('pointermove', onMove); cv.addEventListener('pointerup', onUp); cv.addEventListener('pointercancel', onUp);

  const lose = () => { over = true; audio.stopAll(); ui.hint('');
    ui.card({ title: '모래성이 쓸려 갔어요', big: `${day}일째`, text: `파도 ${surf.n}번을 버텼습니다. 둑을 더 높이 쌓고 꾹꾹 다져 보세요.`, buttons: [{ label: '홈', on: ctx.home }, { label: '다시 쌓기', primary: true, on: () => ctx.start('beach') }] }); };
  const win = () => { over = true; const stars = hp >= 0.85 ? 3 : hp >= 0.5 ? 2 : 1; save.set('beach.day', day + 1); save.set('beach.best', Math.max(save.get('beach.best', 0), day)); audio.chime(); buzz(40); ui.hint('');
    ui.card({ title: '물이 빠지기 시작했어요', big: '★'.repeat(stars) + '<span style="opacity:.3">' + '★'.repeat(3 - stars) + '</span>', text: `${day}일째 밀물에서 성을 ${Math.round(hp * 100)}% 지켰습니다. 내일은 물이 더 높이 찹니다.`, buttons: [{ label: '홈', on: ctx.home }, { label: `${day + 1}일째로`, primary: true, on: () => ctx.start('beach') }] }); };

  let simAcc = 0, t = 0, sndSurf = 0;
  const pv3 = new THREE.Vector3();
  const game = { scene, camera, hydro: h, view, surf, toys, addToy, get hp() { return hp; }, get over() { return over; },
    project(gx, gz) { const w = view.toWorld(gx, gz); pv3.set(w[0], h.sample(h.B, gx, gz), w[1]).project(camera); const r = gfx.canvas.getBoundingClientRect(); return [r.left + (pv3.x * 0.5 + 0.5) * r.width, r.top + (-pv3.y * 0.5 + 0.5) * r.height]; },
    update(dt) {
      t += dt;
      if (!over) { // 꾹 누르기: 거의 안 움직이고 누르고 있으면 다져진다
        if (P.down && tool === 'hand' && P.moved <= 7) { P.t += dt; packT -= dt; if (packT <= 0) { const gain = h.pack(P.g.gx, P.g.gz, 5, 0.3); packT = 0.2; if (gain > 0.4) { audio.thump(Math.min(1, 0.4 + gain * 0.05)); buzz(12); ring.scale.setScalar(0.8); acted++; } else audio.blip(180, 0.04, 0.05); } }
        if (P.down && tool === 'hand' && P.moved > 7) audio.set('sand', Math.min(0.32, (P.speed || 0) * 0.16), 'bandpass', 2600, 0.8); else audio.set('sand', 0, 'bandpass', 2600, 0.8);
      }
      simAcc += Math.min(dt, 0.05); let steps = 0;
      while (simAcc >= 1 / 120 && steps < 5) { const nw = surf.step(1 / 120, h); if (nw && !over && surf.big) { ui.toast('큰 파도!', 1100); buzz(30); } seep(h, surf.tide(), 1 / 120); h.step(1 / 120); simAcc -= 1 / 120; steps++; }
      if (steps === 5) simAcc = 0;
      view.sync(dt, false);
      // 소리: 밀려올 때 크게, 빠질 때 잔잔하게
      const want = 0.05 + 0.5 * surf.surge * (surf.big ? 1.3 : 1) + (surf.phase > 0.3 && surf.phase < 0.75 ? 0.12 : 0); sndSurf += (want - sndSurf) * Math.min(1, dt * 4); audio.set('surf', sndSurf * 0.55, 'lowpass', 700 + surf.surge * 1500, 0.4);
      // 모래성 상태
      hpT -= dt; if (hpT <= 0 && !over) { hpT = 0.3; hp = Math.max(0, Math.min(1, (castleVolume(h) / h.castle0 - 0.45) / 0.55)); cHp.querySelector('i').style.width = Math.round(hp * 100) + '%'; cWave.querySelector('i').style.width = Math.round(surf.progress * 100) + '%'; if (hp <= 0) lose(); else if (surf.t >= TIDE_END) win(); if (acted > 6) ui.hint(''); }
      const top0 = h.B[CASTLE.gz * W + CASTLE.gx]; flag.position.y = top0 - 0.01; const lean = Math.max(0, 1 - hp * 1.6); flag.rotation.z = lean * 1.1; flag.rotation.x = lean * 0.4;
      const ca = cloth.geometry.attributes.position; for (let i = 0; i < ca.count; i++) { const x = cloth0[i * 3]; ca.array[i * 3 + 2] = Math.sin(x * 120 - t * 7) * 0.004 * (x / 0.055); ca.array[i * 3 + 1] = cloth0[i * 3 + 1] + Math.sin(x * 90 - t * 5) * 0.002 * (x / 0.055); } ca.needsUpdate = true;
      // 손자국 고리·삽·알갱이
      ring.material.opacity += ((P.down ? 0.55 : 0) - ring.material.opacity) * Math.min(1, dt * 12); if (P.g) { ring.position.set(P.g.x, P.g.y + 0.012, P.g.z); } ring.scale.setScalar(ring.scale.x + (1 - ring.scale.x) * Math.min(1, dt * 10));
      shovel.visible = P.down && tool === 'shovel'; if (shovel.visible) { shovel.position.set(P.g.x, P.g.y + 0.045 + Math.abs(Math.sin(t * 9)) * 0.006, P.g.z); shovel.rotation.z = Math.sin(t * 11) * 0.1; shovel.rotation.x = P.carry > 0 ? -0.12 : 0.25; shovel.userData.clump.visible = P.carry > 0; }
      for (const ty of toys) { if (ty === dragToy) { ty.y = h.sample(h.B, ty.x, ty.z) + h.sample(h.D, ty.x, ty.z) + 0.03; ty.afloat = 0; } else floatToy(ty, h, dt, W, H, CS);
        const w = view.toWorld(ty.x, ty.z), bob = ty.afloat * Math.sin(ty.phase * 3.1) * 0.0018; ty.mesh.position.set(w[0], ty.y + bob, w[1]); ty.mesh.rotation.set(ty.afloat * Math.sin(ty.phase * 2.3) * 0.09, ty.yaw, ty.afloat * Math.sin(ty.phase * 1.9 + 1) * 0.11 + (ty.type === 'ball' ? 0 : 0)); }
      for (let i = 0; i < NP; i++) { if (pl[i] <= 0) continue; pl[i] -= dt; pv[i * 3 + 1] -= 3.2 * dt; pp[i * 3] += pv[i * 3] * dt; pp[i * 3 + 1] += pv[i * 3 + 1] * dt; pp[i * 3 + 2] += pv[i * 3 + 2] * dt; if (pl[i] <= 0) pp[i * 3 + 1] = -9; } pg.attributes.position.needsUpdate = true;
    },
    dispose() { cv.removeEventListener('pointerdown', onDown); cv.removeEventListener('pointermove', onMove); cv.removeEventListener('pointerup', onUp); cv.removeEventListener('pointercancel', onUp); gfx.waterScene.remove(view.water); view.dispose(); gfx.onResize = null; audio.stopAll(); },
  };
  return game;
}
