// 계곡의 규칙(순수 계산): 물길 지형, 돌(줍기·놓기·겹치기·물살에 밀림), 웅덩이 깊이.
import { Hydro } from '../core/hydro.js';
export const W = 96, H = 160, CS = 0.0125, HX = (W - 1) * CS / 2, HZ = (H - 1) * CS / 2;
const sst = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const gs = (x, c, w) => { const u = (x - c) / w; return Math.exp(-u * u); };
export const NARROW = 0.42; // 물길이 좁아지는 곳(z, 미터): 둑 쌓기 좋은 자리
// 물길 바닥 높이. 위(z-)에서 아래(z+)로 흐른다. 가운데가 물길, 양옆은 바위 둑.
export const bed = (x, z) => { const half = 0.37 - 0.1 * gs(z, NARROW, 0.22) + 0.02 * Math.sin(z * 5.0), ax = Math.abs(x + 0.03 * Math.sin(z * 2.3));
  return 0.1 - 0.035 * (z + HZ) - 0.014 * gs(z, 0.0, 0.3) * (1 - sst(0.1, 0.34, ax)) + 0.26 * sst(half, half + 0.13, ax) + 0.004 * Math.sin(x * 23 + z * 17) + 0.003 * Math.sin(x * 41 - z * 29); };
export const STAGES = [ { q: 0.2, target: 0.06 }, { q: 0.23, target: 0.07 }, { q: 0.26, target: 0.08 }, { q: 0.3, target: 0.09 } ];
export const stageOf = n => { const s = STAGES[Math.min(STAGES.length - 1, n - 1)], over = Math.max(0, n - STAGES.length); return { q: s.q + 0.02 * over, target: s.target + 0.004 * over }; };

