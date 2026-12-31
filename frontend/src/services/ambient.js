/* Procedural Ambient Sound Mixer (100% Web Audio API synthesis, zero external audio files) */
import { audioCtx } from './audio.js';

export const AMBIENT_TRACKS = [
  { id: 'rain', icon: 'cloud-rain', labelKey: 'ambRain' },
  { id: 'brown', icon: 'soundwave', labelKey: 'ambBrown' },
  { id: 'pink', icon: 'water', labelKey: 'ambPink' },
  { id: 'wind', icon: 'wind', labelKey: 'ambWind' },
  { id: 'fire', icon: 'fire', labelKey: 'ambFire' },
];

export const AMBIENT_PRESETS = [
  { id: 'studyRain', labelKey: 'ambPresetRain', mix: { rain: 55, brown: 25 } },
  { id: 'deepBrown', labelKey: 'ambPresetDeep', mix: { brown: 65, pink: 20 } },
  { id: 'cozyCabin', labelKey: 'ambPresetCabin', mix: { rain: 40, fire: 50, wind: 20 } },
];

export const DEFAULT_AMBIENT = {
  enabled: false,
  master: 60,
  syncTimer: false,
  mix: { rain: 0, brown: 0, pink: 0, wind: 0, fire: 0 },
};

const LOOP_SECONDS = 4;
const CROSSFADE_SECONDS = 0.12;
const RAMP_TAU = 0.045;
const FADE_OUT_TAU = 0.035;
const FADE_OUT_MS = 170;
const MIN_GAIN = 0.0001;

function clampVol(value, fallback = 0) {
  if (typeof value === 'boolean' || value === null || value === undefined || value === '') return fallback;
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(100, Math.max(0, Math.round(n)));
}

function clampRatio(value) {
  if (typeof value === 'boolean' || value === null || value === undefined || value === '') return 0;
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(1, n / 100);
}

export function normalizeAmbientConfig(raw) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const rawMix = src.mix && typeof src.mix === 'object' && !Array.isArray(src.mix) ? src.mix : {};
  const mix = {};
  for (const track of AMBIENT_TRACKS) {
    mix[track.id] = clampVol(rawMix[track.id], DEFAULT_AMBIENT.mix[track.id]);
  }
  return {
    enabled: Boolean(src.enabled),
    master: clampVol(src.master, DEFAULT_AMBIENT.master),
    syncTimer: Boolean(src.syncTimer),
    mix,
  };
}

export function countActiveTracks(cfg) {
  const rawMix = cfg && typeof cfg === 'object' && cfg.mix && typeof cfg.mix === 'object' && !Array.isArray(cfg.mix) ? cfg.mix : {};
  let count = 0;
  for (const track of AMBIENT_TRACKS) {
    const v = rawMix[track.id];
    if (typeof v !== 'boolean' && v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v)) && Number(v) > 0) {
      count += 1;
    }
  }
  return count;
}

export function hasActiveMix(cfg) {
  return countActiveTracks(cfg) > 0;
}

export function computeEffectiveGain(trackVol, masterVol) {
  const t = clampRatio(trackVol);
  const m = clampRatio(masterVol);
  if (t <= 0 || m <= 0) return 0;
  return Math.min(1, Math.max(0, (t * m) ** 1.7));
}

/* ---------------- Procedural stereo loop buffers ---------------- */

let bufferCtx = null;
const bufferCache = new Map();

function ensureBufferCache(ctx) {
  if (bufferCtx !== ctx) {
    bufferCache.clear();
    bufferCtx = ctx;
  }
}

// Builds a seamless stereo AudioBuffer of length LOOP_SECONDS using equal-power crossfading across the loop boundary
function createSeamlessStereoBuffer(ctx, fillChannel) {
  const sr = ctx.sampleRate || 44100;
  const len = Math.max(1, Math.floor(sr * LOOP_SECONDS));
  const fadeLen = Math.min(Math.floor(len / 4), Math.floor(sr * CROSSFADE_SECONDS));
  const totalLen = len + fadeLen;
  const buffer = ctx.createBuffer(2, len, sr);

  for (let ch = 0; ch < 2; ch++) {
    const raw = new Float32Array(totalLen);
    fillChannel(raw, sr, ch);
    const out = buffer.getChannelData(ch);
    for (let i = 0; i < fadeLen; i++) {
      const phase = (i / fadeLen) * (Math.PI / 2);
      out[i] = raw[i] * Math.sin(phase) + raw[len + i] * Math.cos(phase);
    }
    for (let i = fadeLen; i < len; i++) {
      out[i] = raw[i];
    }
  }
  return buffer;
}

