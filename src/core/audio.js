// 소리는 전부 즉석 합성한다(파일 없음). 첫 터치 때 켜진다.
let ac = null, master = null, noiseBuf = null; const loops = {};
function ctx() { return ac; }
function noise() { if (noiseBuf) return noiseBuf; const n = ac.sampleRate * 2, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); let last = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = w * 0.5 + last * 6; } return noiseBuf = b; }
function loop(name, type, freq, q) { // 걸러낸 잡음을 계속 틀어 두고 크기만 바꾼다
  if (loops[name]) return loops[name];
  const src = ac.createBufferSource(); src.buffer = noise(); src.loop = true; src.playbackRate.value = 0.8 + Math.random() * 0.4;
  const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ac.createGain(); g.gain.value = 0; src.connect(f).connect(g).connect(master); src.start();
  return loops[name] = { g, f };
}
export const audio = {
  on: true,
  unlock() { if (ac) { if (ac.state === 'suspended') ac.resume(); return; } try { const A = window.AudioContext || window.webkitAudioContext; ac = new A(); master = ac.createGain(); master.gain.value = 0.7; master.connect(ac.destination); } catch (e) { ac = null; } },
  set(name, v, type = 'lowpass', freq = 900, q = 0.6) { if (!ac || !this.on) return; const l = loop(name, type, freq, q); l.g.gain.setTargetAtTime(Math.max(0, v), ac.currentTime, 0.08); return l; },
  tone(name, freq) { const l = loops[name]; if (l && ac) l.f.frequency.setTargetAtTime(freq, ac.currentTime, 0.1); },
  stopAll() { if (!ac) return; for (const k in loops) loops[k].g.gain.setTargetAtTime(0, ac.currentTime, 0.15); },
  blip(freq, dur = 0.12, vol = 0.2, type = 'sine', slide = 0) { if (!ac || !this.on) return; const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime; o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.02); },
  burst(freq, dur = 0.1, vol = 0.3, q = 1.2, type = 'bandpass') { if (!ac || !this.on) return; const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime; s.buffer = noise(); f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); s.connect(f).connect(g).connect(master); s.start(t, Math.random()); s.stop(t + dur + 0.02); },
  thump(v = 1) { this.blip(92, 0.14, 0.34 * v, 'sine', 0.55); this.burst(420, 0.06, 0.12 * v, 0.8); },
  clack(v = 1) { this.burst(2300 + Math.random() * 900, 0.035, 0.34 * v, 5); this.blip(260 + Math.random() * 80, 0.05, 0.12 * v, 'triangle', 0.7); },
  plop(v = 1) { this.blip(340, 0.16, 0.22 * v, 'sine', 2.1); this.burst(1500, 0.12, 0.1 * v, 0.9); },
  chime() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => this.blip(f, 0.5, 0.14, 'sine'), i * 110)); },
  tap() { this.blip(680, 0.05, 0.08, 'triangle'); },
};
