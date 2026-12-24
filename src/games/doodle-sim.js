// 낙서가 걷는다: 그린 선을 점과 용수철로 바꾸고, 근육(굽힘 용수철)의 박자를 진화로 찾아 걷게 만든다.
export function build(stroke) { // stroke: [[x,y],...] 화면에 그린 순서. 크기를 맞추고 일정 간격으로 다시 찍는다.
  let len = 0; for (let i = 1; i < stroke.length; i++) len += Math.hypot(stroke[i][0] - stroke[i - 1][0], stroke[i][1] - stroke[i - 1][1]);
  const N = Math.max(6, Math.min(16, Math.round(len / 0.32) + 1)), step = len / (N - 1), pts = [stroke[0].slice()]; let acc = 0;
  for (let i = 1; i < stroke.length && pts.length < N; i++) { let a = stroke[i - 1], b = stroke[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]); while (acc + d >= step && pts.length < N) { const t = (step - acc) / d; a = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; pts.push(a.slice()); d = Math.hypot(b[0] - a[0], b[1] - a[1]); acc = 0; } acc += d; }
  while (pts.length < N) pts.push(stroke[stroke.length - 1].slice());
  { const a = pts[0], b = pts[N - 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; let dev = 0; for (const p of pts) dev = Math.max(dev, Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / L); if (dev < 0.08) pts.forEach((p, i) => { p[1] += (i % 2 ? 0.14 : 0) + 0.02 * i; }); } // 곧은 선은 살짝 구부려 준다
  let minY = 1e9, cx = 0; for (const p of pts) { minY = Math.min(minY, p[1]); cx += p[0] / N; } for (const p of pts) { p[0] -= cx; p[1] -= minY - 0.05; }
  const springs = [], add = (a, b, k, muscle) => { if (a === b || springs.some(s => (s.a === a && s.b === b) || (s.a === b && s.b === a))) return; springs.push({ a, b, L: Math.hypot(pts[a][0] - pts[b][0], pts[a][1] - pts[b][1]), k, muscle }); };
  for (let i = 0; i < N - 1; i++) add(i, i + 1, 2600, true);
  for (let i = 0; i < N - 2; i++) add(i, i + 2, 1300, true); // 굽힘 = 근육
  for (let i = 0; i < N; i++) for (let j = i + 3; j < N; j++) if (Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]) < step * 1.25) add(i, j, 1200, false); // 닿은 곳은 붙는다
  const muscles = springs.filter(s => s.muscle).length;
  return { N, pts, springs, muscles, bone: springs.filter(s => Math.abs(s.a - s.b) === 1) };
}
export const newGenes = (c, rnd = Math.random) => { const g = new Float32Array(c.muscles * 2 + 1); for (let i = 0; i < c.muscles; i++) { g[i * 2] = (rnd() * 2 - 1) * 0.2; g[i * 2 + 1] = rnd() * 6.283; } g[c.muscles * 2] = 0.5; return g; };
export function mutate(g, sigma, rnd = Math.random) { const o = new Float32Array(g), gs = () => (rnd() + rnd() + rnd() - 1.5) * 1.15; for (let i = 0; i < o.length - 1; i += 2) { if (rnd() < 0.6) o[i] = Math.max(-0.32, Math.min(0.32, o[i] + gs() * sigma * 0.3)); if (rnd() < 0.6) o[i + 1] += gs() * sigma * 2.2; } o[o.length - 1] = Math.max(0, Math.min(1, o[o.length - 1] + gs() * sigma * 0.3)); return o; }
export function newState(c) { const s = { x: new Float32Array(c.N), y: new Float32Array(c.N), vx: new Float32Array(c.N), vy: new Float32Array(c.N), t: 0 }; for (let i = 0; i < c.N; i++) { s.x[i] = c.pts[i][0]; s.y[i] = c.pts[i][1]; } return s; }
export function step(c, g, s, dt) { // 한 걸음(초)
  const { N, springs } = c, { x, y, vx, vy } = s, w = 6.283 * (0.7 + 1.1 * g[g.length - 1]); let m = 0;
  for (const sp of springs) { let L = sp.L; if (sp.muscle) { L *= 1 + g[m * 2] * (sp.k > 2000 ? 0.4 : 1) * Math.sin(w * s.t + g[m * 2 + 1]); m++; }
    const dx = x[sp.b] - x[sp.a], dy = y[sp.b] - y[sp.a], d = Math.sqrt(dx * dx + dy * dy) || 1e-6, rv = ((vx[sp.b] - vx[sp.a]) * dx + (vy[sp.b] - vy[sp.a]) * dy) / d, f = (sp.k * (d - L) + 14 * rv) / d, fx = f * dx, fy = f * dy;
    vx[sp.a] += fx * dt; vy[sp.a] += fy * dt; vx[sp.b] -= fx * dt; vy[sp.b] -= fy * dt; }
  for (let i = 0; i < N; i++) { vy[i] -= 9.8 * dt; vx[i] *= 1 - 0.4 * dt; vy[i] *= 1 - 0.4 * dt; x[i] += vx[i] * dt; y[i] += vy[i] * dt; if (y[i] < 0) { y[i] = 0; if (vy[i] < 0) vy[i] = 0; vx[i] *= Math.max(0, 1 - 26 * dt); } }
  s.t += dt;
}
export const centerX = s => { let c = 0; for (let i = 0; i < s.x.length; i++) c += s.x[i]; return c / s.x.length; };
export function fitness(c, g, secs = 5) { const s = newState(c), dt = 1 / 240; for (let i = 0; i < secs * 240; i++) step(c, g, s, dt); const d = centerX(s); let bad = false; for (let i = 0; i < c.N; i++) if (!(Math.abs(s.x[i]) < 100) || !(s.y[i] < 20)) bad = true; return bad ? -1 : (d === -1 ? -1.0001 : d); }
// 한 세대: 지금 가장 잘 걷는 것 주변을 조금씩 바꿔 보고 더 멀리 간 것을 남긴다
export function evolve(c, best, gen, pop = 8, rnd = Math.random) { const sigma = Math.max(0.15, 1 - gen / 40); let b = best; for (let i = 0; i < pop; i++) { const g = i === 0 && gen < 4 ? newGenes(c, rnd) : mutate(best.g, sigma, rnd), f = fitness(c, g); if (f !== -1 && Math.abs(f) > Math.abs(b.f)) b = { g, f }; } return b; } // 어느 쪽으로든 더 멀리 간 것이 남는다
