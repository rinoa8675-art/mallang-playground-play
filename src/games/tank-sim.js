// 진화 수조: 유전자 8개(몸 길이, 통통함, 꼬리, 등지느러미, 옆지느러미, 눈, 색, 진하기)로 물고기를 만들고 고른 개체로 다음 세대를 낳는다.
export const G = 8, POP = 6, GENS = 6;
export const randomGenome = rnd => Array.from({ length: G }, () => rnd());
const gauss = rnd => (rnd() + rnd() + rnd() - 1.5) * 1.15;
export function breed(a, b, rnd, mut = 0.11) { return a.map((v, i) => { let x = rnd() < 0.5 ? v : b[i]; if (rnd() < 0.3) x = (v + b[i]) / 2; x += gauss(rnd) * mut; return i === 6 ? ((x % 1) + 1) % 1 : Math.max(0, Math.min(1, x)); }); }
export function nextGen(pop, liked, rnd) { const par = liked.length ? liked.map(i => pop[i]) : [pop[(rnd() * pop.length) | 0], pop[(rnd() * pop.length) | 0]]; const out = [par[0].slice()]; while (out.length < POP) out.push(breed(par[(rnd() * par.length) | 0], par[(rnd() * par.length) | 0], rnd)); return out; }
export function similarity(a, b) { let s = 0; for (let i = 0; i < G; i++) { let d = Math.abs(a[i] - b[i]); if (i === 6) d = Math.min(d, 1 - d) * 2; s += d * (i === 6 ? 1.5 : 1); } return 1 - s / (G + 0.5); }
