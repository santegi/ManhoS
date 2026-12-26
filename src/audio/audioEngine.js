// Low-latency dual-deck Web Audio engine with AudioWorklet scratching,
// 3-band EQ with kills, filter sweep, crossfader curves, PFL cue bus, limiter, and BPM sync.

import { getDeckWorkletUrl } from './deckWorklet.js';
import { extractWaveformPeaks, detectBpmAndGrid } from './bpmAnalyzer.js';

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function computeCrossfaderGains(pos, curve = 'smooth') {
  // pos in [-1, 1], -1 = full Deck A, 0 = center, +1 = full Deck B
  const t = clamp((pos + 1) * 0.5, 0, 1);

  if (curve === 'linear') {
    return { a: 1 - t, b: t };
  }
  if (curve === 'cut') {
    // Sharp battle/scratch curve: both decks near full across center, sharp drop at edges
    const a = t > 0.88 ? Math.max(0, (1 - t) / 0.12) : 1;
    const b = t < 0.12 ? Math.max(0, t / 0.12) : 1;
    return { a, b };
  }
  // Equal-power smooth blend
  return {
    a: Math.cos(t * Math.PI * 0.5),
    b: Math.sin(t * Math.PI * 0.5),
  };
}

class DeckChannel {
  constructor(id, engine) {
    this.id = id;
    this.engine = engine;
    this.ctx = engine.ctx;
    this.node = null;

    this.trimGain = this.ctx.createGain();
    this.eqHigh = this.ctx.createBiquadFilter();
    this.eqMid = this.ctx.createBiquadFilter();
    this.eqLow = this.ctx.createBiquadFilter();
    this.filterNode = this.ctx.createBiquadFilter();
    this.faderGain = this.ctx.createGain();
    this.crossGain = this.ctx.createGain();
    this.pflGain = this.ctx.createGain();

    this.eqHigh.type = 'highshelf';
    this.eqHigh.frequency.value = 3200;
    this.eqMid.type = 'peaking';
    this.eqMid.frequency.value = 950;
    this.eqMid.Q.value = 0.85;
    this.eqLow.type = 'lowshelf';
    this.eqLow.frequency.value = 240;

    this.filterNode.type = 'allpass';
    this.filterNode.frequency.value = 1000;
    this.filterNode.Q.value = 1.4;

    this.trimGain.gain.value = 1.0;
    this.faderGain.gain.value = 0.9;
    this.crossGain.gain.value = 0.707;
    this.pflGain.gain.value = 0;

    this.trimGain.connect(this.eqHigh);
    this.eqHigh.connect(this.eqMid);
    this.eqMid.connect(this.eqLow);
    this.eqLow.connect(this.filterNode);
    this.filterNode.connect(this.faderGain);
    this.faderGain.connect(this.crossGain);
    this.crossGain.connect(engine.masterGain);

    // PFL cue preview tap goes to cue bus (audible at subtle monitoring blend when engaged)
    this.filterNode.connect(this.pflGain);
    this.pflGain.connect(engine.cueGain);

    // Track state
    this.buffer = null;
    this.sampleRate = 44100;
    this.length = 0;
    this.duration = 0;
    this.bpm = 124;
    this.firstBeatSec = 0;
    this.playbackRate = 1.0;
    this.playing = false;
    this.scratching = false;
    this.frame = 0;
    this.peak = 0;
    this.rms = 0;
    this.loopActive = false;
    this.loopStart = 0;
    this.loopEnd = 0;
    this.motorBrake = false;
    this.slipMode = false;

    this.stateListeners = new Set();
  }

  async initWorklet() {
    if (this.node) return;
    this.node = new AudioWorkletNode(this.ctx, 'deck-engine-processor', {
      numberOfInputs: 0,
      numberOfOutputs: 1,
      outputChannelCount: [2],
    });
    this.node.connect(this.trimGain);
    this.node.port.onmessage = (event) => {
      const msg = event.data;
      if (!msg) return;
      if (msg.type === 'state') {
        this.frame = msg.frame;
        this.playing = msg.playing;
        this.scratching = msg.scratching;
        this.peak = Math.max(msg.peakL || 0, msg.peakR || 0);
        this.rms = Math.max(msg.rmsL || 0, msg.rmsR || 0);
        for (const fn of this.stateListeners) {
          fn(msg);
        }
      } else if (msg.type === 'ended') {
        this.playing = false;
        for (const fn of this.stateListeners) {
          fn({ type: 'ended' });
        }
      }
    };
  }

  subscribe(fn) {
    this.stateListeners.add(fn);
    return () => this.stateListeners.delete(fn);
  }

