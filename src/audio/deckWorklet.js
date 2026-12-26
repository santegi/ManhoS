// Inline AudioWorkletProcessor code for sample-accurate, low-latency
// bidirectional DJ playback, vinyl scratching, seamless looping, and hot cues.

const PROCESSOR_CODE = `
class DeckEngineProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.left = null;
    this.right = null;
    this.length = 0;
    this.trackSampleRate = sampleRate;

    this.playhead = 0;          // In source frames (float)
    this.playing = false;
    this.targetRate = 1.0;      // Nominal playback speed (e.g. 1.0 = normal, 1.04 = +4%)
    this.currentRate = 0.0;     // Smoothed instantaneous rate

    // Direct position-locked scratching (PLL)
    this.scratching = false;
    this.scratchTarget = 0;
    this.scratchRate = 0;

    // Gentle analog warmth filter during high-speed backspins/scratches
    this.lpL = 0;
    this.lpR = 0;

    // Loop bounds in source frames
    this.loopActive = false;
    this.loopStart = 0;
    this.loopEnd = 0;

    // Micro crossfade for click-free jumps, scratch grabs, & loop wraps
    this.fadeLen = 64;
    this.fadeRemaining = 0;
    this.fadeOldL = 0;
    this.fadeOldR = 0;
    this.lastOutL = 0;
    this.lastOutR = 0;

    // Motor brake / slip mode
    this.motorBrake = false;
    this.slipMode = false;
    this.slipPlayhead = 0;

    // Metering & telemetry throttle (~10.6ms @ 48kHz)
    this.reportCounter = 0;
    this.peakL = 0;
    this.peakR = 0;
    this.rmsSumL = 0;
    this.rmsSumR = 0;
    this.rmsCount = 0;
    this.endedSent = false;

    this.port.onmessage = (event) => this.handleMessage(event.data);
  }

  handleMessage(msg) {
    if (!msg || !msg.type) return;

    switch (msg.type) {
      case 'load': {
        this.left = msg.left;
        this.right = msg.right || msg.left;
        this.length = this.left ? this.left.length : 0;
        this.trackSampleRate = msg.sampleRate || sampleRate;
        this.playhead = 0;
        this.slipPlayhead = 0;
        this.playing = false;
        this.scratching = false;
        this.currentRate = 0;
        this.scratchRate = 0;
        this.loopActive = false;
        this.endedSent = false;
        this.fadeRemaining = 0;
        this.lastOutL = 0;
        this.lastOutR = 0;
        this.lpL = 0;
        this.lpR = 0;
        this.port.postMessage({ type: 'loaded', length: this.length });
        break;
      }
      case 'play': {
        if (this.length === 0) break;
        if (this.playhead >= this.length - 1) {
          this.playhead = 0;
          this.slipPlayhead = 0;
        }
        this.playing = true;
        this.motorBrake = false;
        this.endedSent = false;
        break;
      }
      case 'pause': {
        this.playing = false;
        this.motorBrake = Boolean(msg.brake);
        break;
      }
      case 'rate': {
        this.targetRate = Math.max(-8, Math.min(8, msg.value));
        break;
      }
      case 'seek': {
        if (this.length === 0) break;
        const target = Math.max(0, Math.min(this.length - 1, msg.frame));
        this.triggerMicroFade();
        this.playhead = target;
        if (!this.scratching) {
          this.slipPlayhead = target;
        }
        this.endedSent = false;
        break;
      }
      case 'scratchStart': {
        if (this.length === 0) break;
        this.triggerMicroFade();
        this.scratching = true;
        this.scratchTarget = Math.max(0, Math.min(this.length - 1, msg.frame != null ? msg.frame : this.playhead));
        this.scratchRate = this.currentRate;
        this.slipPlayhead = this.playhead;
        this.endedSent = false;
        break;
      }
      case 'scratchMove': {
        if (this.length === 0) break;
        this.scratchTarget = Math.max(0, Math.min(this.length - 1, msg.frame));
        break;
      }
      case 'scratchEnd': {
        this.triggerMicroFade();
        this.scratching = false;
        if (msg.velocity != null && Number.isFinite(msg.velocity)) {
          this.currentRate = Math.max(-10, Math.min(10, msg.velocity));
        }
        if (this.slipMode && this.playing) {
          this.playhead = Math.max(0, Math.min(this.length - 1, this.slipPlayhead));
        }
        break;
      }
      case 'loop': {
        if (msg.active && this.length > 0 && msg.end > msg.start + 64) {
          this.loopActive = true;
          this.loopStart = Math.max(0, Math.min(this.length - 65, msg.start));
          this.loopEnd = Math.max(this.loopStart + 64, Math.min(this.length - 1, msg.end));
        } else {
          this.loopActive = false;
        }
        break;
      }
      case 'slip': {
        this.slipMode = Boolean(msg.active);
        break;
      }
      case 'unload': {
        this.left = null;
        this.right = null;
        this.length = 0;
        this.playing = false;
        this.scratching = false;
        this.playhead = 0;
        this.currentRate = 0;
        break;
      }
    }
  }

  triggerMicroFade() {
    this.fadeOldL = this.lastOutL;
    this.fadeOldR = this.lastOutR;
    this.fadeRemaining = this.fadeLen;
  }

  // 4-point Catmull-Rom cubic interpolation for warm, alias-reduced vinyl scratching
  sampleCubic(channel, pos) {
    const len = this.length;
    if (len < 4) return 0;
    let i1 = Math.floor(pos);
    const t = pos - i1;
    if (i1 < 0) {
      i1 = 0;
    } else if (i1 >= len) {
      return 0;
    }
    const i0 = i1 > 0 ? i1 - 1 : 0;
    const i2 = i1 + 1 < len ? i1 + 1 : len - 1;
    const i3 = i1 + 2 < len ? i1 + 2 : len - 1;

    const y0 = channel[i0];
    const y1 = channel[i1];
    const y2 = channel[i2];
    const y3 = channel[i3];

    const c0 = y1;
    const c1 = 0.5 * (y2 - y0);
    const c2 = y0 - 2.5 * y1 + 2.0 * y2 - 0.5 * y3;
    const c3 = 0.5 * (y3 - y0) + 1.5 * (y1 - y2);
    return ((c3 * t + c2) * t + c1) * t + c0;
  }

  process(_inputs, outputs) {
    const output = outputs[0];
    if (!output || output.length === 0) return true;
    const outL = output[0];
    const outR = output[1] || outL;
    const blockSize = outL.length;

    if (!this.left || this.length < 4) {
      for (let i = 0; i < blockSize; i++) {
        outL[i] = 0;
        if (outR !== outL) outR[i] = 0;
      }
      this.reportCounter += blockSize;
      if (this.reportCounter >= 512) {
        this.reportCounter = 0;
        this.port.postMessage({
          type: 'state',
          frame: 0,
          rate: 0,
          playing: false,
          scratching: false,
          peakL: 0,
          peakR: 0,
          rmsL: 0,
          rmsR: 0,
        });
      }
      return true;
    }

    const srRatio = this.trackSampleRate / sampleRate;

    // Position-locked PLL for low-latency hand scratching
    let scratchDesired = 0;
    if (this.scratching) {
      const error = this.scratchTarget - this.playhead;
      scratchDesired = error / (sampleRate * 0.006 * srRatio);
      if (scratchDesired > 12) scratchDesired = 12;
      if (scratchDesired < -12) scratchDesired = -12;
      if (Math.abs(error) < 0.6) {
        scratchDesired = 0;
      }
    }

    const scratchSlew = 1 - Math.exp(-1 / (sampleRate * 0.0012));
    const playSlew = 1 - Math.exp(-1 / (sampleRate * 0.0045));
    const brakeSlew = 1 - Math.exp(-1 / (sampleRate * 0.055));
    const instantStopSlew = 1 - Math.exp(-1 / (sampleRate * 0.0024));

    let peakL = this.peakL;
    let peakR = this.peakR;
    let rmsL = this.rmsSumL;
    let rmsR = this.rmsSumR;

    for (let i = 0; i < blockSize; i++) {
      let stepRate = 0;

      if (this.scratching) {
        this.scratchRate += (scratchDesired - this.scratchRate) * scratchSlew;
        this.currentRate = this.scratchRate;
        stepRate = this.currentRate;
        if (this.slipMode && this.playing) {
          this.slipPlayhead += this.targetRate * srRatio;
          if (this.loopActive && this.slipPlayhead >= this.loopEnd) {
            this.slipPlayhead = this.loopStart + ((this.slipPlayhead - this.loopEnd) % (this.loopEnd - this.loopStart));
          }
          if (this.slipPlayhead >= this.length - 1) {
            this.slipPlayhead = this.length - 1;
          }
        }
      } else if (this.playing) {
        this.currentRate += (this.targetRate - this.currentRate) * playSlew;
        stepRate = this.currentRate;
      } else {
        const coeff = this.motorBrake ? brakeSlew : instantStopSlew;
        this.currentRate += (0 - this.currentRate) * coeff;
        if (Math.abs(this.currentRate) < 0.0005) {
          this.currentRate = 0;
        }
        stepRate = this.currentRate;
      }

      const absRate = stepRate < 0 ? -stepRate : stepRate;
      const activeAudio = this.scratching ? absRate > 0.002 : absRate > 0.0005;

      let l = 0;
      let r = 0;

      if (activeAudio || this.fadeRemaining > 0) {
        l = this.sampleCubic(this.left, this.playhead);
        r = this.sampleCubic(this.right, this.playhead);

        // Gentle analog warmth attenuation during ultra-fast scratch whips
        if (absRate > 2.2) {
          const damp = Math.max(0.28, 1.8 / absRate);
          this.lpL += (l - this.lpL) * damp;
          this.lpR += (r - this.lpR) * damp;
          l = this.lpL;
          r = this.lpR;
        } else {
          this.lpL = l;
          this.lpR = r;
        }

        if (this.scratching && absRate < 0.028) {
          const g = absRate / 0.028;
          l *= g;
          r *= g;
        } else if (!this.playing && !this.scratching && !this.motorBrake) {
          const g = Math.min(1, absRate / 0.04);
          l *= g;
          r *= g;
        }

        if (this.fadeRemaining > 0) {
          const t = 1 - this.fadeRemaining / this.fadeLen;
          const fadeIn = 0.5 - 0.5 * Math.cos(Math.PI * t);
          l = this.fadeOldL * (1 - fadeIn) + l * fadeIn;
          r = this.fadeOldR * (1 - fadeIn) + r * fadeIn;
          this.fadeRemaining--;
        }

        this.playhead += stepRate * srRatio;

        if (this.loopActive && !this.scratching && stepRate > 0 && this.playhead >= this.loopEnd) {
          const span = this.loopEnd - this.loopStart;
          this.triggerMicroFade();
          this.playhead = this.loopStart + ((this.playhead - this.loopEnd) % span);
        }

        if (this.playhead < 0) {
          this.playhead = 0;
          if (!this.scratching) this.currentRate = 0;
        } else if (this.playhead >= this.length - 1) {
          this.playhead = this.length - 1;
          if (!this.scratching && this.playing) {
            this.playing = false;
            this.currentRate = 0;
            if (!this.endedSent) {
              this.endedSent = true;
              this.port.postMessage({ type: 'ended' });
            }
          }
        }
      }

      this.lastOutL = l;
      this.lastOutR = r;
      outL[i] = l;
      if (outR !== outL) outR[i] = r;

      const al = l < 0 ? -l : l;
      const ar = r < 0 ? -r : r;
      if (al > peakL) peakL = al;
      if (ar > peakR) peakR = ar;
      rmsL += l * l;
      rmsR += r * r;
    }

    this.peakL = peakL;
    this.peakR = peakR;
    this.rmsSumL = rmsL;
    this.rmsSumR = rmsR;
    this.rmsCount += blockSize;
    this.reportCounter += blockSize;

    if (this.reportCounter >= 512) {
      const denom = this.rmsCount || 1;
      this.port.postMessage({
        type: 'state',
        frame: this.playhead,
        rate: this.currentRate,
        playing: this.playing,
        scratching: this.scratching,
        peakL: this.peakL,
        peakR: this.peakR,
        rmsL: Math.sqrt(this.rmsSumL / denom),
        rmsR: Math.sqrt(this.rmsSumR / denom),
      });
      this.reportCounter = 0;
      this.peakL = 0;
      this.peakR = 0;
      this.rmsSumL = 0;
      this.rmsSumR = 0;
      this.rmsCount = 0;
    }

    return true;
  }
}

registerProcessor('deck-engine-processor', DeckEngineProcessor);
`;

let cachedWorkletUrl = null;

export function getDeckWorkletUrl() {
  if (!cachedWorkletUrl) {
    const blob = new Blob([PROCESSOR_CODE], { type: 'application/javascript' });
    cachedWorkletUrl = URL.createObjectURL(blob);
  }
  return cachedWorkletUrl;
}
