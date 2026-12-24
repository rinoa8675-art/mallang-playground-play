// 술래 AI: 내가 숨는 버릇(자주 가는 곳, 직전 자리 다음에 가는 곳, 들킨 뒤의 습관)을 세어 다음 자리를 점친다.
export const SPOTS = 6, LOOKS = 2;
export const newModel = () => ({ freq: new Array(SPOTS).fill(0), trans: Array.from({ length: SPOTS }, () => new Array(SPOTS).fill(0)), stay: [0, 0], move: [0, 0], n: 0, hit: 1 / 3 });
export function predict(m, prev, wasFound) { // 자리마다 숨을 확률
  const p = new Array(SPOTS).fill(0); let sum = 0;
  for (let s = 0; s < SPOTS; s++) { let v = 1 + 1.6 * m.freq[s]; if (prev >= 0) { v *= 1 + 2.4 * m.trans[prev][s]; const k = wasFound ? 1 : 0, st = m.stay[k] + 0.5, mv = m.move[k] + 2.5; v *= s === prev ? st / (st + mv) * SPOTS : mv / (st + mv) * SPOTS / (SPOTS - 1); } p[s] = v; sum += v; }
  return p.map(v => v / sum);
}
export function choose(p, rnd = Math.random) { // 확률 높은 두 곳을 고르되 가끔 변덕을 부린다
  const w = p.map(v => Math.pow(v, 2.2)), picks = [];
  for (let k = 0; k < LOOKS; k++) { let sum = 0; for (let s = 0; s < SPOTS; s++) if (!picks.includes(s)) sum += w[s]; let r = rnd() * sum, pick = -1; for (let s = 0; s < SPOTS; s++) { if (picks.includes(s)) continue; r -= w[s]; pick = s; if (r <= 0) break; } picks.push(pick); }
  return picks;
}
export function learn(m, prev, wasFound, spot, found) { // 한 판 끝난 뒤 배운다(오래된 기억은 조금씩 옅어진다)
  for (let s = 0; s < SPOTS; s++) m.freq[s] *= 0.9; m.freq[spot] += 1;
  if (prev >= 0) { for (let s = 0; s < SPOTS; s++) m.trans[prev][s] *= 0.85; m.trans[prev][spot] += 1; const k = wasFound ? 1 : 0; m.stay[k] *= 0.92; m.move[k] *= 0.92; if (spot === prev) m.stay[k] += 1; else m.move[k] += 1; }
  m.n++; m.hit += ((found ? 1 : 0) - m.hit) * 0.12; return m;
}
