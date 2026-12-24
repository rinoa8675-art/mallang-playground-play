// 격자 물·모래 물리. 렌더링과 무관한 순수 계산(노드에서 그대로 시험한다).
// 물: 가상 관(virtual pipes) 얕은 물 모델. 모래: 물살 침식·퇴적 + 안식각 무너짐 + 다짐.
// 좌표: x = 가로 칸, z = 세로 칸(z=0 이 바다·상류 쪽). 높이 단위는 미터.
export class Hydro {
  constructor(W, H, cs, opt = {}) {
    this.W = W; this.H = H; this.cs = cs; const n = this.n = W * H;
    const f = () => new Float32Array(n);
    this.B = f();   // 모래 윗면 높이
    this.R = f();   // 파낼 수 없는 바닥(암반) 높이. 항상 B >= R
    this.S = f();   // 돌처럼 얹힌 단단한 물체의 추가 높이
    this.T = f();   // 물이 보는 지면 = B + S
    this.D = f();   // 물 깊이
    this.fL = f(); this.fR = f(); this.fU = f(); this.fD = f(); // 이웃으로 나가는 유량(U: z-1, D: z+1)
    this.vx = f(); this.vz = f();
    this.C = f();   // 다짐 0..1
    this.Wt = f();  // 젖음 0..1 (천천히 마름)
    this.Sh = f();  // 물막 광택 0..1 (빨리 사라짐)
    this.Sed = f(); // 떠 있는 모래(높이 환산)
    this.Fo = f();  // 거품
    this.Sk = f();  // 물가에 닿아 흠뻑 젖은 정도 0..1
    this.Wp = new Uint8Array(n); // 바로 전에 물에 덮여 있었나(물끝 거품용)
    this.t1 = f(); this.t2 = f();
    this.P = Object.assign({
      g: 9.81, A: 0.7,          // 관 단면 계수(작을수록 물이 느리고 안정)
      fr: 0.25, thin: 0.03,     // 마찰: 기본, 얇은 물막 추가
      vmax: 2.2,
      erode: true, Kc: 0.02, Ks: 5.0, Kd: 2.5, Kb: 0.06, hard: 0.94,   // 침식: 운반 능력, 깎는 속도, 쌓이는 속도, 다짐의 보호율
      slump: true, talDry: 0.62, talDamp: 1.0, talWet: 0.42, talSoak: 0.5, talC_dry: 1.9, talC_damp: 2.0, talC_wet: 1.55,
      infil: 0.0016, dry: 1 / 28, sheen: 1 / 2.6, foamTau: 3.2, foamV: 0.16, foamK: 2.4, foamFront: true,
      waterTable: -1e9,         // 이 높이 아래 모래는 늘 젖어 있고 물이 스며들지 않는다
    }, opt);
    this.sea = null;    // { rows, level } z=0 쪽 수위 고정 경계
    this.inflow = null; // { z, x0, x1, q } 칸마다 초당 더해지는 물 깊이
    this.sinkRows = 0;  // z=H-1 쪽으로 빠져나가는 경계
    this.time = 0; this.frame = 0; this.zA = 0; this.zB = H - 1; this.sA = 0; this.sB = H - 1; this.tA = H; this.tB = -1; this.touch = 0;
  }
  idx(x, z) { return z * this.W + x; }
  refreshT() { const { T, B, S, n } = this; for (let i = 0; i < n; i++) T[i] = B[i] + S[i]; }

  step(dt) {
    this.refreshT(); this._range();
    this._flux(dt); this._depth(dt);
    if (this.P.erode) this._erode(dt);
    if (this.P.slump) { this._slump(0); this._slump(1); if (this.frame & 1) this._slumpDiag(); }
    this._surface(dt);
    this.time += dt; this.frame++;
  }
  // 물이 있는 행 범위(zA..zB)와 모래가 움직일 수 있는 행 범위(sA..sB)만 계산한다
  _range() {
    const { W, H, D } = this; let a = H, b = -1;
    for (let z = 0; z < H; z++) { const o = z * W; let wet = false; for (let x = 0; x < W; x += 2) if (D[o + x] > 0) { wet = true; break; } if (wet) { if (z < a) a = z; b = z; } }
    if (this.inflow) { a = Math.min(a, this.inflow.z0); b = Math.max(b, this.inflow.z1); }
    if (this.sea) { a = 0; b = Math.max(b, this.sea.rows); }
    this.zA = Math.max(0, a - 2); this.zB = Math.min(H - 1, b + 3);
    if (this.touch > 0) this.touch--; else { this.tA = H; this.tB = -1; }
    this.sA = Math.max(0, Math.min(this.zA, this.tA - 3)); this.sB = Math.min(H - 1, Math.max(this.zB, this.tB + 3));
    if (b < 0 && this.tB < 0) { this.sA = 1; this.sB = 0; }
  }
  _touch(z0, z1) { this.tA = Math.min(this.tA ?? this.H, z0 | 0); this.tB = Math.max(this.tB ?? -1, Math.ceil(z1)); this.touch = 240; }
  slumpAll(n = 60) { this.tA = 0; this.tB = this.H - 1; this.touch = n; }

