import { describe, it, expect, vi, afterAll } from 'vitest';
import {
  AMBIENT_TRACKS,
  AMBIENT_PRESETS,
  DEFAULT_AMBIENT,
  normalizeAmbientConfig,
  hasActiveMix,
  countActiveTracks,
  computeEffectiveGain,
  syncAmbientAudio,
  stopAmbientAudio,
  isAmbientPlaying,
} from '../src/services/ambient.js';

describe('Ambient Sound Mixer metadata', () => {
  it('defines the 5 expected synthesized soundscapes with icons and i18n label keys', () => {
    expect(AMBIENT_TRACKS).toEqual([
      { id: 'rain', icon: 'cloud-rain', labelKey: 'ambRain' },
      { id: 'brown', icon: 'soundwave', labelKey: 'ambBrown' },
      { id: 'pink', icon: 'water', labelKey: 'ambPink' },
      { id: 'wind', icon: 'wind', labelKey: 'ambWind' },
      { id: 'fire', icon: 'fire', labelKey: 'ambFire' },
    ]);
  });

  it('defines 3 presets referencing only valid track IDs and 0..100 volumes', () => {
    const validIds = new Set(AMBIENT_TRACKS.map(t => t.id));
    expect(AMBIENT_PRESETS).toHaveLength(3);
    expect(AMBIENT_PRESETS.map(p => p.id)).toEqual(['studyRain', 'deepBrown', 'cozyCabin']);
    for (const preset of AMBIENT_PRESETS) {
      expect(typeof preset.labelKey).toBe('string');
      const entries = Object.entries(preset.mix);
      expect(entries.length).toBeGreaterThan(0);
      for (const [trackId, vol] of entries) {
        expect(validIds.has(trackId)).toBe(true);
        expect(vol).toBeGreaterThan(0);
        expect(vol).toBeLessThanOrEqual(100);
      }
    }
  });

  it('exposes expected DEFAULT_AMBIENT shape', () => {
    expect(DEFAULT_AMBIENT).toEqual({
      enabled: false,
      master: 60,
      syncTimer: false,
      mix: { rain: 0, brown: 0, pink: 0, wind: 0, fire: 0 },
    });
  });
});

describe('normalizeAmbientConfig', () => {
  it('returns defaults for null, undefined, primitives, and arrays', () => {
    for (const bad of [null, undefined, 42, 'rain', true, []]) {
      expect(normalizeAmbientConfig(bad)).toEqual(DEFAULT_AMBIENT);
    }
  });

  it('clamps and rounds master and track volumes to integers in 0..100', () => {
    const cfg = normalizeAmbientConfig({
      enabled: 1,
      master: 145.7,
      syncTimer: 'yes',
      mix: {
        rain: -25,
        brown: 33.6,
        pink: 100.4,
        wind: '42',
        fire: 0.4,
        unknownTrack: 90,
      },
    });
    expect(cfg).toEqual({
      enabled: true,
      master: 100,
      syncTimer: true,
      mix: { rain: 0, brown: 34, pink: 100, wind: 42, fire: 0 },
    });
  });

  it('falls back cleanly on NaN, Infinity, null, empty strings, and booleans', () => {
    const cfg = normalizeAmbientConfig({
      enabled: false,
      master: null,
      syncTimer: false,
      mix: { rain: NaN, brown: Infinity, pink: -Infinity, wind: '', fire: true },
    });
    expect(cfg).toEqual({
      enabled: false,
      master: 60,
      syncTimer: false,
      mix: { rain: 0, brown: 0, pink: 0, wind: 0, fire: 0 },
    });
  });

  it('preserves explicit 0 master volume instead of falling back to default 60', () => {
    const cfg = normalizeAmbientConfig({ enabled: true, master: 0, mix: { rain: 50 } });
    expect(cfg.master).toBe(0);
    expect(cfg.mix.rain).toBe(50);
  });

  it('ignores non-object mix values', () => {
    expect(normalizeAmbientConfig({ enabled: true, mix: 'corrupted' }).mix).toEqual(DEFAULT_AMBIENT.mix);
    expect(normalizeAmbientConfig({ enabled: true, mix: [50, 50] }).mix).toEqual(DEFAULT_AMBIENT.mix);
  });
});

describe('hasActiveMix & countActiveTracks', () => {
  it('returns false / 0 when all tracks are 0 or config is empty/invalid', () => {
    expect(hasActiveMix(DEFAULT_AMBIENT)).toBe(false);
    expect(countActiveTracks(DEFAULT_AMBIENT)).toBe(0);
    expect(hasActiveMix(null)).toBe(false);
    expect(countActiveTracks(undefined)).toBe(0);
    expect(hasActiveMix({ mix: {} })).toBe(false);
    expect(countActiveTracks({ mix: { rain: 0, brown: -10, pink: NaN } })).toBe(0);
  });

  it('counts only known tracks with positive volume', () => {
    const cfg = { mix: { rain: 40, fire: 50, wind: 20, unknown: 80 } };
    expect(hasActiveMix(cfg)).toBe(true);
    expect(countActiveTracks(cfg)).toBe(3);
  });

  it('recognizes all presets as active mixes', () => {
    for (const preset of AMBIENT_PRESETS) {
      expect(hasActiveMix({ mix: preset.mix })).toBe(true);
      expect(countActiveTracks({ mix: preset.mix })).toBe(Object.keys(preset.mix).length);
    }
  });
});