  async loadBuffer(audioBuffer, meta = {}) {
    await this.engine.ensureReady();
    this.buffer = audioBuffer;
    this.sampleRate = audioBuffer.sampleRate;
    this.length = audioBuffer.length;
    this.duration = audioBuffer.duration;
    this.frame = 0;
    this.playing = false;
    this.loopActive = false;

    const leftCopy = new Float32Array(audioBuffer.getChannelData(0));
    const rightCopy = audioBuffer.numberOfChannels > 1
      ? new Float32Array(audioBuffer.getChannelData(1))
      : new Float32Array(leftCopy);

    if (this.node) {
      this.node.port.postMessage(
        {
          type: 'load',
          left: leftCopy,
          right: rightCopy,
          sampleRate: this.sampleRate,
        },
        [leftCopy.buffer, rightCopy.buffer]
      );
      this.node.port.postMessage({ type: 'rate', value: this.playbackRate });
      this.node.port.postMessage({ type: 'slip', active: this.slipMode });
    }

    const waveform = extractWaveformPeaks(audioBuffer, 440);
    const analysis = meta.bpm
      ? { bpm: meta.bpm, firstBeatSec: meta.firstBeatSec ?? 0 }
      : detectBpmAndGrid(audioBuffer, 124);

    this.bpm = analysis.bpm;
    this.firstBeatSec = analysis.firstBeatSec;

    return {
      duration: this.duration,
      bpm: this.bpm,
      firstBeatSec: this.firstBeatSec,
      waveform,
      sampleRate: this.sampleRate,
      length: this.length,
    };
  }

  play() {
    this.engine.resume();
    if (!this.buffer || !this.node) return;
    this.playing = true;
    this.node.port.postMessage({ type: 'rate', value: this.playbackRate });
    this.node.port.postMessage({ type: 'play' });
  }

  pause(brake = this.motorBrake) {
    if (!this.node) return;
    this.playing = false;
    this.node.port.postMessage({ type: 'pause', brake });
  }

  setRate(rate) {
    this.playbackRate = clamp(rate, 0.25, 2.5);
    if (this.node) {
      this.node.port.postMessage({ type: 'rate', value: this.playbackRate });
    }
  }

  seekSeconds(sec) {
    if (!this.buffer || !this.node) return;
    const targetFrame = clamp(sec * this.sampleRate, 0, Math.max(0, this.length - 1));
    this.frame = targetFrame;
    this.node.port.postMessage({ type: 'seek', frame: targetFrame });
  }

  scratchStart() {
    this.engine.resume();
    if (!this.buffer || !this.node) return;
    this.scratching = true;
    this.node.port.postMessage({ type: 'scratchStart', frame: this.frame });
  }

  scratchMoveSeconds(targetSec) {
    if (!this.buffer || !this.node) return;
    const targetFrame = clamp(targetSec * this.sampleRate, 0, Math.max(0, this.length - 1));
    this.node.port.postMessage({ type: 'scratchMove', frame: targetFrame });
  }

  scratchEnd(releaseVelocity = null) {
    if (!this.node) return;
    this.scratching = false;
    this.node.port.postMessage({ type: 'scratchEnd', velocity: releaseVelocity });
  }

  setLoopSeconds(active, startSec = 0, endSec = 0) {
    this.loopActive = active;
    if (!this.buffer || !this.node) return;
    const startFrame = Math.floor(clamp(startSec * this.sampleRate, 0, Math.max(0, this.length - 128)));
    const endFrame = Math.floor(clamp(endSec * this.sampleRate, startFrame + 128, Math.max(128, this.length - 1)));
    this.loopStart = startFrame;
    this.loopEnd = endFrame;
    this.node.port.postMessage({
      type: 'loop',
      active,
      start: startFrame,
      end: endFrame,
    });
  }

  setSlipMode(active) {
    this.slipMode = active;
    if (this.node) {
      this.node.port.postMessage({ type: 'slip', active });
    }
  }

  setMotorBrake(active) {
    this.motorBrake = active;
  }

  setEq(band, dbValue) {
    const now = this.ctx.currentTime;
    const val = clamp(dbValue, -42, 12);
    if (band === 'high') this.eqHigh.gain.setTargetAtTime(val, now, 0.012);
    if (band === 'mid') this.eqMid.gain.setTargetAtTime(val, now, 0.012);
    if (band === 'low') this.eqLow.gain.setTargetAtTime(val, now, 0.012);
  }