// Paul Kellet's 1/f pink noise filter algorithm
function fillPinkNoise(raw) {
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;
  for (let i = -512; i < raw.length; i++) {
    const w = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179;
    b1 = 0.99332 * b1 + w * 0.0750759;
    b2 = 0.969 * b2 + w * 0.153852;
    b3 = 0.8665 * b3 + w * 0.3104856;
    b4 = 0.55 * b4 + w * 0.5329522;
    b5 = -0.7616 * b5 - w * 0.016898;
    const sample = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.042;
    b6 = w * 0.115926;
    if (i >= 0) raw[i] = Math.tanh(sample);
  }
}

// Warm leaky-integrated Brownian noise (prevents DC drift)
function fillBrownNoise(raw) {
  let last = 0;
  for (let i = -512; i < raw.length; i++) {
    const w = Math.random() * 2 - 1;
    last = (last + 0.02 * w) / 1.02;
    if (i >= 0) raw[i] = Math.tanh(last * 2.6) * 0.65;
  }
}

// Rain texture: pink/white blend with soft stochastic droplet patter
function fillRainNoise(raw, sr) {
  fillPinkNoise(raw);
  let dropEnv = 0;
  const dropDecay = Math.exp(-1 / (sr * 0.008));
  for (let i = 0; i < raw.length; i++) {
    const white = (Math.random() * 2 - 1) * 0.14;
    if (Math.random() < 0.0009) {
      dropEnv = Math.min(0.45, dropEnv + 0.12 + Math.random() * 0.22);
    }
    dropEnv *= dropDecay;
    const drop = (Math.random() * 2 - 1) * dropEnv;
    raw[i] = Math.tanh((raw[i] * 0.9 + white + drop) * 0.85);
  }
}

// Fireplace crackle: sparse short woody impulses + subtle ember sizzle
function fillFireCrackle(raw, sr) {
  let popEnv = 0;
  const popDecay = Math.exp(-1 / (sr * 0.0022));
  let sizzleEnv = 0;
  const sizzleDecay = Math.exp(-1 / (sr * 0.018));
  for (let i = 0; i < raw.length; i++) {
    if (Math.random() < 0.00032) {
      popEnv = 0.25 + Math.random() * 0.55;
    }
    if (Math.random() < 0.0012) {
      sizzleEnv = Math.min(0.2, sizzleEnv + 0.05 + Math.random() * 0.08);
    }
    popEnv *= popDecay;
    sizzleEnv *= sizzleDecay;
    const w = Math.random() * 2 - 1;
    raw[i] = Math.tanh(w * (popEnv + sizzleEnv * 0.6 + 0.015));
  }
}

function getBuffer(ctx, kind) {
  ensureBufferCache(ctx);
  if (bufferCache.has(kind)) return bufferCache.get(kind);
  let buf;
  if (kind === 'brown') buf = createSeamlessStereoBuffer(ctx, fillBrownNoise);
  else if (kind === 'rain') buf = createSeamlessStereoBuffer(ctx, fillRainNoise);
  else if (kind === 'crackle') buf = createSeamlessStereoBuffer(ctx, fillFireCrackle);
  else buf = createSeamlessStereoBuffer(ctx, fillPinkNoise);
  bufferCache.set(kind, buf);
  return buf;
}

/* ---------------- Web Audio Track Graphs ---------------- */

function makeLoopSource(ctx, kind) {
  const src = ctx.createBufferSource();
  src.buffer = getBuffer(ctx, kind);
  src.loop = true;
  return src;
}

function makeFilter(ctx, type, frequency, q = 0.7) {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = frequency;
  f.Q.value = q;
  return f;
}

