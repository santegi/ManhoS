// Fast client-side BPM detection, beat-grid offset estimation,
// and 3-band colored waveform peak extraction for uploaded & built-in audio.

export function extractWaveformPeaks(audioBuffer, numBins = 420) {
  const left = audioBuffer.getChannelData(0);
  const right = audioBuffer.numberOfChannels > 1 ? audioBuffer.getChannelData(1) : left;
  const totalSamples = left.length;
  const binSize = Math.max(1, Math.floor(totalSamples / numBins));

  const peaks = new Float32Array(numBins);
  const low = new Float32Array(numBins);
  const mid = new Float32Array(numBins);
  const high = new Float32Array(numBins);

  // Simple 1-pole lowpass & highpass split for RGB energy visualization
  const sr = audioBuffer.sampleRate;
  const lpCoeff = 1 - Math.exp((-2 * Math.PI * 220) / sr);
  const hpCoeff = 1 - Math.exp((-2 * Math.PI * 2400) / sr);

  let lpState = 0;
  let hpState = 0;

  let maxPeak = 0.001;
  let maxLow = 0.001;
  let maxMid = 0.001;
  let maxHigh = 0.001;

  for (let i = 0; i < numBins; i++) {
    const start = i * binSize;
    const end = Math.min(totalSamples, start + binSize);
    // Stride to keep analysis snappy even on 8-minute tracks
    const stride = Math.max(1, Math.floor((end - start) / 220));

    let p = 0;
    let lSum = 0;
    let mSum = 0;
    let hSum = 0;
    let count = 0;

    for (let s = start; s < end; s += stride) {
      const sample = 0.5 * (left[s] + right[s]);
      const abs = sample < 0 ? -sample : sample;
      if (abs > p) p = abs;

      lpState += (sample - lpState) * lpCoeff * stride;
      hpState += (sample - hpState) * hpCoeff * stride;
      const lp = Math.max(-1.5, Math.min(1.5, lpState));
      const hp = Math.max(-1.5, Math.min(1.5, sample - hpState));
      const mp = sample - lp - hp * 0.5;

      lSum += lp * lp;
      mSum += mp * mp;
      hSum += hp * hp;
      count++;
    }

    const lVal = count ? Math.sqrt(lSum / count) : 0;
    const mVal = count ? Math.sqrt(mSum / count) : 0;
    const hVal = count ? Math.sqrt(hSum / count) : 0;

    peaks[i] = p;
    low[i] = lVal;
    mid[i] = mVal;
    high[i] = hVal;

    if (p > maxPeak) maxPeak = p;
    if (lVal > maxLow) maxLow = lVal;
    if (mVal > maxMid) maxMid = mVal;
    if (hVal > maxHigh) maxHigh = hVal;
  }

  // Normalize so waveforms always fill height cleanly
  for (let i = 0; i < numBins; i++) {
    peaks[i] = Math.min(1, peaks[i] / maxPeak);
    low[i] = Math.min(1, low[i] / maxLow);
    mid[i] = Math.min(1, mid[i] / maxMid);
    high[i] = Math.min(1, high[i] / maxHigh);
  }

  return {
    peaks: Array.from(peaks),
    low: Array.from(low),
    mid: Array.from(mid),
    high: Array.from(high),
  };
}