export function newStream(stage = 1) {
  const h = new Hydro(W, H, CS, { erode: false, slump: false, infil: 0, fr: 0.1, thin: 0.006, A: 0.7, foamV: 0.95, foamK: 1.1, foamFront: false, foamTau: 1.4 }), st = stageOf(stage);
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) { const i = z * W + x, b = bed(-HX + x * CS, -HZ + z * CS); h.B[i] = b; h.R[i] = b; h.C[i] = 1; }
  h.inflow = { z0: 0, z1: 1, x0: 22, x1: 73, q: st.q }; h.sinkRows = 2; h.stage = st;
  for (let i = 0; i < h.n; i++) if (h.B[i] < 0.1 - 0.035 * ((((i / W) | 0) * CS)) + 0.02) h.D[i] = 0.024; // 미리 물을 채워 두고
  return h;
}
// 돌: 위에서 본 타원. r=반지름(칸), hy=반높이(미터). 물속 바닥에 살짝 박혀 있다.
export function makeStones(seed = 3) {
  let a = seed >>> 0; const R = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const out = [], sizes = [7.2, 6.8, 6.4, 6.0, 5.4, 5.2, 5.0, 4.8, 4.6, 4.4, 4.2, 4.0, 3.8, 3.6, 3.4, 3.3, 3.2, 3.1, 3.0, 2.9, 2.8, 2.7, 2.6, 2.6];
  for (let k = 0; k < sizes.length; k++) { const r = sizes[k]; let x, z, ok, tries = 0;
    do { const down = R() < 0.62; z = down ? 108 + R() * 44 : 8 + R() * 34; const zw = -HZ + z * CS, half = (0.37 - 0.1 * gs(zw, NARROW, 0.22)) / CS; x = W / 2 + (R() * 2 - 1) * (half + (R() < 0.3 ? 4 : -r - 1));
      ok = x > r + 4 && x < W - r - 4 && out.every(s => Math.hypot(s.x - x, s.z - z) > (s.r + r) * 1.05); } while (!ok && ++tries < 60);
    out.push({ id: k, x, z, r, ax: 0.82 + R() * 0.36, hy: r * CS * (0.42 + R() * 0.2), rot: R() * 6.283, tint: k % 8, kind: (R() * 5) | 0, yBase: 0, held: false, vz: 0, vx: 0, on: -1 });
  }
  return out;
}
const footprint = (s, dx, dz) => { const c = Math.cos(s.rot), n = Math.sin(s.rot), u = (dx * c + dz * n) / (s.r * s.ax), v = (-dx * n + dz * c) / (s.r / s.ax); return u * u + v * v; };
// 돌이 놓인 높이를 격자(S)에 그린다. 물은 이 높이를 지형처럼 본다.
export function rasterStones(h, stones) {
  h.S.fill(0);
  for (const s of stones) { if (s.held) continue; const R = Math.ceil(s.r * Math.max(s.ax, 1 / s.ax)) + 1, x0 = Math.max(0, Math.floor(s.x - R)), x1 = Math.min(W - 1, Math.ceil(s.x + R)), z0 = Math.max(0, Math.floor(s.z - R)), z1 = Math.min(H - 1, Math.ceil(s.z + R));
    const baseY = h.sample(h.B, s.x, s.z) + s.yBase;
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const q = footprint(s, x - s.x, z - s.z); if (q >= 1) continue; const i = z * W + x, top = baseY + s.hy * (1 + Math.sqrt(1 - q)) - h.B[i]; if (top > h.S[i]) h.S[i] = top; } }
}
// 놓을 때: 다른 돌 위에 올라가거나(가운데끼리 가까우면), 옆으로 밀려 자리를 잡는다.
export function settle(stones, s) {
  s.on = -1; s.yBase = -0.3 * s.hy;
  for (let it = 0; it < 8; it++) { let moved = false;
    for (const o of stones) { if (o === s || o.held) continue; const dx = s.x - o.x, dz = s.z - o.z, d = Math.hypot(dx, dz) || 0.01, lim = (s.r + o.r) * 0.86;
      if (d >= lim) continue;
      if (d < (s.r + o.r) * 0.42 && o.on < 0 && s.r <= o.r * 1.25) { s.on = o.id; continue; } // 위에 얹힌다
      const push = (lim - d) + 0.05; s.x += dx / d * push; s.z += dz / d * push; moved = true; }
    if (!moved) break; }
  s.x = Math.max(s.r + 2, Math.min(W - s.r - 3, s.x)); s.z = Math.max(s.r + 4, Math.min(H - s.r - 5, s.z));
  if (s.on >= 0) { const o = stones[s.on]; s.yBase = o.yBase + o.hy * 1.55; }
  // 걸친 돌들 위에 놓였으면 그만큼 올라앉는다
  let lift = 0; for (const o of stones) { if (o === s || o.held || o.id === s.on) continue; const d = Math.hypot(s.x - o.x, s.z - o.z), lim = s.r + o.r; if (d < lim * 0.86) lift = Math.max(lift, (1 - d / (lim * 0.86)) * o.hy * 1.2 + o.yBase + 0.3 * o.hy); }
  if (s.on < 0 && lift > 0) s.yBase += lift * 0.6;
}
// 물살이 돌을 민다: 위아래 수면 차이가 크고 돌이 작으면 아래로 미끄러진다. 뒤에 받쳐 주는 돌이 있으면 버틴다.
export function pushStones(h, stones, dt) {
  let movedAny = false; const lv = (x, z) => { const B = h.sample(h.B, x, z) + h.sample(h.S, x, z), D = h.sample(h.D, x, z); return D > 0.002 ? B + D : -1; };
  const order = stones.filter(s => !s.held).sort((a, b) => b.z - a.z); // 아래쪽 돌부터
  for (const s of order) {
    const by = h.sample(h.B, s.x, s.z) + s.yBase, up = lv(s.x, s.z - s.r - 1.6), dn = lv(s.x, s.z + s.r + 1.6);
    const wetUp = up > 0 ? Math.max(0, Math.min(2 * s.hy, up - by)) : 0, wetDn = dn > 0 ? Math.max(0, Math.min(2 * s.hy, dn - by)) : 0;
    const head = Math.max(0, wetUp - wetDn), vz = Math.max(0, h.sample(h.vz, s.x, s.z - s.r - 1));
    const rm = s.r * CS, force = (head * (wetUp + wetDn) * 0.5 * 9.81 + 0.5 * vz * vz * wetUp) * 2 * rm; // 물기둥 압력 + 물살
    const sub = Math.min(1, (wetUp + wetDn) / (4 * s.hy)), weight = 1.65 * (4 / 3) * rm * rm * s.hy * 2 * 9.81 * (1 - 0.38 * sub) * (s.on >= 0 ? 0.7 : 1); // (돌 밀도-물) 환산
    let hold = 0.62 * weight;
    for (const o of stones) { if (o === s || o.held || o.z <= s.z) continue; const d = Math.hypot(o.x - s.x, o.z - s.z); if (d < (s.r + o.r) * 0.95 && Math.abs(o.x - s.x) < o.r + s.r * 0.5) hold += 0.5 * 0.62 * o._w; }
    if (s.z + s.r > H - 8) hold = 1e9; // 화면 아래 끝에서는 멈춘다
    s._w = weight; s.strain = hold > 0 ? force / hold : 0;
    if (force > hold) { s.vz = Math.min(0.16, s.vz + 0.4 * dt); } else s.vz = Math.max(0, s.vz - 1.2 * dt);
    if (s.vz > 0.002) { const nz = s.z + s.vz * dt / CS; let blocked = false;
      for (const o of stones) { if (o === s || o.held) continue; const d = Math.hypot(o.x - s.x, o.z - nz); if (o.z > s.z && d < (s.r + o.r) * 0.84) { blocked = true; s.x += Math.sign(s.x - o.x || 1) * 0.6 * dt * 10; } }
      if (!blocked) { s.z = nz; movedAny = true; if (s.on >= 0) { s.on = -1; s.yBase = -0.3 * s.hy; } } else s.vz *= 0.5; }
  }
  return movedAny;
}
// 웅덩이 깊이: 좁은 목 바로 위쪽 물길 가운데의 평균 물 깊이
export function poolDepth(h) { const zc = Math.round((NARROW - 0.34 + HZ) / CS); let s = 0, n = 0; for (let z = zc - 10; z <= zc + 10; z++) for (let x = W / 2 - 10; x <= W / 2 + 10; x++) { s += h.D[z * W + x]; n++; } return s / n; }
export const GAUGE = { gx: W / 2, gz: Math.round((NARROW - 0.34 + HZ) / CS) };