function buildTrackGraph(ctx, trackId, dest) {
  const now = ctx.currentTime || 0;
  const gainNode = ctx.createGain();
  gainNode.gain.setValueAtTime(MIN_GAIN, now);
  gainNode.connect(dest);

  const sources = [];
  const nodes = [];

  if (trackId === 'rain') {
    const src = makeLoopSource(ctx, 'rain');
    const patterHp = makeFilter(ctx, 'highpass', 900, 0.7);
    const patterLp = makeFilter(ctx, 'lowpass', 5200, 0.7);
    const patterGain = ctx.createGain();
    patterGain.gain.value = 0.38;

    const bodyLp = makeFilter(ctx, 'lowpass', 380, 0.6);
    const bodyGain = ctx.createGain();
    bodyGain.gain.value = 0.42;

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = 0.11;
    lfoGain.gain.value = 0.05;

    src.connect(patterHp);
    patterHp.connect(patterLp);
    patterLp.connect(patterGain);
    patterGain.connect(gainNode);

    src.connect(bodyLp);
    bodyLp.connect(bodyGain);
    bodyGain.connect(gainNode);

    lfo.connect(lfoGain);
    lfoGain.connect(patterGain.gain);

    src.start(now);
    lfo.start(now);
    sources.push(src, lfo);
    nodes.push(patterHp, patterLp, patterGain, bodyLp, bodyGain, lfoGain);
  } else if (trackId === 'brown') {
    const src = makeLoopSource(ctx, 'brown');
    const hp = makeFilter(ctx, 'highpass', 28, 0.7);
    const lp = makeFilter(ctx, 'lowpass', 360, 0.7);
    const trim = ctx.createGain();
    trim.gain.value = 0.72;

    src.connect(hp);
    hp.connect(lp);
    lp.connect(trim);
    trim.connect(gainNode);

    src.start(now);
    sources.push(src);
    nodes.push(hp, lp, trim);
  } else if (trackId === 'pink') {
    const src = makeLoopSource(ctx, 'pink');
    const lp = makeFilter(ctx, 'lowpass', 3200, 0.6);
    const trim = ctx.createGain();
    trim.gain.value = 0.55;

    src.connect(lp);
    lp.connect(trim);
    trim.connect(gainNode);

    src.start(now);
    sources.push(src);
    nodes.push(lp, trim);
  } else if (trackId === 'wind') {
    const src = makeLoopSource(ctx, 'pink');
    const bp = makeFilter(ctx, 'bandpass', 480, 3.0);
    const lp = makeFilter(ctx, 'lowpass', 1800, 0.7);
    const trim = ctx.createGain();
    trim.gain.value = 0.62;

    const sweepLfo = ctx.createOscillator();
    const sweepDepth = ctx.createGain();
    sweepLfo.type = 'sine';
    sweepLfo.frequency.value = 0.14;
    sweepDepth.gain.value = 210;

    const gustLfo = ctx.createOscillator();
    const gustDepth = ctx.createGain();
    gustLfo.type = 'sine';
    gustLfo.frequency.value = 0.07;
    gustDepth.gain.value = 0.16;

    src.connect(bp);
    bp.connect(lp);
    lp.connect(trim);
    trim.connect(gainNode);

    sweepLfo.connect(sweepDepth);
    sweepDepth.connect(bp.frequency);

    gustLfo.connect(gustDepth);
    gustDepth.connect(trim.gain);

    src.start(now);
    sweepLfo.start(now);
    gustLfo.start(now);
    sources.push(src, sweepLfo, gustLfo);
    nodes.push(bp, lp, trim, sweepDepth, gustDepth);
  } else if (trackId === 'fire') {
    const rumbleSrc = makeLoopSource(ctx, 'brown');
    const rumbleLp = makeFilter(ctx, 'lowpass', 180, 0.8);
    const rumbleGain = ctx.createGain();
    rumbleGain.gain.value = 0.78;

    const flickerLfo = ctx.createOscillator();
    const flickerDepth = ctx.createGain();
    flickerLfo.type = 'sine';
    flickerLfo.frequency.value = 0.23;
    flickerDepth.gain.value = 0.11;

    const crackleSrc = makeLoopSource(ctx, 'crackle');
    const crackleHp = makeFilter(ctx, 'highpass', 1400, 0.8);
    const crackleBp = makeFilter(ctx, 'bandpass', 3200, 0.9);
    const crackleGain = ctx.createGain();
    crackleGain.gain.value = 0.42;

    rumbleSrc.connect(rumbleLp);
    rumbleLp.connect(rumbleGain);
    rumbleGain.connect(gainNode);

    flickerLfo.connect(flickerDepth);
    flickerDepth.connect(rumbleGain.gain);

    crackleSrc.connect(crackleHp);
    crackleHp.connect(crackleBp);
    crackleBp.connect(crackleGain);
    crackleGain.connect(gainNode);

    rumbleSrc.start(now);
    crackleSrc.start(now);
    flickerLfo.start(now);
    sources.push(rumbleSrc, crackleSrc, flickerLfo);
    nodes.push(rumbleLp, rumbleGain, flickerDepth, crackleHp, crackleBp, crackleGain);
  }

  return { gainNode, sources, nodes, stopTimer: null, stopping: false };
}