  _flux(dt) {
    const { W, H, T, D, fL, fR, fU, fD, P } = this, l = this.cs, k = dt * P.A * P.g * l, cell = l * l / dt;
    for (let z = this.zA; z <= this.zB; z++) for (let x = 0, i = z * W; x < W; x++, i++) {
      const d = D[i];
      if (d < 1e-6) { fL[i] = fR[i] = fU[i] = fD[i] = 0; continue; }
      const h = T[i] + d, damp = 1 / (1 + dt * (P.fr + P.thin / (d + 0.002)));
      let a = x > 0 ? fL[i] * damp + k * (h - T[i - 1] - D[i - 1]) : 0;
      let b = x < W - 1 ? fR[i] * damp + k * (h - T[i + 1] - D[i + 1]) : 0;
      let c = z > 0 ? fU[i] * damp + k * (h - T[i - W] - D[i - W]) : 0;
      let e = z < H - 1 ? fD[i] * damp + k * (h - T[i + W] - D[i + W]) : 0;
      if (a < 0) a = 0; if (b < 0) b = 0; if (c < 0) c = 0; if (e < 0) e = 0;
      const sum = a + b + c + e;
      if (sum > 0) { const lim = d * cell / sum; if (lim < 1) { a *= lim; b *= lim; c *= lim; e *= lim; } }
      fL[i] = a; fR[i] = b; fU[i] = c; fD[i] = e;
    }
  }

  _depth(dt) {
    const { W, H, D, fL, fR, fU, fD, vx, vz, P, T } = this, l = this.cs, inv = dt / (l * l), vm = P.vmax;
    for (let z = this.zA; z <= this.zB; z++) for (let x = 0, i = z * W; x < W; x++, i++) {
      const inL = x > 0 ? fR[i - 1] : 0, inR = x < W - 1 ? fL[i + 1] : 0, inU = z > 0 ? fD[i - W] : 0, inD = z < H - 1 ? fU[i + W] : 0;
      const d0 = D[i]; let d1 = d0 + (inL + inR + inU + inD - fL[i] - fR[i] - fU[i] - fD[i]) * inv;
      if (d1 < 0) d1 = 0;
      const da = 0.5 * (d0 + d1);
      if (da > 2e-4) {
        let ux = (inL - fL[i] + fR[i] - inR) / (2 * l * da), uz = (inU - fU[i] + fD[i] - inD) / (2 * l * da);
        const s = Math.sqrt(ux * ux + uz * uz); if (s > vm) { ux *= vm / s; uz *= vm / s; }
        vx[i] = ux; vz[i] = uz;
      } else { vx[i] = 0; vz[i] = 0; }
      D[i] = d1;
    }
    if (this.sea) { const lv = this.sea.level, rows = this.sea.rows, push = this.sea.push || 0; for (let i = 0; i < rows * W; i++) D[i] = Math.max(0, lv - T[i]);
      if (push > 0) for (let x = 0, i = (rows - 1) * W; x < W; x++, i++) fD[i] = Math.max(fD[i], push * D[i] * l); }
    if (this.inflow) { const q = this.inflow, add = q.q * dt; for (let z = q.z0; z <= q.z1; z++) for (let x = q.x0; x <= q.x1; x++) D[z * W + x] += add; }
    for (let r = 0; r < this.sinkRows; r++) { const z = H - 1 - r; for (let x = 0, i = z * W; x < W; x++, i++) D[i] *= 0.82; }
  }

