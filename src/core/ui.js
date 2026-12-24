// 화면 위 글자와 버튼(HTML). 게임마다 비우고 다시 채운다.
const root = () => document.getElementById('ui');
export const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
export const ui = {
  clear() { root().replaceChildren(); },
  add(e) { root().appendChild(e); return e; },
  top({ onBack } = {}) { const t = el('div', 'top'); if (onBack) { const b = el('button', 'round', '‹'); b.setAttribute('aria-label', '홈으로'); b.onclick = onBack; t.appendChild(b); } root().appendChild(t); return t; },
  chip(parent, html) { const c = el('div', 'chip', html); parent.appendChild(c); return c; },
  tools(list, onPick) { const w = el('div', 'tools'); const bs = list.map((t, i) => { const b = el('button', 'tool', `${t.label}<small>${t.sub || ''}</small>`); b.type = 'button'; b.setAttribute('aria-pressed', i === 0); b.onclick = () => { bs.forEach(x => x.setAttribute('aria-pressed', x === b)); onPick(t.id); }; w.appendChild(b); return b; }); root().appendChild(w); return w; },
  opts(list) { root().querySelector('.opts')?.remove(); if (!list) return null; const w = el('div', 'opts'); for (const o of list) { const b = el('button', 'opt' + (o.primary ? ' pri' : ''), o.label); b.type = 'button'; b.onclick = o.on; w.appendChild(b); } root().appendChild(w); return w; },
  hint(html) { let h = root().querySelector('.hint'); if (!h) { h = el('div', 'hint'); root().appendChild(h); } h.innerHTML = html; h.style.opacity = html ? 1 : 0; return h; },
  toast(text, ms = 1600) { const t = el('div', 'toast', text); root().appendChild(t); requestAnimationFrame(() => t.classList.add('on')); setTimeout(() => { t.classList.remove('on'); setTimeout(() => t.remove(), 400); }, ms); },
  card({ title, big, text, buttons }) { const c = el('div', 'card'); c.innerHTML = `<h2>${title}</h2>${big != null ? `<div class="big">${big}</div>` : ''}${text ? `<p>${text}</p>` : ''}`; const r = el('div', 'row'); for (const b of buttons) { const e = el('button', 'btn' + (b.primary ? ' pri' : ''), b.label); e.type = 'button'; e.onclick = () => { c.remove(); b.on(); }; r.appendChild(e); } c.appendChild(r); root().appendChild(c); return c; },
};
export const save = {
  get(k, d) { try { const v = localStorage.getItem('mallang.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('mallang.' + k, JSON.stringify(v)); } catch (e) { /* 저장이 막힌 곳에서는 그냥 넘어간다 */ } },
};
export const buzz = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) { /* 진동 없는 기기 */ } };