/* ---------------- Runtime Engine State ---------------- */

let engineCtx = null;
let masterGain = null;
let playing = false;
const activeTracks = new Map();

function getAvailableAudioContext() {
  if (typeof window === 'undefined') return null;
  const ctx = audioCtx();
  if (!ctx || typeof ctx.createGain !== 'function' || typeof ctx.createBuffer !== 'function') return null;
  return ctx;
}

function ensureMasterGain(ctx) {
  if (engineCtx !== ctx) {
    // Tear down any tracks tied to a previous AudioContext instance
    for (const [id, entry] of activeTracks) {
      destroyTrackEntry(id, entry);
    }
    if (masterGain) {
      try {
        masterGain.disconnect();
      } catch {}
    }
    engineCtx = ctx;
    masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(1, ctx.currentTime || 0);
    masterGain.connect(ctx.destination);
  }
  return masterGain;
}

function rampGain(param, target, now, tau = RAMP_TAU) {
  const safeTarget = Math.max(MIN_GAIN, target);
  try {
    if (typeof param.cancelAndHoldAtTime === 'function') {
      param.cancelAndHoldAtTime(now);
    } else {
      param.cancelScheduledValues(now);
      param.setValueAtTime(Math.max(MIN_GAIN, param.value || MIN_GAIN), now);
    }
    param.setTargetAtTime(safeTarget, now, tau);
  } catch {
    /* ignore scheduling errors on closed/mocked contexts */
  }
}

function destroyTrackEntry(id, entry) {
  if (entry.stopTimer !== null) {
    clearTimeout(entry.stopTimer);
    entry.stopTimer = null;
  }
  for (const src of entry.sources) {
    try {
      src.stop();
    } catch {}
    try {
      src.disconnect();
    } catch {}
  }
  for (const node of entry.nodes) {
    try {
      node.disconnect();
    } catch {}
  }
  try {
    entry.gainNode.disconnect();
  } catch {}
  if (activeTracks.get(id) === entry) {
    activeTracks.delete(id);
  }
}

function fadeOutTrack(id, ctx) {
  const entry = activeTracks.get(id);
  if (!entry || entry.stopping) return;
  entry.stopping = true;
  const now = ctx ? ctx.currentTime || 0 : 0;
  rampGain(entry.gainNode.gain, MIN_GAIN, now, FADE_OUT_TAU);
  entry.stopTimer = setTimeout(() => destroyTrackEntry(id, entry), FADE_OUT_MS);
}

export function stopAmbientAudio() {
  playing = false;
  if (!activeTracks.size) return;
  const now = engineCtx ? engineCtx.currentTime || 0 : 0;
  if (masterGain) {
    rampGain(masterGain.gain, MIN_GAIN, now, FADE_OUT_TAU);
  }
  for (const id of Array.from(activeTracks.keys())) {
    fadeOutTrack(id, engineCtx);
  }
}

export function syncAmbientAudio(cfg, { timerRunning = false } = {}) {
  const safe = normalizeAmbientConfig(cfg);
  const shouldPlay = safe.enabled && hasActiveMix(safe) && safe.master > 0 && (!safe.syncTimer || Boolean(timerRunning));

  if (!shouldPlay) {
    stopAmbientAudio();
    return false;
  }

  const ctx = getAvailableAudioContext();
  if (!ctx) {
    playing = false;
    return false;
  }

  const master = ensureMasterGain(ctx);
  const now = ctx.currentTime || 0;
  rampGain(master.gain, 1, now, RAMP_TAU);

  let activeCount = 0;
  for (const track of AMBIENT_TRACKS) {
    const vol = safe.mix[track.id];
    const targetGain = computeEffectiveGain(vol, safe.master);
    let entry = activeTracks.get(track.id);

    if (targetGain > 0) {
      if (!entry) {
        entry = buildTrackGraph(ctx, track.id, master);
        activeTracks.set(track.id, entry);
      } else if (entry.stopping) {
        if (entry.stopTimer !== null) {
          clearTimeout(entry.stopTimer);
          entry.stopTimer = null;
        }
        entry.stopping = false;
      }
      rampGain(entry.gainNode.gain, targetGain, now, RAMP_TAU);
      activeCount += 1;
    } else if (entry) {
      fadeOutTrack(track.id, ctx);
    }
  }

  playing = activeCount > 0;
  return playing;
}

export function isAmbientPlaying() {
  return playing && (!engineCtx || engineCtx.state !== 'suspended');
}