describe('computeEffectiveGain', () => {
  it('returns 0 when either track or master volume is <= 0 or invalid', () => {
    expect(computeEffectiveGain(0, 60)).toBe(0);
    expect(computeEffectiveGain(60, 0)).toBe(0);
    expect(computeEffectiveGain(-10, 80)).toBe(0);
    expect(computeEffectiveGain(80, -5)).toBe(0);
    expect(computeEffectiveGain(NaN, 80)).toBe(0);
    expect(computeEffectiveGain(null, 80)).toBe(0);
    expect(computeEffectiveGain(50, undefined)).toBe(0);
  });

  it('clamps output cleanly to [0, 1] and peaks at 1 for 100/100', () => {
    expect(computeEffectiveGain(100, 100)).toBe(1);
    expect(computeEffectiveGain(200, 150)).toBe(1);
  });

  it('uses a smooth perceptual sublinear curve that increases monotonically', () => {
    const low = computeEffectiveGain(20, 100);
    const mid = computeEffectiveGain(50, 100);
    const high = computeEffectiveGain(80, 100);
    expect(low).toBeGreaterThan(0);
    expect(low).toBeLessThan(0.2);
    expect(mid).toBeGreaterThan(low);
    expect(mid).toBeLessThan(0.5);
    expect(high).toBeGreaterThan(mid);
    expect(high).toBeLessThan(1);

    // Master volume also scales smoothly and monotonically
    const mLow = computeEffectiveGain(50, 30);
    const mMid = computeEffectiveGain(50, 60);
    const mHigh = computeEffectiveGain(50, 100);
    expect(mLow).toBeGreaterThan(0);
    expect(mLow).toBeLessThan(mMid);
    expect(mMid).toBeLessThan(mHigh);
  });
});

describe('Web Audio runtime safe no-op in Node environment', () => {
  it('no-ops cleanly without AudioContext/window and reports not playing', () => {
    expect(isAmbientPlaying()).toBe(false);
    expect(() =>
      syncAmbientAudio({
        enabled: true,
        master: 70,
        syncTimer: false,
        mix: { rain: 55, brown: 25 },
      }),
    ).not.toThrow();
    expect(isAmbientPlaying()).toBe(false);

    expect(() =>
      syncAmbientAudio(
        {
          enabled: true,
          master: 70,
          syncTimer: true,
          mix: { fire: 60 },
        },
        { timerRunning: true },
      ),
    ).not.toThrow();
    expect(isAmbientPlaying()).toBe(false);

    expect(() => stopAmbientAudio()).not.toThrow();
    expect(isAmbientPlaying()).toBe(false);
  });
});

function createMockAudioContext(sampleRate = 4000) {
  const createdSources = [];
  const createdOscillators = [];
  const createdBuffers = [];

  const makeParam = (initial = 0) => {
    const param = {
      value: initial,
      targetCalls: [],
      setValueAtTime(v) {
        param.value = v;
      },
      cancelScheduledValues() {},
      cancelAndHoldAtTime() {},
      setTargetAtTime(v, t, tau) {
        param.value = v;
        param.targetCalls.push({ v, t, tau });
      },
    };
    return param;
  };

  class MockAudioContext {
    constructor() {
      this.sampleRate = sampleRate;
      this.currentTime = 1.0;
      this.state = 'running';
      this.destination = { id: 'destination' };
    }
    resume() {}
    createGain() {
      return {
        gain: makeParam(1),
        connected: true,
        connect() {},
        disconnect() {
          this.connected = false;
        },
      };
    }
    createBiquadFilter() {
      return { type: 'lowpass', frequency: makeParam(350), Q: makeParam(1), connect() {}, disconnect() {} };
    }
    createBuffer(channels, length, sr) {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      const buf = {
        numberOfChannels: channels,
        length,
        sampleRate: sr,
        getChannelData(ch) {
          return data[ch];
        },
      };
      createdBuffers.push(buf);
      return buf;
    }
    createBufferSource() {
      const src = {
        buffer: null,
        loop: false,
        started: false,
        stopped: false,
        disconnected: false,
        connect() {},
        disconnect() {
          this.disconnected = true;
        },
        start() {
          this.started = true;
        },
        stop() {
          this.stopped = true;
        },
      };
      createdSources.push(src);
      return src;
    }
    createOscillator() {
      const osc = {
        type: 'sine',
        frequency: makeParam(440),
        started: false,
        stopped: false,
        disconnected: false,
        connect() {},
        disconnect() {
          this.disconnected = true;
        },
        start() {
          this.started = true;
        },
        stop() {
          this.stopped = true;
        },
      };
      createdOscillators.push(osc);
      return osc;
    }
  }

  return { MockAudioContext, createdSources, createdOscillators, createdBuffers };
}