  // 물살이 모래를 들어 올리고(침식) 느려지면 내려놓는다(퇴적). 다진 모래는 잘 안 깎인다.
  _erode(dt) {
    const { W, H, n, B, R, D, vx, vz, C, Sed, t1, P } = this, l = this.cs;
    for (let i = this.zA * W, iE = (this.zB + 1) * W; i < iE; i++) {
      const d = D[i];
      if (d < 4e-4) { if (Sed[i] > 0) { B[i] += Sed[i]; Sed[i] = 0; } continue; }
      const sp = Math.sqrt(vx[i] * vx[i] + vz[i] * vz[i]);
      if (sp > 0.04) { const top = B[i] + this.S[i] + d, kb = P.Kb * sp * dt;
        for (let q = 0; q < 4; q++) { const j = q === 0 ? i - 1 : q === 1 ? i + 1 : q === 2 ? i - W : i + W; if (j < 0 || j >= n || this.S[j] > 0) continue;
          const over = B[j] - top; if (over <= 0) continue;
          const cj = 1 - C[j]; let e = kb * (0.02 + 0.98 * cj * Math.sqrt(cj)) * Math.min(1, over / 0.01); const room = B[j] - R[j]; if (e > room) e = room; if (e > over) e = over; if (e > 0) { B[j] -= e; Sed[i] += e; } } }
      const cap = P.Kc * sp * sp * Math.min(1, d / 0.02);
      const s = Sed[i];
      if (s < cap) {
        const ci = 1 - C[i]; let e = P.Ks * dt * (cap - s) * (0.02 + 0.98 * ci * Math.sqrt(ci));
        const room = B[i] - R[i]; if (e > room) e = room; if (e > 0) { B[i] -= e; Sed[i] = s + e; }
      } else {
        const dep = Math.min(s, P.Kd * dt * (s - cap));
        B[i] += dep; Sed[i] = s - dep; C[i] *= 0.012 / (0.012 + dep);
      }
    }
    this._advect(Sed, t1, dt);
  }

  _advect(F, tmp, dt) { // 반-라그랑주 이류
    const { W, H, vx, vz, D } = this, k = dt / this.cs;
    for (let z = this.zA; z <= this.zB; z++) for (let x = 0, i = z * W; x < W; x++, i++) {
      if (D[i] < 4e-4) { tmp[i] = F[i]; continue; }
      let sx = x - vx[i] * k, sz = z - vz[i] * k;
      if (sx < 0) sx = 0; else if (sx > W - 1.001) sx = W - 1.001; if (sz < 0) sz = 0; else if (sz > H - 1.001) sz = H - 1.001;
      const x0 = sx | 0, z0 = sz | 0, ax = sx - x0, az = sz - z0, j = z0 * W + x0;
      tmp[i] = (F[j] * (1 - ax) + F[j + 1] * ax) * (1 - az) + (F[j + W] * (1 - ax) + F[j + W + 1] * ax) * az;
    }
    const o = this.zA * W, e = (this.zB + 1) * W; F.set(tmp.subarray(o, e), o);
  }

  _talus(i) { // 그 칸의 모래가 버티는 최대 기울기
    const P = this.P, c = this.C[i];
    if (this.D[i] > 0.003) return P.talWet + P.talC_wet * c * c;
    const w = this.Wt[i];
    const dry = P.talDry + P.talC_dry * c, damp = P.talDamp + P.talC_damp * c;
    const t = w < 0.12 ? dry : w > 0.3 ? damp : dry + (damp - dry) * (w - 0.12) / 0.18;
    const k = this.Sk[i]; return k > 0 ? t + (P.talSoak + P.talC_wet * c * c - t) * k : t;
  }
  _move(i, j, lim) { // i가 j보다 높아 한계 기울기를 넘으면 모래를 옮긴다
    const { B, R, S, C, Wt } = this;
    const diff = (B[i] + S[i]) - (B[j] + S[j]) - lim; if (diff <= 0) return;
    let m = 0.24 * diff; const room = B[i] - R[i]; if (m > room) m = room; if (m <= 1e-7) return;
    B[i] -= m; B[j] += m;
    const k = m / (m + 0.02); C[j] += (C[i] * 0.55 - C[j]) * k; Wt[j] += (Wt[i] - Wt[j]) * k;
  }
  _slump(axis) {
    const { W, H, B, S } = this, l = this.cs, st = axis ? W : 1, xe = axis ? W : W - 1, ze = Math.min(axis ? H - 1 : H, this.sB + 1);
    for (let z = this.sA; z < ze; z++) for (let x = 0, i = z * W; x < xe; x++, i++) {
      const j = i + st, hi = B[i] + S[i], hj = B[j] + S[j];
      if (hi > hj) { if (hi - hj > 0.2 * l) this._move(i, j, this._talus(i) * l); }
      else if (hj - hi > 0.2 * l) this._move(j, i, this._talus(j) * l);
    }
  }
  _slumpDiag() {
    const { W, H, B, S } = this, l = this.cs * 1.4142;
    for (let z = this.sA, ze = Math.min(H - 1, this.sB + 1); z < ze; z++) for (let x = 0, i = z * W; x < W - 1; x++, i++) {
      let a = i, b = i + W + 1;
      for (let k = 0; k < 2; k++) {
        const ha = B[a] + S[a], hb = B[b] + S[b];
        if (ha > hb) this._move(a, b, this._talus(a) * l); else this._move(b, a, this._talus(b) * l);
        a = i + 1; b = i + W;
      }
    }
  }

