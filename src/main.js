// 시작점: 그리기 엔진을 켜고, 고른 미니게임을 불러와 돌린다.
import { Gfx } from './core/gfx.js';
import { ui } from './core/ui.js';
import { audio } from './core/audio.js';

// 통합 목록. status: 'play' = 실행 가능(개발 프로토), 'dev' = 개발중(아직 못 들어감)
const GAMES = {
  home: { name: '말랑이', sub: '누르고 당기는 젤리 친구', status: 'play', load: () => import('./games/home.js') },
  beach: { name: '모래 방벽', sub: '파도에서 모래성을 지킨다', status: 'play', load: () => import('./games/beach.js') },
  stream: { name: '돌 둑', sub: '계곡 물을 돌로 막는다', status: 'play', load: () => import('./games/stream.js') },
  hide: { name: '술래잡기', sub: '내 버릇을 배우는 술래 AI', status: 'play', load: () => import('./games/hide.js') },
  doodle: { name: '낙서 걷기', sub: '그린 모양이 걷기를 배운다', status: 'play', load: () => import('./games/doodle.js') },
  tank: { name: '진화 수조', sub: '하트 준 녀석을 닮아 간다', status: 'play', load: () => import('./games/tank.js') },
  sumo: { name: '훈수 씨름', sub: 'AI 선수에게 한 마디 훈수', status: 'play', load: () => import('./games/sumo.js') },
};
const qs = new URLSearchParams(location.search), TEST = qs.has('test');
const gfx = new Gfx(document.getElementById('gl'));
let game = null, busy = false, last = performance.now();
const ctx = { gfx, home, start, GAMES };

async function start(id) {
  if (busy) return; busy = true;
  const load = document.getElementById('load'); load.style.display = 'grid'; load.style.opacity = 1;
  try { game?.dispose?.(); game = null; ui.clear(); const mod = await GAMES[id].load(); game = await mod.create(ctx); game.id = id; }
  catch (e) { console.error(e); ui.clear(); ui.card({ title: '불러오지 못했어요', text: String(e.message || e), buttons: [{ label: '홈으로', primary: true, on: home }] }); }
  load.style.opacity = 0; setTimeout(() => { load.style.display = 'none'; }, 600); busy = false;
}
function home() { return start('home'); }
function frame(dt) { if (game) { game.update(dt); gfx.render(game.scene, game.camera, dt); } }
function loop(now) { const dt = Math.min(0.05, (now - last) / 1000); last = now; frame(dt); requestAnimationFrame(loop); }
if (TEST) { window.__frame = frame; window.__gfx = gfx; Object.defineProperty(window, '__game', { get: () => game }); window.__start = start; }
else requestAnimationFrame(loop);
start(GAMES[qs.get('g')]?.load ? qs.get('g') : 'home').then(() => { window.__ready = true; });