describe('Web Audio runtime lifecycle with mocked AudioContext', () => {
  const { MockAudioContext, createdSources, createdOscillators, createdBuffers } = createMockAudioContext(4000);

  afterAll(() => {
    vi.useFakeTimers();
    stopAmbientAudio();
    vi.runAllTimers();
    vi.useRealTimers();
    delete globalThis.window;
  });

  it('builds seamless 4-second stereo buffers for all 5 tracks and tears down cleanly on stop', () => {
    vi.useFakeTimers();
    globalThis.window = { AudioContext: MockAudioContext };

    const playing = syncAmbientAudio({
      enabled: true,
      master: 60,
      syncTimer: false,
      mix: { rain: 50, brown: 40, pink: 30, wind: 25, fire: 45 },
    });
    expect(playing).toBe(true);
    expect(isAmbientPlaying()).toBe(true);

    // 4-second stereo buffers (4000 Hz * 4s = 16000 samples) with conservative bounded amplitudes
    expect(createdBuffers.length).toBeGreaterThanOrEqual(4);
    for (const buf of createdBuffers) {
      expect(buf.numberOfChannels).toBe(2);
      expect(buf.length).toBe(16000);
      for (let ch = 0; ch < 2; ch++) {
        const samples = buf.getChannelData(ch);
        let peak = 0;
        for (let i = 0; i < samples.length; i++) {
          expect(Number.isFinite(samples[i])).toBe(true);
          const abs = Math.abs(samples[i]);
          if (abs > peak) peak = abs;
        }
        expect(peak).toBeGreaterThan(0);
        expect(peak).toBeLessThanOrEqual(1);
      }
    }

    // All buffer sources loop and all sources/oscillators were started
    expect(createdSources.length).toBe(6); // rain, brown, pink, wind, fire(rumble + crackle)
    expect(createdSources.every(s => s.loop && s.started && !s.stopped)).toBe(true);
    expect(createdOscillators.length).toBe(4); // rain LFO, wind sweep + gust LFOs, fire flicker LFO
    expect(createdOscillators.every(o => o.started && !o.stopped)).toBe(true);

    // Stopping fades out and releases every source/oscillator after ~170ms
    stopAmbientAudio();
    expect(isAmbientPlaying()).toBe(false);
    vi.advanceTimersByTime(200);
    expect(createdSources.every(s => s.stopped && s.disconnected)).toBe(true);
    expect(createdOscillators.every(o => o.stopped && o.disconnected)).toBe(true);
    vi.useRealTimers();
  });

  it('respects syncTimer flag and stops dropped tracks individually without restarting active ones', () => {
    vi.useFakeTimers();
    globalThis.window = { AudioContext: MockAudioContext };

    const baseSrcCount = createdSources.length;

    // syncTimer=true with timerRunning=false should stay silent
    expect(syncAmbientAudio({ enabled: true, master: 60, syncTimer: true, mix: { rain: 50, brown: 30 } }, { timerRunning: false })).toBe(false);
    expect(isAmbientPlaying()).toBe(false);
    expect(createdSources.length).toBe(baseSrcCount);

    // timerRunning=true starts rain and brown
    expect(syncAmbientAudio({ enabled: true, master: 60, syncTimer: true, mix: { rain: 50, brown: 30 } }, { timerRunning: true })).toBe(true);
    expect(isAmbientPlaying()).toBe(true);
    expect(createdSources.length).toBe(baseSrcCount + 2);
    const rainSrc = createdSources[baseSrcCount];
    const brownSrc = createdSources[baseSrcCount + 1];

    // Drop brown to 0 while keeping rain active -> only brown fades out and stops
    expect(syncAmbientAudio({ enabled: true, master: 60, syncTimer: true, mix: { rain: 65, brown: 0 } }, { timerRunning: true })).toBe(true);
    vi.advanceTimersByTime(200);
    expect(rainSrc.stopped).toBe(false);
    expect(brownSrc.stopped).toBe(true);
    expect(brownSrc.disconnected).toBe(true);

    // Pause timer -> rain fades out; resume mid-fade cancels teardown cleanly without creating new source
    expect(syncAmbientAudio({ enabled: true, master: 60, syncTimer: true, mix: { rain: 65, brown: 0 } }, { timerRunning: false })).toBe(false);
    vi.advanceTimersByTime(50);
    expect(rainSrc.stopped).toBe(false);
    expect(syncAmbientAudio({ enabled: true, master: 60, syncTimer: true, mix: { rain: 65, brown: 0 } }, { timerRunning: true })).toBe(true);
    vi.advanceTimersByTime(300);
    expect(rainSrc.stopped).toBe(false);
    expect(createdSources.length).toBe(baseSrcCount + 2);

    // Clean teardown
    stopAmbientAudio();
    vi.advanceTimersByTime(200);
    expect(rainSrc.stopped).toBe(true);
    expect(isAmbientPlaying()).toBe(false);
    vi.useRealTimers();
  });
});