export function detectBpmAndGrid(audioBuffer, fallbackBpm = 124) {
  const duration = audioBuffer.duration;
  if (duration < 2) {
    return { bpm: fallbackBpm, firstBeatSec: 0 };
  }

  const left = audioBuffer.getChannelData(0);
  const right = audioBuffer.numberOfChannels > 1 ? audioBuffer.getChannelData(1) : left;
  const sr = audioBuffer.sampleRate;

  // Analyze up to 45 seconds from the most energetic middle region
  const analyzeSec = Math.min(45, duration);
  const startSec = duration > 60 ? Math.min(20, (duration - analyzeSec) * 0.35) : 0;
  const startSample = Math.floor(startSec * sr);
  const length = Math.floor(analyzeSec * sr);

  // Downsample envelope into 10ms frames (100Hz)
  const frameRate = 100;
  const hop = Math.max(1, Math.floor(sr / frameRate));
  const numFrames = Math.floor(length / hop);
  if (numFrames < 200) {
    return { bpm: fallbackBpm, firstBeatSec: 0 };
  }

  // Low-frequency energy emphasizes kick drums for rock-solid electronic BPM tracking
  const lpCoeff = 1 - Math.exp((-2 * Math.PI * 160) / sr);
  let lp = 0;
  const energy = new Float32Array(numFrames);

  for (let f = 0; f < numFrames; f++) {
    const base = startSample + f * hop;
    let sum = 0;
    for (let j = 0; j < hop; j += 2) {
      const idx = base + j;
      if (idx >= left.length) break;
      const x = 0.5 * (left[idx] + right[idx]);
      lp += (x - lp) * lpCoeff * 2;
      sum += lp * lp;
    }
    energy[f] = Math.sqrt(sum / Math.max(1, hop / 2));
  }

  // Positive onset strength (spectral flux proxy)
  const onset = new Float32Array(numFrames);
  let meanOnset = 0;
  for (let f = 1; f < numFrames; f++) {
    const diff = energy[f] - energy[f - 1];
    onset[f] = diff > 0 ? diff : 0;
    meanOnset += onset[f];
  }
  meanOnset /= numFrames;

  // Center and suppress noise floor
  for (let f = 0; f < numFrames; f++) {
    onset[f] = Math.max(0, onset[f] - meanOnset * 0.75);
  }

  // Autocorrelation across BPM candidates 75–170 (half-BPM resolution)
  let bestBpm = fallbackBpm;
  let bestScore = -1;

  for (let bpm = 75; bpm <= 170; bpm += 0.5) {
    const lag = (60 / bpm) * frameRate;
    const lagInt = Math.floor(lag);
    const frac = lag - lagInt;
    let corr = 0;
    const maxF = numFrames - lagInt - 2;
    for (let f = 0; f < maxF; f++) {
      const o2 = onset[f + lagInt] * (1 - frac) + onset[f + lagInt + 1] * frac;
      corr += onset[f] * o2;
    }
    // Slight preference toward standard DJ club tempo range (100–145 BPM)
    const prior = 1 - Math.abs(bpm - 125) / 280;
    const score = corr * prior;
    if (score > bestScore) {
      bestScore = score;
      bestBpm = bpm;
    }
  }

  // Fold double/half-time into comfortable DJ window if extreme
  while (bestBpm < 88) bestBpm *= 2;
  while (bestBpm > 164) bestBpm /= 2;
  bestBpm = Math.round(bestBpm * 10) / 10;

  // Estimate phase (firstBeatSec) by maximizing onset energy along candidate grid offsets
  const beatFrames = (60 / bestBpm) * frameRate;
  let bestOffset = 0;
  let bestOffsetScore = -1;
  const steps = Math.max(12, Math.floor(beatFrames));
  for (let k = 0; k < steps; k++) {
    const phase = (k / steps) * beatFrames;
    let s = 0;
    for (let p = phase; p < numFrames; p += beatFrames) {
      const idx = Math.floor(p);
      if (idx >= 0 && idx < numFrames) {
        s += onset[idx];
        if (idx + 1 < numFrames) s += onset[idx + 1] * 0.5;
        if (idx > 0) s += onset[idx - 1] * 0.5;
      }
    }
    if (s > bestOffsetScore) {
      bestOffsetScore = s;
      bestOffset = phase / frameRate;
    }
  }

  const beatSec = 60 / bestBpm;
  const absoluteOffset = (startSec + bestOffset) % beatSec;

  return {
    bpm: bestBpm,
    firstBeatSec: Math.round(absoluteOffset * 1000) / 1000,
  };
}