  _surface(dt) { // 젖음·광택·거품·스며듦
    const { W, H, n, B, D, Wt, Sh, Fo, Sk, Wp, C, vx, vz, P, t2 } = this, l = this.cs;
    const dry = dt * P.dry, sh = dt * P.sheen, fd = Math.exp(-dt / P.foamTau), wt = P.waterTable;
    const slow = (this.frame & 3) === 0;
    for (let z = 0; z < H; z++) {
      if (z < this.zA || z > this.zB) { if (slow) for (let x = 0, i = z * W; x < W; x++, i++) { if (Wt[i] > 0) Wt[i] = Math.max(B[i] < wt + 0.015 ? 0.85 : 0, Wt[i] - dry * 4); if (Sh[i] > 0) Sh[i] = Math.max(0, Sh[i] - sh * 4); if (Sk[i] > 0) Sk[i] = Math.max(0, Sk[i] - dt * 1.6); Fo[i] = 0; } continue; }
      for (let x = 0, i = z * W; x < W; x++, i++) {
      const d = D[i];
      if (d > 0.0015) {
        const sp = Math.sqrt(vx[i] * vx[i] + vz[i] * vz[i]);
        if (!Wp[i]) { Wp[i] = 1; if (sp > 0.05 && P.foamFront) Fo[i] = Math.max(Fo[i], 1.25); } // 밀려오는 물끝
        Wt[i] = 1; Sh[i] = 1; Sk[i] = 1;
        let add = 0;
        if (sp > P.foamV && d < 0.06) add += (sp - P.foamV) * P.foamK;
        if (x > 0 && x < W - 1 && z > 0 && z < H - 1) {
          const div = (vx[i + 1] - vx[i - 1] + vz[i + W] - vz[i - W]) / (2 * l);
          if (div < -4) add += (-div - 4) * 0.06;
        }
        Fo[i] = Math.min(1.4, Fo[i] * fd + add * dt);
        if (B[i] > wt) { const inf = P.infil * dt * (1 - 0.75 * C[i]); D[i] = d > inf ? d - inf : 0; }
      } else {
        if (d > 0 && B[i] > wt) { const inf = P.infil * dt * 3; D[i] = d > inf ? d - inf : 0; }
        let near = 0; const lvl = B[i] - 0.04;
        if (x > 0 && D[i - 1] > 0.004 && B[i - 1] + D[i - 1] > lvl) near = 1; else if (x < W - 1 && D[i + 1] > 0.004 && B[i + 1] + D[i + 1] > lvl) near = 1;
        else if (z > 0 && D[i - W] > 0.004 && B[i - W] + D[i - W] > lvl) near = 1; else if (z < H - 1 && D[i + W] > 0.004 && B[i + W] + D[i + W] > lvl) near = 1;
        if (near) { Sk[i] = Math.min(1, Sk[i] + dt * 3); Wt[i] = 1; } else if (Sk[i] > 0) Sk[i] = Math.max(0, Sk[i] - dt * 0.4);
        const floor = B[i] < wt + 0.015 ? 0.85 : 0;
        Wp[i] = 0; Wt[i] = Math.max(floor, Wt[i] - dry); Sh[i] = Math.max(B[i] < wt ? 0.6 : 0, Sh[i] - sh); Fo[i] *= fd * fd;
      }
      }
    }
    this._advect(Fo, t2, dt);
  }

