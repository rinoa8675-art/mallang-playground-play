// 훈수 씨름: AI 말랑이 둘이 서로 밀어낸다. 성격(공격성·돌진 거리·옆걸음·가운데 지키기·참을성)이 몸짓을 정하고, 훈수는 그 성격을 밀어 준 뒤 가상 대련으로 다듬는다.
export const RING = 2.5, RAD = 0.42, KEYS = ['aggr', 'range', 'side', 'center', 'patience'];
const clamp01 = v => Math.max(0, Math.min(1, v));
export const mkRnd = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
export const newTheta = rnd => ({ aggr: 0.3 + rnd() * 0.4, range: 0.3 + rnd() * 0.4, side: rnd() * 0.5, center: 0.2 + rnd() * 0.4, patience: rnd() * 0.5 });
export const ADVICE = [
  { id: 'rush', label: '먼저 들이받아', key: 'aggr', d: 0.3 }, { id: 'wait', label: '기다렸다 피해', key: 'patience', d: 0.35 }, { id: 'circle', label: '옆으로 돌아', key: 'side', d: 0.35 },
  { id: 'hold', label: '가운데를 지켜', key: 'center', d: 0.35 }, { id: 'far', label: '멀리서부터 달려', key: 'range', d: 0.3 } ];
export class Sim {
  constructor(tA, tB, rnd) { this.th = [tA, tB]; this.rnd = rnd; this.t = 0; this.winner = -1; this.hit = 0; this.p = [{ x: -1.0, z: 0, vx: 0, vz: 0, cd: 0.6, dash: 0 }, { x: 1.0, z: 0, vx: 0, vz: 0, cd: 0.8, dash: 0 }]; }
  step(dt) { if (this.winner >= 0) return; const { p, th, rnd } = this; this.t += dt; this.hit = Math.max(0, this.hit - dt);
    for (let i = 0; i < 2; i++) { const a = p[i], b = p[1 - i], T = th[i]; let dx = b.x - a.x, dz = b.z - a.z; const dist = Math.hypot(dx, dz) || 1e-3; dx /= dist; dz /= dist;
      const s = Math.sin(this.t * 1.7 + i * 2.1) >= 0 ? 1 : -1, px = -dz * s, pz = dx * s, r = Math.hypot(a.x, a.z) || 1e-3, edge = RING - r, back = clamp01((1.1 - edge) / 1.1) * 1.8 * T.center;
      let wx = dx * (0.5 + 0.9 * T.aggr) + px * T.side * 0.9 - a.x / r * back, wz = dz * (0.5 + 0.9 * T.aggr) + pz * T.side * 0.9 - a.z / r * back; const wl = Math.hypot(wx, wz) || 1; a.vx += wx / wl * 5.5 * dt; a.vz += wz / wl * 5.5 * dt;
      a.cd -= dt; a.dash = Math.max(0, a.dash - dt);
      if (a.cd <= 0) { if (b.dash > 0.05 && dist < 1.9 && rnd() < T.patience * 0.85) { a.vx += px * 5.2; a.vz += pz * 5.2; a.cd = 1.3; } // 달려드는 걸 보고 옆으로 피한다
        else if (dist < 0.9 + 1.7 * T.range && rnd() < (0.25 + 1.3 * T.aggr) * dt) { a.vx += dx * 5.4; a.vz += dz * 5.4; a.dash = 0.28; a.cd = 1.15; } }
      const f = Math.max(0, 1 - 2.3 * dt); a.vx *= f; a.vz *= f; }
    for (const a of p) { a.x += a.vx * dt; a.z += a.vz * dt; }
    const a = p[0], b = p[1]; let nx = b.x - a.x, nz = b.z - a.z; const d = Math.hypot(nx, nz) || 1e-3;
    if (d < RAD * 2) { nx /= d; nz /= d; const ma = 1 + 1.3 * (a.dash > 0), mb = 1 + 1.3 * (b.dash > 0), ov = RAD * 2 - d; a.x -= nx * ov * mb / (ma + mb); a.z -= nz * ov * mb / (ma + mb); b.x += nx * ov * ma / (ma + mb); b.z += nz * ov * ma / (ma + mb);
      const rv = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz; if (rv < 0) { const j = -(1.35) * rv / (1 / ma + 1 / mb); a.vx -= j / ma * nx; a.vz -= j / ma * nz; b.vx += j / mb * nx; b.vz += j / mb * nz; this.hit = 0.2; this.hitPow = Math.min(1, -rv / 5); } }
    const o0 = Math.hypot(a.x, a.z) > RING + 0.12, o1 = Math.hypot(b.x, b.z) > RING + 0.12; if (o0 || o1) this.winner = o0 && o1 ? (Math.hypot(a.x, a.z) > Math.hypot(b.x, b.z) ? 1 : 0) : o0 ? 1 : 0; else if (this.t > 14) this.winner = Math.hypot(a.x, a.z) < Math.hypot(b.x, b.z) ? 0 : 1; }
}
export function bout(tA, tB, rnd) { const s = new Sim(tA, tB, rnd); while (s.winner < 0) s.step(1 / 30); return s.winner; }
export function winrate(tA, tB, seed, n = 60) { const rnd = mkRnd(seed); let w = 0; for (let i = 0; i < n; i++) if (bout(tA, tB, rnd) === 0) w++; return w / n; }
// 훈수 한 마디: 그 성격을 밀어 주고, 가상 대련을 하며 나머지를 조금씩 바꿔 더 잘 이기는 쪽을 남긴다
export function coach(theta, rival, advice, seed = 1) { const rnd = mkRnd(seed * 977 + 5), before = winrate(theta, rival, seed + 1); let best = { ...theta }; best[advice.key] = clamp01(best[advice.key] + advice.d); if (advice.id === 'wait') best.aggr = clamp01(best.aggr - 0.1); const floor = best[advice.key]; let bw = winrate(best, rival, seed + 1), bouts = 120;
  for (let k = 0; k < 14; k++) { const c = { ...best }; for (const key of KEYS) c[key] = clamp01(c[key] + (rnd() - 0.5) * 0.24); c[advice.key] = Math.max(floor, c[advice.key]); const w = winrate(c, rival, seed + 1); bouts += 60; if (w > bw) { best = c; bw = w; } }
  return { theta: best, before, after: bw, bouts }; }
export function rivalOf(rank) { const rnd = mkRnd(rank * 131 + 7); let t = newTheta(rnd); const base = newTheta(mkRnd(3)); for (let k = 0; k < Math.min(10, rank - 1); k++) { const c = { ...t }; for (const key of KEYS) c[key] = clamp01(c[key] + (rnd() - 0.5) * 0.3); if (winrate(c, base, rank * 17 + k, 16) > winrate(t, base, rank * 17 + k, 16)) t = c; } return t; }
// 상대의 버릇을 한 줄로 알려 준다(어떤 훈수가 먹힐지 가늠하게)
export function describe(t) { const top = KEYS.map(k => [t[k], k]).sort((a, b) => b[0] - a[0])[0][1]; return { aggr: '성급하게 들이받는 편', range: '멀리서부터 달려오는 편', side: '빙글빙글 도는 편', center: '가운데를 잘 안 내주는 편', patience: '기다렸다가 피하는 편' }[top]; }
