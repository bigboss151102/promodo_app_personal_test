/* Sound: time-up bell and ticking (Web Audio, no audio files needed) */
import { settings } from '../data/settings.repo.js';

let actx = null,
  noiseBuf = null;
// Call on a user click (e.g. Start) so the browser allows playing sound when time is up
export const audioCtx = () => {
  try {
    actx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
  } catch {
    /* browser not supported */
  }
  return actx;
};
function tone(ctx, out, t0, freq, amp, decay, type = 'sine') {
  const o = ctx.createOscillator(),
    g = ctx.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(amp, t0 + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + decay);
  o.connect(g);
  g.connect(out);
  o.start(t0);
  o.stop(t0 + decay + 0.05);
}
// Each bell type: [length of one ring (seconds), play function]
const BELLS = {
  bell: [
    1.2,
    (ctx, out, t0) =>
      [
        [1, 1, 2.6],
        [2, 0.55, 1.8],
        [2.76, 0.4, 1.4],
        [5.4, 0.22, 0.9],
        [8.93, 0.12, 0.6],
      ].forEach(([r, a, d]) => tone(ctx, out, t0, 659 * r, a, d)),
  ],
  digital: [0.75, (ctx, out, t0) => [0, 0.16, 0.32, 0.48].forEach(dt => tone(ctx, out, t0 + dt, 1046, 0.22, 0.11, 'square'))],
  wood: [
    0.6,
    (ctx, out, t0) => {
      tone(ctx, out, t0, 540, 0.9, 0.16, 'triangle');
      tone(ctx, out, t0 + 0.22, 440, 0.8, 0.16, 'triangle');
    },
  ],
  chime: [1.3, (ctx, out, t0) => [1046.5, 1318.5, 1568].forEach((f, k) => tone(ctx, out, t0 + k * 0.17, f, 0.45, 1.5))],
};
export function ring(times = settings.bellRepeat, vol = settings.bellVol / 100) {
  const ctx = audioCtx(),
    [len, play] = BELLS[settings.bellSound] || BELLS.bell;
  if (!ctx || !vol) return;
  const master = ctx.createGain();
  master.gain.value = vol * 0.6;
  master.connect(ctx.destination);
  for (let n = 0; n < times; n++) play(ctx, master, ctx.currentTime + 0.05 + n * (len + 0.25));
}
let tickAlt = false;
export function tick() {
  const ctx = audioCtx(),
    vol = settings.tickVol / 100;
  if (!ctx || !vol) return;
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.03, ctx.sampleRate);
    const ch = noiseBuf.getChannelData(0);
    for (let i = 0; i < ch.length; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / ch.length) ** 4;
  }
  const src = ctx.createBufferSource(),
    f = ctx.createBiquadFilter(),
    g = ctx.createGain();
  src.buffer = noiseBuf;
  tickAlt = !tickAlt; // alternate between 2 frequencies to sound like tick-tock
  f.type = 'bandpass';
  f.frequency.value = tickAlt ? 3200 : 2500;
  f.Q.value = 4;
  g.gain.value = vol * 1.6;
  src.connect(f);
  f.connect(g);
  g.connect(ctx.destination);
  src.start();
}