  // ───── 손과 삽 ─────
  // 엄지로 밀기: 손 밑의 모래를 깎아 진행 방향 앞에 쌓는다(부피 보존). 좌표는 칸 단위.
  plow(x, z, dx, dz, r, depth) {
    const len = Math.hypot(dx, dz); if (len < 1e-4) return 0;
    const { W, H, B, R, C, Wt } = this, ux = dx / len, uz = dz / len;
    const x0 = Math.max(1, Math.floor(x - r)), x1 = Math.min(W - 2, Math.ceil(x + r)), z0 = Math.max(1, Math.floor(z - r)), z1 = Math.min(H - 2, Math.ceil(z + r));
    let vol = 0, cAvg = 0;
    const rate = Math.min(1, len / r) * 0.9;
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
      const q = ((i - x) ** 2 + (j - z) ** 2) / (r * r); if (q >= 1) continue;
      const k = j * W + i, fall = (1 - q) * (1 - q);
      let take = depth * fall * rate * (1 - 0.6 * C[k]); const room = B[k] - R[k]; if (take > room) take = room; if (take <= 0) continue;
      B[k] -= take; vol += take; cAvg += take * C[k]; Wt[k] = Math.max(Wt[k], 0.42); // 파면 속의 축축한 모래가 드러난다
    }
    this._touch(z0 - r, z1 + r * 2);
    if (vol <= 0) return 0;
    this._pile(x + ux * r * 1.25, z + uz * r * 1.25, r * 0.95, vol, (cAvg / vol) * 0.5, 0.42);
    return vol;
  }
  _pile(x, z, r, vol, c, wet) { // 부피 vol(칸·높이)만큼 봉긋하게 쌓는다
    const { W, H, B, C, Wt } = this;
    const x0 = Math.max(1, Math.floor(x - r)), x1 = Math.min(W - 2, Math.ceil(x + r)), z0 = Math.max(1, Math.floor(z - r)), z1 = Math.min(H - 2, Math.ceil(z + r));
    let wsum = 0; this._touch(z0, z1);
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) { const q = ((i - x) ** 2 + (j - z) ** 2) / (r * r); if (q < 1) wsum += (1 - q) * (1 - q); }
    if (wsum <= 0) return;
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
      const q = ((i - x) ** 2 + (j - z) ** 2) / (r * r); if (q >= 1) continue;
      const k = j * W + i, a = vol * (1 - q) * (1 - q) / wsum, m = a / (a + 0.015);
      B[k] += a; C[k] += (c - C[k]) * m; Wt[k] += (wet - Wt[k]) * m;
    }
  }
  // 꾹꾹 누르기: 다져지고 살짝 내려앉는다. 젖은 모래가 더 잘 다져진다.
  pack(x, z, r, amount) {
    const { W, H, B, R, C, Wt } = this;
    const x0 = Math.max(1, Math.floor(x - r)), x1 = Math.min(W - 2, Math.ceil(x + r)), z0 = Math.max(1, Math.floor(z - r)), z1 = Math.min(H - 2, Math.ceil(z + r));
    let gain = 0; this._touch(z0, z1);
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
      const q = ((i - x) ** 2 + (j - z) ** 2) / (r * r); if (q >= 1) continue;
      const k = j * W + i, fall = 1 - q * q, c0 = C[k];
      const c1 = Math.min(1, c0 + amount * fall * (0.6 + 0.4 * Wt[k]));
      const sink = Math.min(B[k] - R[k], (c1 - c0) * 0.01);
      B[k] -= sink; C[k] = c1; gain += c1 - c0;
    }
    return gain;
  }
  // 삽으로 퍼내기: 퍼낸 부피를 돌려준다. dump 로 다른 곳에 쏟는다.
  scoop(x, z, r, depth) {
    const { W, H, B, R, C, Wt } = this;
    const x0 = Math.max(1, Math.floor(x - r)), x1 = Math.min(W - 2, Math.ceil(x + r)), z0 = Math.max(1, Math.floor(z - r)), z1 = Math.min(H - 2, Math.ceil(z + r));
    let vol = 0; this._touch(z0, z1);
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
      const q = ((i - x) ** 2 + (j - z) ** 2) / (r * r); if (q >= 1) continue;
      const k = j * W + i; let take = depth * (1 - q); const room = B[k] - R[k]; if (take > room) take = room; if (take <= 0) continue;
      B[k] -= take; vol += take; Wt[k] = Math.max(Wt[k], 0.5); C[k] *= 0.8;
    }
    return vol;
  }
  dump(x, z, r, vol) { this._pile(x, z, r, vol, 0.08, 0.5); }

  // 도움 함수
  sample(F, x, z) {
    const { W, H } = this; if (x < 0) x = 0; else if (x > W - 1.001) x = W - 1.001; if (z < 0) z = 0; else if (z > H - 1.001) z = H - 1.001;
    const x0 = x | 0, z0 = z | 0, ax = x - x0, az = z - z0, j = z0 * W + x0;
    return (F[j] * (1 - ax) + F[j + 1] * ax) * (1 - az) + (F[j + W] * (1 - ax) + F[j + W + 1] * ax) * az;
  }
  volume(F, x0, z0, x1, z1) { let s = 0; for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) s += F[z * this.W + x]; return s; }
}
