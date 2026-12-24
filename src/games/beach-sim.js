// 해변의 규칙(순수 계산): 지형, 모래성, 파도, 배어 나오는 물. 화면 없이 시험할 수 있다.
import { Hydro } from '../core/hydro.js';
export const W = 112, H = 176, CS = 0.0125, HX = (W - 1) * CS / 2, HZ = (H - 1) * CS / 2;
// 손대지 않은 해변의 높이(미터). 바다(z-)에서 뭍(z+)으로 오른다.
const sst = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// 양옆은 모래가 높아 물이 가운데로 모인다(화면 밖으로 돌아 들어오지 않게).
export const ridge = (x, z) => 0.22 * sst(0.34, 0.54, Math.abs(x) + 0.02 * Math.sin(z * 3.0) + 0.012 * Math.sin(z * 11.0)) * sst(-1.05, -0.5, z);
export const base = (x, z) => -0.066 + 0.115 * (z + HZ) + 0.006 * Math.sin(x * 4.1 + z * 1.3) + 0.004 * Math.sin(x * 9.7 - z * 6.1 + 1.0) + 0.0025 * Math.sin(z * 21.0 + x * 3.0) + ridge(x, z);
export const CASTLE = { gx: 56, gz: 104, r: 17 };

export function setupBeach(h) {
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) { const i = z * W + x, xw = -HX + x * CS, zw = -HZ + z * CS, b = base(xw, zw); h.B[i] = b; h.R[i] = b - 0.13; h.C[i] = 0.32; h.Wt[i] = 0;
    if (ridge(xw, zw) > 0.012) { h.C[i] = 1; h.R[i] = b - 0.004; } } // 양옆 둔덕은 단단해서 무너지지도 파이지도 않는다
  // 모래성: 받침, 가운데 탑, 모서리 탑 넷, 이어 주는 담
  const { gx, gz } = CASTLE, cyl = (d, r, e = 1.2) => Math.max(0, Math.min(1, (r - d) / e));
  for (let z = gz - 20; z <= gz + 20; z++) for (let x = gx - 20; x <= gx + 20; x++) {
    const i = z * W + x, dx = x - gx, dz = z - gz, d = Math.hypot(dx, dz);
    let a = 0.016 * cyl(d, 15, 3);
    const up = (v, c) => { if (c > 0) a = Math.max(a, 0.016 + v * c); };
    up(0.085, cyl(d, 6.2));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) up(0.062, cyl(Math.hypot(dx - sx * 9.5, dz - sz * 9.5), 3.3));
    const ring = Math.max(Math.abs(dx), Math.abs(dz)); if (ring > 8.2 && ring < 10.8 && !(Math.abs(dx) < 2.2 && dz < 0)) a = Math.max(a, 0.016 + 0.034 * Math.min(1, Math.min(ring - 8.2, 10.8 - ring) / 0.9));
    if (a > 0) { h.B[i] += a; h.C[i] = 0.22; h.Wt[i] = 0.5; }
  }
  h.sea = { rows: 3, level: -0.04, push: 0 }; h.P.waterTable = -0.05;
  h.refreshT(); h.slumpAll(40); for (let k = 0; k < 40; k++) { h._range(); h._slump(0); h._slump(1); h._slumpDiag(); } h.touch = 0;
  h.castle0 = castleVolume(h); h.base0 = h.B.slice();
  return h;
}
export function castleVolume(h) { const { gx, gz, r } = CASTLE; let s = 0; for (let z = gz - r; z <= gz + r; z++) for (let x = gx - r; x <= gx + r; x++) { const i = z * W + x; s += Math.max(0, h.B[i] - base(-HX + x * CS, -HZ + z * CS) - 0.03); } return s; }
// 파도: 밀물 높이 위에 주기적으로 밀려왔다 빠진다. 여섯 번째마다 큰 파도.
// 한 판 = 밀물 한 번(약 3분). 물이 차올랐다가 빠지기 시작하면 끝. 날이 갈수록 밀물이 높고 파도가 크다.
export const TIDE_END = 172;
export class Surf {
  constructor(day = 1) { let a = (day * 7919 + 13) >>> 0; this.rnd = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    this.day = day; this.t = 0; this.tw = 3.2; this.n = 0; this.peak = Math.min(0.09, 0.036 + 0.006 * (day - 1)); this._next(); }
  _next() { const every = this.day >= 3 ? 5 : 6; this.P = 4.6 + this.rnd() * 1.2; this.big = (this.n % every) === every - 1; this.A = (0.036 + this.rnd() * 0.012) * (this.big ? 1.42 : 1) * (1 + 0.05 * Math.min(8, this.day - 1)); }
  tide() { const up = sst(0, 115, this.t), dn = sst(140, 190, this.t); return -0.03 + (this.peak + 0.03) * (up - 0.6 * dn); }
  get progress() { return Math.min(1, this.t / TIDE_END); }
  step(dt, h) {
    this.t += dt; this.tw += dt; let newWave = false;
    if (this.tw >= this.P) { this.tw -= this.P; this.n++; this._next(); newWave = true; }
    const p = this.tw / this.P; let s;
    if (p < 0.17) s = Math.sin(p / 0.17 * Math.PI / 2) ** 2; else if (p < 0.7) s = Math.cos((p - 0.17) / 0.53 * Math.PI / 2) ** 2; else s = -0.22 * Math.sin((p - 0.7) / 0.3 * Math.PI);
    const tide = this.tide(); h.sea.level = tide + this.A * s; h.sea.push = p < 0.2 ? 1.0 * (this.A / 0.042) : 0; h.P.waterTable = tide - 0.012;
    this.surge = p < 0.3 ? 1 - p / 0.3 : 0; this.phase = p;
    return newWave;
  }
}
export function seep(h, tide, dt) { // 물가 근처를 깊이 파면 밑에서 물이 배어 나온다
  const lv = tide - 0.006; for (let i = 3 * W; i < h.n; i++) { const need = lv - h.B[i] - h.D[i]; if (need > 0.0005) h.D[i] += Math.min(need, 0.012 * dt); }
}

export const newBeach = () => setupBeach(new Hydro(W, H, CS, { Kc: 0.024, Kb: 0.09, fr: 0.18, thin: 0.02 }));