  setFilter(norm) {
    // norm in [-1, 1]: 0 = bypassed, negative = LPF down to 160Hz, positive = HPF up to 6.5kHz
    const now = this.ctx.currentTime;
    const v = clamp(norm, -1, 1);
    if (Math.abs(v) < 0.03) {
      this.filterNode.type = 'allpass';
      this.filterNode.frequency.setTargetAtTime(1000, now, 0.015);
      this.filterNode.Q.setTargetAtTime(0.7, now, 0.015);
    } else if (v < 0) {
      this.filterNode.type = 'lowpass';
      const amt = Math.abs(v);
      const freq = 18000 * Math.pow(140 / 18000, amt);
      this.filterNode.frequency.setTargetAtTime(freq, now, 0.015);
      this.filterNode.Q.setTargetAtTime(1.1 + amt * 2.8, now, 0.015);
    } else {
      this.filterNode.type = 'highpass';
      const freq = 45 * Math.pow(6200 / 45, v);
      this.filterNode.frequency.setTargetAtTime(freq, now, 0.015);
      this.filterNode.Q.setTargetAtTime(1.1 + v * 2.6, now, 0.015);
    }
  }

  setTrim(linear) {
    this.trimGain.gain.setTargetAtTime(clamp(linear, 0, 2.2), this.ctx.currentTime, 0.012);
  }

  setFader(linear) {
    this.faderGain.gain.setTargetAtTime(clamp(linear, 0, 1.2), this.ctx.currentTime, 0.01);
  }

  setPfl(active) {
    this.pflGain.gain.setTargetAtTime(active ? 0.35 : 0, this.ctx.currentTime, 0.015);
  }

  getCurrentSeconds() {
    return this.sampleRate ? this.frame / this.sampleRate : 0;
  }

  getEffectiveBpm() {
    return this.bpm * this.playbackRate;
  }
}

export const EQ_BANDS = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];

class DJAudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.eqFilters = [];
    this.eqGains = new Array(10).fill(0);
    this.cueGain = null;
    this.limiter = null;
    this.masterAnalyser = null;
    this.masterTimeData = null;
    this.decks = {};
    this.readyPromise = null;
    this.crossfader = 0;
    this.crossCurve = 'smooth';
  }

  ensureReady() {
    if (this.readyPromise) return this.readyPromise;
    this.readyPromise = this._init();
    return this.readyPromise;
  }

  async _init() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AudioCtx({ latencyHint: 'interactive' });

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.85;

    // 10-band master Graphic EQ chain
    this.eqFilters = EQ_BANDS.map((freq, idx) => {
      const f = this.ctx.createBiquadFilter();
      f.type = idx === 0 ? 'lowshelf' : idx === EQ_BANDS.length - 1 ? 'highshelf' : 'peaking';
      f.frequency.value = freq;
      f.Q.value = 1.4;
      f.gain.value = this.eqGains[idx] || 0;
      return f;
    });

    this.cueGain = this.ctx.createGain();
    this.cueGain.gain.value = 0.65;

    this.limiter = this.ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -2.0;
    this.limiter.knee.value = 6.0;
    this.limiter.ratio.value = 12.0;
    this.limiter.attack.value = 0.002;
    this.limiter.release.value = 0.08;

    this.masterAnalyser = this.ctx.createAnalyser();
    this.masterAnalyser.fftSize = 256;
    this.masterTimeData = new Float32Array(this.masterAnalyser.fftSize);

    let tail = this.masterGain;
    for (const filter of this.eqFilters) {
      tail.connect(filter);
      tail = filter;
    }
    tail.connect(this.limiter);
    this.limiter.connect(this.masterAnalyser);
    this.masterAnalyser.connect(this.ctx.destination);
    this.cueGain.connect(this.ctx.destination);

    this.decks.A = new DeckChannel('A', this);
    this.decks.B = new DeckChannel('B', this);

    await this.ctx.audioWorklet.addModule(getDeckWorkletUrl());
    await Promise.all([this.decks.A.initWorklet(), this.decks.B.initWorklet()]);
    this.applyCrossfader();
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  getDeck(id) {
    return this.decks[id];
  }

  setCrossfader(pos, curve = this.crossCurve) {
    this.crossfader = clamp(pos, -1, 1);
    this.crossCurve = curve;
    this.applyCrossfader();
  }

  applyCrossfader() {
    if (!this.ctx || !this.decks.A || !this.decks.B) return;
    const { a, b } = computeCrossfaderGains(this.crossfader, this.crossCurve);
    const now = this.ctx.currentTime;
    this.decks.A.crossGain.gain.setTargetAtTime(a, now, 0.008);
    this.decks.B.crossGain.gain.setTargetAtTime(b, now, 0.008);
  }

  setMasterVolume(linear) {
    if (!this.masterGain) return;
    this.masterGain.gain.setTargetAtTime(clamp(linear, 0, 1.35), this.ctx.currentTime, 0.012);
  }

  setCueMix(linear) {
    if (!this.cueGain) return;
    this.cueGain.gain.setTargetAtTime(clamp(linear, 0, 1.2), this.ctx.currentTime, 0.012);
  }

  getMasterMeter() {
    if (!this.masterAnalyser || !this.masterTimeData) return 0;
    this.masterAnalyser.getFloatTimeDomainData(this.masterTimeData);
    let peak = 0;
    for (let i = 0; i < this.masterTimeData.length; i++) {
      const a = Math.abs(this.masterTimeData[i]);
      if (a > peak) peak = a;
    }
    return clamp(peak, 0, 1.2);
  }

  setMasterEqBand(index, db) {
    const val = clamp(db, -12, 12);
    this.eqGains[index] = val;
    if (this.eqFilters[index] && this.ctx) {
      this.eqFilters[index].gain.setTargetAtTime(val, this.ctx.currentTime, 0.012);
    }
  }

  setMasterEqAll(gains) {
    gains.forEach((db, idx) => this.setMasterEqBand(idx, db));
  }

  async decodeAudioFile(file) {
    await this.ensureReady();
    const arr = await file.arrayBuffer();
    try {
      return await this.ctx.decodeAudioData(arr.slice(0));
    } catch {
      throw new Error(`Could not decode "${file.name}". Ensure it is a valid MP3, WAV, OGG, or M4A file.`);
    }
  }

  async decodeAudioArrayBuffer(arrayBuffer) {
    await this.ensureReady();
    try {
      return await this.ctx.decodeAudioData(arrayBuffer.slice(0));
    } catch {
      throw new Error('Could not decode stored audio data.');
    }
  }

  async decodeAudioUrl(url) {
    await this.ensureReady();
    const res = await fetch(`/api/audio-proxy?url=${encodeURIComponent(url)}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || `Failed to fetch remote audio (${res.status})`);
    }
    const arr = await res.arrayBuffer();
    const audioBuffer = await this.ctx.decodeAudioData(arr.slice(0));
    return { audioBuffer, rawBuffer: arr };
  }

  // Matches slave deck BPM (with half/double octave folding) and aligns beat phase onto master deck.
  syncDeckTo(slaveId, masterId) {
    const slave = this.decks[slaveId];
    const master = this.decks[masterId];
    if (!slave || !master || !slave.buffer || !master.buffer) return null;

    const targetBpm = master.getEffectiveBpm();
    let baseRatio = targetBpm / Math.max(1, slave.bpm);
    // Fold half/double-time tracks cleanly into a natural DJ pitch range
    if (baseRatio < 0.68) baseRatio *= 2;
    else if (baseRatio > 1.45) baseRatio *= 0.5;
    const newRate = clamp(baseRatio, 0.5, 2.0);
    slave.setRate(newRate);

    const masterBeatSec = 60 / Math.max(1, master.bpm);
    // Compensate ~8ms audio-thread latency when master is actively playing
    const leadCompSec = master.playing ? 0.008 * master.playbackRate : 0;
    const masterPosInBeats = (master.getCurrentSeconds() + leadCompSec - master.firstBeatSec) / masterBeatSec;
    const masterPhase = ((masterPosInBeats % 1) + 1) % 1;

    const slaveBeatSec = 60 / Math.max(1, slave.bpm);
    const slaveCurrent = slave.getCurrentSeconds();
    const slavePosInBeats = (slaveCurrent - slave.firstBeatSec) / slaveBeatSec;
    const slavePhase = ((slavePosInBeats % 1) + 1) % 1;

    let phaseDiff = masterPhase - slavePhase;
    if (phaseDiff > 0.5) phaseDiff -= 1;
    if (phaseDiff < -0.5) phaseDiff += 1;

    // Snap downbeat phase cleanly when master is playing or difference is noticeable
    if (Math.abs(phaseDiff) > 0.012) {
      let targetSec = slaveCurrent + phaseDiff * slaveBeatSec;
      if (targetSec < 0) targetSec += slaveBeatSec;
      targetSec = clamp(targetSec, 0, Math.max(0, slave.duration - 0.05));
      slave.seekSeconds(targetSec);
    }

    return { rate: newRate, effectiveBpm: slave.bpm * newRate };
  }
}

export const audioEngine = new DJAudioEngine();
