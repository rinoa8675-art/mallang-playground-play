// 계곡 돌 둑: 맑은 물 바닥의 색색 돌을 주워 물길을 막고 웅덩이를 만든다.
import * as THREE from 'three';
import { HydroView } from '../core/hydroview.js';
import { ui, save, buzz, el } from '../core/ui.js';
import { audio } from '../core/audio.js';
import { W, H, CS, HX, HZ, NARROW, bed, newStream, makeStones, rasterStones, settle, pushStones, poolDepth, GAUGE } from './stream-sim.js';

const TINTS = [0xffffff, 0xf2b48e, 0x9fd0ac, 0xf4e6c2, 0x8fb0d6, 0xf0c25e, 0xd98f9c, 0x6e7a86];

export async function create(ctx) {
  const { gfx } = ctx, scene = new THREE.Scene(); scene.userData.clear = 0x2c3326;
  const camera = new THREE.PerspectiveCamera(34, 9 / 16, 0.1, 30);
  const az = Math.atan2(-0.8, -0.6) * 180 / Math.PI;
  const [env, pebD, pebN, mossD, mossN, gStone, gRock1, gRock2, gFern] = await Promise.all([gfx.env('assets/env_stream.hdr', az), gfx.textureAsync('assets/pebbles_diff.webp', { srgb: true }), gfx.textureAsync('assets/pebbles_nor.webp'), gfx.textureAsync('assets/mossrock_diff.webp', { srgb: true }), gfx.textureAsync('assets/mossrock_nor.webp'), gfx.glb('assets/namaqualand_stones_01.glb'), gfx.glb('assets/rock_moss_set_01.glb'), gfx.glb('assets/rock_moss_set_02.glb'), gfx.glb('assets/fern_02.glb')]);
  scene.environment = env.pm; scene.environmentIntensity = 1.25;
  const el0 = 52 * Math.PI / 180, a0 = az * Math.PI / 180, sunDir = new THREE.Vector3(Math.cos(el0) * Math.cos(a0), Math.sin(el0), Math.cos(el0) * Math.sin(a0)), sunCol = new THREE.Color(1.0, 0.95, 0.82);
  const sun = new THREE.DirectionalLight(sunCol, 4.6); sun.position.copy(sunDir).multiplyScalar(6); scene.add(sun, sun.target);
  sun.castShadow = true; sun.shadow.mapSize.set(gfx.q.shadow, gfx.q.shadow); const sc = sun.shadow.camera; sc.left = -1.2; sc.right = 1.2; sc.top = 1.6; sc.bottom = -1.6; sc.near = 1; sc.far = 12; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.006; sun.shadow.radius = 2.5;

  const stage = save.get('stream.stage', 1), h = newStream(stage), stones = makeStones(3 + stage);
  for (const s of stones) settle(stones, s); rasterStones(h, stones);
  for (let k = 0; k < 840; k++) h.step(1 / 120); // 물이 자리 잡을 때까지 미리 흘려 둔다
  const bedMat = new THREE.MeshStandardMaterial({ map: pebD, normalMap: pebN, normalScale: new THREE.Vector2(1.3, 1.3), roughness: 0.8 });
  const view = new HydroView(gfx, h, { sandMaterial: bedMat, uvPerMeter: 1.9, dapple: true });
  view.setSun(sunDir, sunCol.clone().multiplyScalar(2.2));
  view.U.tEnv.value = env.eq; view.U.uDryMul.value.set(1.35, 1.32, 1.25); view.U.uWetMul.value.set(0.82, 0.84, 0.82); view.U.uSparkle.value = 0; view.U.uSheenRefl.value = 0.4;
  view.U.uAbsorb.value.set(4.0, 1.4, 2.2); view.U.uCaustic.value = 0.9; view.U.uCausticScale.value = 5.2; view.U.uDappleMin.value = 0.66;
  view.WU.uEnvI.value = 0.8; view.WU.uSkyMin.value = 0.05; view.WU.uScatter.value.set(0.2, 0.42, 0.3); view.WU.uDeep.value.set(0.05, 0.2, 0.16); view.WU.uScatK.value = 3.2; view.WU.uSpec.value = 0.06; view.WU.uRefr.value = 0.013; view.WU.uRipple.value = 0.2; view.WU.uRs.value = 3.4; view.WU.uFs.value = 4.6; view.WU.uAmb.value.set(0.8, 0.86, 0.8); view.WU.uFoamGain.value = 0.5;
  scene.add(view.sand); gfx.waterScene.add(view.water);
  // 격자 밖 둘레(숲 바닥)
  const ag = new THREE.PlaneGeometry(5, 6, 60, 72); ag.rotateX(-Math.PI / 2); const ap = ag.attributes.position, auv = ag.attributes.uv;
  for (let i = 0; i < ap.count; i++) { const x = ap.getX(i), z = ap.getZ(i); ap.setY(i, bed(Math.max(-HX, Math.min(HX, x)), Math.max(-HZ, Math.min(HZ, z))) - 0.012 + 0.03 * Math.max(0, Math.abs(x) - HX)); auv.setXY(i, x * 1.6, z * 1.6); } ag.computeVertexNormals();
  const apron = new THREE.Mesh(ag, view.hook(new THREE.MeshStandardMaterial({ map: mossD, normalMap: mossN, roughness: 0.95 }), { dapple: true })); apron.receiveShadow = true; scene.add(apron);
  // 돌 모양 준비: 스캔한 돌을 가운데로 옮겨 크기를 재 둔다
  const variants = []; for (const g of [gStone, gRock2]) { g.scene.updateMatrixWorld(true); g.scene.traverse(m => { if (!m.isMesh) return; const geo = m.geometry.clone(); geo.applyMatrix4(m.matrixWorld); geo.computeBoundingBox(); const c = geo.boundingBox.getCenter(new THREE.Vector3()); geo.translate(-c.x, -c.y, -c.z); const sz = geo.boundingBox.getSize(new THREE.Vector3()); variants.push({ geo, sz, mat: m.material }); }); }
  const tintMats = new Map(), matFor = (v, tint) => { const k = variants.indexOf(v) + ':' + tint; if (!tintMats.has(k)) { const m = v.mat.clone(); m.color = new THREE.Color(TINTS[tint]).multiplyScalar(1.25); m.roughness = 0.5; m.envMapIntensity = 1.2; tintMats.set(k, view.hook(m, { dapple: true })); } return tintMats.get(k); };
  const meshes = stones.map(s => { const v = variants[(s.kind + s.id) % variants.length], m = new THREE.Mesh(v.geo, matFor(v, s.tint)); m.castShadow = true; m.receiveShadow = true;
    const flat = v.sz.x >= v.sz.z; m.scale.set(2 * s.r * CS * (flat ? s.ax : 1 / s.ax) / v.sz.x, 2 * s.hy / v.sz.y, 2 * s.r * CS * (flat ? 1 / s.ax : s.ax) / v.sz.z); m.rotation.y = -s.rot; m.userData.s = s; scene.add(m); return m; });
  // 물가 바위와 고사리
  { let sd = 11; const rr = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; }; const rocks = []; gRock1.scene.updateMatrixWorld(true); gRock1.scene.traverse(m => { if (m.isMesh) rocks.push(m); });
    const rockMat = view.hook(rocks[0].material.clone(), { dapple: true });
    for (const side of [-1, 1]) for (let k = 0; k < 11; k++) { const z = -HZ + 0.02 + k * 0.2 + (rr() - 0.5) * 0.08, half = 0.37 - 0.1 * Math.exp(-(((z - NARROW) / 0.22) ** 2)), x = side * (half + 0.06 + rr() * 0.07), src = rocks[(k + (side > 0 ? 3 : 0)) % rocks.length];
      const geo = src.geometry, m = new THREE.Mesh(geo, rockMat); geo.computeBoundingBox(); const sz = geo.boundingBox.getSize(new THREE.Vector3()), s = (0.24 + rr() * 0.18) / Math.max(sz.x, sz.z); m.scale.setScalar(s); m.rotation.y = rr() * 6.28; const c = geo.boundingBox.getCenter(new THREE.Vector3());
      m.position.set(x - c.x * s, bed(x, z) - 0.02 - geo.boundingBox.min.y * s - sz.y * s * 0.3, z - c.z * s); m.castShadow = true; m.receiveShadow = true; scene.add(m); }
    const ferns = []; gFern.scene.traverse(m => { if (m.isMesh) ferns.push(m); });
    for (const side of [-1, 1]) for (let k = 0; k < 7; k++) { const z = -HZ + 0.1 + k * 0.3 + rr() * 0.1, x = side * (0.5 + rr() * 0.12), f = ferns[(k + (side > 0 ? 2 : 0)) % ferns.length].clone(); f.material = f.material.clone(); f.material.side = THREE.DoubleSide; f.material.alphaTest = 0.4; f.scale.setScalar(0.3 + rr() * 0.16); f.rotation.set(0, rr() * 6.28, 0); f.position.set(x, bed(x, z) + 0.04, z); f.castShadow = true; scene.add(f); } }
  // 물 깊이 눈금 막대
  const gw = view.toWorld(GAUGE.gx, GAUGE.gz), gy = bed(gw[0], gw[1]);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.007, 0.2, 10), new THREE.MeshStandardMaterial({ color: 0xcdb98a, roughness: 0.6 })); post.position.set(gw[0], gy + 0.09, gw[1]); post.castShadow = true; scene.add(post);
  const mark = new THREE.Mesh(new THREE.TorusGeometry(0.013, 0.0035, 8, 24), new THREE.MeshStandardMaterial({ color: 0xff5a3c, emissive: 0xff5a3c, emissiveIntensity: 0.6, roughness: 0.4 })); mark.rotation.x = Math.PI / 2; mark.position.set(gw[0], gy + h.stage.target, gw[1]); scene.add(mark);
  // 떠내려가는 나뭇잎
  const leafShape = new THREE.Shape(); leafShape.moveTo(0, -0.016); leafShape.quadraticCurveTo(0.012, -0.004, 0, 0.018); leafShape.quadraticCurveTo(-0.012, -0.004, 0, -0.016);
  const leafGeo = new THREE.ShapeGeometry(leafShape, 6); leafGeo.rotateX(-Math.PI / 2);
  const leaves = [0xd9822b, 0xc9a227, 0x8f9d2f, 0xb5482a, 0xe0b23a, 0x6f8f3a, 0xcf6a2a, 0xa8b040, 0xd89a3a, 0x9a5a28].map((c, i) => { const m = new THREE.Mesh(leafGeo, new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, side: THREE.DoubleSide })); m.userData = { x: 26 + (i * 37) % 44, z: 4 + i * 13, spin: (i % 2 ? 1 : -1) * (0.3 + i * 0.07), age: 0 }; m.rotation.y = i; scene.add(m); return m; });

  const fit = asp => { camera.aspect = asp; const tall = Math.max(0, Math.min(1, (0.5625 - asp) / 0.12)); camera.fov = 34 + tall * 4; const d = 2.15, pitch = 56 * Math.PI / 180, ty = 0.08, tz = 0.12; camera.position.set(0, ty + d * Math.sin(pitch), tz + d * Math.cos(pitch)); camera.lookAt(0, ty, tz); camera.updateProjectionMatrix(); };
  fit(gfx.cw / gfx.ch); gfx.onResize = fit;
  Object.assign(gfx.look, { exposure: 1.3, bloom: 0.22, bloomThr: 2.4, focusY: 0.5, focusW: 0.3, tilt: 0.7, vig: 0.6, sat: 1.14, contrast: 1.07, grain: 0.012 }); gfx.look.tint.setRGB(1.0, 1.01, 0.97); gfx.look.lift.setRGB(0.0, 0.01, 0.008);

  ui.clear(); const top = ui.top({ onBack: ctx.home }); ui.chip(top, `<b>${stage}단계</b>`); top.appendChild(el('div', 'grow'));
  const cDepth = ui.chip(top, '<small>물 깊이</small><b>0.0</b><small>/ ' + (h.stage.target * 100).toFixed(1) + ' cm</small>');
  ui.hint('돌을 끌어다 물길을 막으세요<small>좁은 곳에 큰 돌부터 놓고, 틈은 작은 돌로 메웁니다</small>');
  // ───── 손가락: 돌 집기·옮기기·놓기 ─────
  const rc = new THREE.Raycaster(), ndc = new THREE.Vector2(), v3 = new THREE.Vector3(); let held = null, pid = -1, moves = 0, over = false, t = 0, okT = 0, sndT = 0;
  const rect = () => gfx.canvas.getBoundingClientRect();
  const pick = e => { const r = rect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height * 2 - 1)); rc.setFromCamera(ndc, camera); return view.pick(rc.ray); };
  const screenOf = (s, r) => { const w = view.toWorld(s.x, s.z); v3.set(w[0], h.sample(h.B, s.x, s.z) + s.yBase + s.hy, w[1]).project(camera); return [r.left + (v3.x * 0.5 + 0.5) * r.width, r.top + (-v3.y * 0.5 + 0.5) * r.height]; };
  const onDown = e => { if (over || held) return; audio.unlock(); const r = rect(); let best = null, bd = 1e9; const pxPerCell = r.width / (0.78 / CS);
    for (const s of stones) { const p = screenOf(s, r), d = Math.hypot(p[0] - e.clientX, p[1] - e.clientY) - s.r * pxPerCell * 0.9; if (d < bd && d < 16) { bd = d; best = s; } }
    if (!best) return; for (const o of stones) if (o.on === best.id) { o.on = -1; o.yBase = -0.3 * o.hy; } // 밑돌을 빼면 윗돌은 내려앉는다
    held = best; held.held = true; held.on = -1; pid = e.pointerId; audio.burst(1800, 0.05, 0.16, 3); buzz(8); try { gfx.canvas.setPointerCapture(e.pointerId); } catch (err) { /* 일부 브라우저 */ } };
  const onMove = e => { if (!held || e.pointerId !== pid) return; const g = pick(e); if (!g) return; held.x = Math.max(held.r + 2, Math.min(W - held.r - 3, g.gx)); held.z = Math.max(held.r + 4, Math.min(H - held.r - 5, g.gz - 2)); };
  const onUp = e => { if (!held || e.pointerId !== pid) return; const s = held; held = null; s.held = false; settle(stones, s); moves++;
    const wet = h.sample(h.D, s.x, s.z) > 0.006; if (s.on >= 0 || stones.some(o => o !== s && Math.hypot(o.x - s.x, o.z - s.z) < (o.r + s.r) * 0.95)) audio.clack(0.9); if (wet) { audio.plop(0.8); const i = (Math.round(s.z) * W + Math.round(s.x)); if (h.D[i] > 0) h.Fo[i] = 1.2; } else audio.thump(0.5); buzz(14); if (moves >= 2) ui.hint(''); };
  const cv = gfx.canvas; cv.addEventListener('pointerdown', onDown); cv.addEventListener('pointermove', onMove); cv.addEventListener('pointerup', onUp); cv.addEventListener('pointercancel', onUp);

  const win = () => { over = true; const stars = t < 70 ? 3 : t < 130 ? 2 : 1; save.set('stream.stage', stage + 1); audio.chime(); buzz(40); ui.hint('');
    ui.card({ title: '물이 고였어요', big: '★'.repeat(stars) + '<span style="opacity:.3">' + '★'.repeat(3 - stars) + '</span>', text: `${Math.round(t)}초 만에 깊이 ${(h.stage.target * 100).toFixed(1)} cm 웅덩이를 만들었습니다. 다음 계곡은 물이 더 셉니다.`, buttons: [{ label: '홈', on: ctx.home }, { label: `${stage + 1}단계로`, primary: true, on: () => ctx.start('stream') }] }); };

  let simAcc = 0, depth = 0;
  const game = { scene, camera, hydro: h, view, stones, get over() { return over; }, get depth() { return depth; },
    project(gx, gz) { const w = view.toWorld(gx, gz); v3.set(w[0], h.sample(h.B, gx, gz), w[1]).project(camera); const r = rect(); return [r.left + (v3.x * 0.5 + 0.5) * r.width, r.top + (-v3.y * 0.5 + 0.5) * r.height]; },
    stoneScreen(id) { return screenOf(stones[id], rect()); },
    update(dt) {
      if (!over) t += dt;
      simAcc += Math.min(dt, 0.05); let steps = 0;
      if (simAcc >= 1 / 120) { if (pushStones(h, stones, Math.min(dt, 0.05)) && (sndT -= dt) <= 0) { audio.clack(0.35); sndT = 0.25; } rasterStones(h, stones); }
      while (simAcc >= 1 / 120 && steps < 5) { h.step(1 / 120); simAcc -= 1 / 120; steps++; } if (steps === 5) simAcc = 0;
      view.sync(dt, false);
      for (const m of meshes) { const s = m.userData.s, w = view.toWorld(s.x, s.z), y = h.sample(h.B, s.x, s.z) + s.yBase + s.hy + (s.held ? 0.07 : 0); const k = Math.min(1, dt * (s.held ? 26 : 16)); m.position.x += (w[0] - m.position.x) * k; m.position.z += (w[1] - m.position.z) * k; m.position.y += (y - m.position.y) * Math.min(1, dt * 18); }
      depth = poolDepth(h); cDepth.querySelector('b').textContent = (depth * 100).toFixed(1); const reached = depth >= h.stage.target;
      mark.material.color.setHex(reached ? 0x5be37a : 0xff5a3c); mark.material.emissive.setHex(reached ? 0x5be37a : 0xff5a3c);
      if (!over) { okT = reached ? okT + dt : 0; if (okT > 2) win(); }
      for (const lf of leaves) { const u = lf.userData, d = h.sample(h.D, u.x, u.z); u.age += dt;
        if (d > 0.004) { u.x += h.sample(h.vx, u.x, u.z) * dt / CS; u.z += h.sample(h.vz, u.x, u.z) * dt / CS; lf.rotation.y += u.spin * dt; }
        if (u.z > H - 5 || u.x < 3 || u.x > W - 4 || u.age > 70) { u.x = 28 + Math.random() * 40; u.z = 3; u.age = 0; }
        const w = view.toWorld(u.x, u.z); lf.position.set(w[0], h.sample(h.B, u.x, u.z) + h.sample(h.S, u.x, u.z) + d + 0.0015, w[1]); }
      let sp = 0; for (let i = (H >> 1) * W; i < (H >> 1) * W + W; i++) sp = Math.max(sp, Math.abs(h.vz[i])); audio.set('brook', 0.16 + Math.min(0.2, depth * 1.5), 'bandpass', 1500, 0.5); audio.set('brook2', 0.07 + Math.min(0.12, sp * 0.1), 'highpass', 3200, 0.3);
    },
    dispose() { cv.removeEventListener('pointerdown', onDown); cv.removeEventListener('pointermove', onMove); cv.removeEventListener('pointerup', onUp); cv.removeEventListener('pointercancel', onUp); gfx.waterScene.remove(view.water); view.dispose(); gfx.onResize = null; audio.stopAll(); },
  };
  return game;
}
