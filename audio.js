/* Sons eletrônicos sintetizados (sem arquivos) */
(() => {
let ac;
const ctx = () => { if (!ac) { const C = window.AudioContext || window.webkitAudioContext; if (C) ac = new C(); } if (ac && ac.state !== 'running') ac.resume().catch(()=>{}); return ac; };
function tone(f, t, d, type='square', v=.05, f2) {
  const a = ac, o = a.createOscillator(), g = a.createGain(), s = a.currentTime + t;
  o.type = type; o.frequency.setValueAtTime(f, s); if (f2) o.frequency.exponentialRampToValueAtTime(f2, s+d);
  g.gain.setValueAtTime(v, s); g.gain.exponentialRampToValueAtTime(.001, s+d);
  o.connect(g).connect(a.destination); o.start(s); o.stop(s+d+.02);
}
function noise(t, d, v, hp) {
  const a = ac, n = Math.floor(a.sampleRate*d), b = a.createBuffer(1, n, a.sampleRate), x = b.getChannelData(0);
  for (let i=0;i<n;i++) x[i] = (Math.random()*2-1) * Math.pow(1-i/n, 3);
  const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  s.buffer = b; f.type = 'highpass'; f.frequency.value = hp; g.gain.value = v;
  s.connect(f).connect(g).connect(a.destination); s.start(a.currentTime + t);
}
const S = {
  on:      () => [523,659,784,1047].forEach((f,i)=>tone(f, i*.09, .16, 'triangle', .11)),
  off:     () => [1047,784,523].forEach((f,i)=>tone(f, i*.09, .14, 'triangle', .1)),
  shutter: () => { noise(0,.04,.5,1800); noise(.085,.05,.35,900); tone(180,0,.05,'square',.05); },
  nav:     () => tone(1850, 0, .03),
  ok:      () => { tone(1568,0,.05); tone(2093,.06,.07); },
  error:   () => { tone(220,0,.12,'sawtooth',.08); tone(196,.15,.16,'sawtooth',.08); },
  timer:   () => tone(2350, 0, .08),
  zoom:    () => tone(420, 0, .09, 'sawtooth', .025, 520),
  af:      () => { tone(2637,0,.045); tone(2637,.08,.045); }
};
RC.sound = n => { if (!RC.S.sounds) return; try { if (ctx()) S[n](); } catch (e) {} };
RC.audioUnlock = () => { try { ctx(); } catch (e) {} };
})();
