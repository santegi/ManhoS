// Built-in procedural club crate rendered offline via Web Audio API.
// Produces crisp, looping 16-bar electronic tracks with punchy drums,
// basslines, chords, and leads so both decks are immediately playable and scratchable.

export const BUILT_IN_TRACKS = [
  {
    id: 'midnight-velvet',
    title: 'Midnight Velvet',
    artist: 'K. Solano',
    genre: 'Deep House',
    bpm: 124,
    key: '8A · Am',
    bars: 16,
    accent: '#38bdf8',
    style: 'deepHouse',
    rootMidi: 45, // A2
  },
  {
    id: 'glass-horizon',
    title: 'Glass Horizon',
    artist: 'Maren Voss',
    genre: 'Melodic Tech',
    bpm: 126,
    key: '7A · Dm',
    bars: 16,
    accent: '#f59e0b',
    style: 'melodicTech',
    rootMidi: 38, // D2
  },
  {
    id: 'subway-pulse',
    title: 'Subway Pulse',
    artist: 'D. Lindholm',
    genre: 'Minimal Dub',
    bpm: 122,
    key: '6A · Gm',
    bars: 16,
    accent: '#10b981',
    style: 'minimalDub',
    rootMidi: 43, // G2
  },
  {
    id: 'amber-circuit',
    title: 'Amber Circuit',
    artist: 'Nadia Reyes',
    genre: 'Club Breaks',
    bpm: 128,
    key: '4A · Fm',
    bars: 16,
    accent: '#fb7185',
    style: 'clubBreaks',
    rootMidi: 41, // F2
  },
  {
    id: 'nocturne-drive',
    title: 'Nocturne Drive',
    artist: 'Tomasz K.',
    genre: 'Peak Techno',
    bpm: 130,
    key: '5A · Cm',
    bars: 16,
    accent: '#a78bfa',
    style: 'techno',
    rootMidi: 36, // C2
  },
  {
    id: 'gold-dust',
    title: 'Gold Dust',
    artist: 'Celine Park',
    genre: 'Nu-Disco',
    bpm: 118,
    key: '9A · Em',
    bars: 16,
    accent: '#eab308',
    style: 'nuDisco',
    rootMidi: 40, // E2
  },
];

const midiToFreq = (m) => 440 * Math.pow(2, (m - 69) / 12);

// Deterministic pseudo-random for crisp hi-hat / clap noise buffers
function createNoiseBuffer(ctx, duration = 0.6) {
  const length = Math.floor(ctx.sampleRate * duration);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 1073741823.5 - 1;
  };
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      data[i] = rand();
    }
  }
  return buffer;
}

function scheduleKick(ctx, dest, time, gainAmt = 0.92, punch = 155, endFreq = 42, decay = 0.28) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(punch, time);
  osc.frequency.exponentialRampToValueAtTime(endFreq, time + 0.065);
  osc.frequency.exponentialRampToValueAtTime(34, time + decay);

  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(gainAmt, time + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.001, time + decay);

  osc.connect(gain);
  gain.connect(dest);
  osc.start(time);
  osc.stop(time + decay + 0.02);

  // Subtle click transient for club clarity
  const click = ctx.createOscillator();
  const cGain = ctx.createGain();
  click.type = 'triangle';
  click.frequency.setValueAtTime(1100, time);
  click.frequency.exponentialRampToValueAtTime(160, time + 0.016);
  cGain.gain.setValueAtTime(0.18 * gainAmt, time);
  cGain.gain.exponentialRampToValueAtTime(0.001, time + 0.018);
  click.connect(cGain);
  cGain.connect(dest);
  click.start(time);
  click.stop(time + 0.022);
}

function scheduleClap(ctx, dest, noiseBuf, time, gainAmt = 0.34, filterFreq = 1650) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(filterFreq, time);
  bp.Q.setValueAtTime(1.1, time);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, time);
  // Multi-tap clap transient
  gain.gain.linearRampToValueAtTime(gainAmt, time + 0.003);
  gain.gain.exponentialRampToValueAtTime(gainAmt * 0.25, time + 0.012);
  gain.gain.linearRampToValueAtTime(gainAmt * 0.9, time + 0.018);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.145);

  src.connect(bp);
  bp.connect(gain);
  gain.connect(dest);
  src.start(time);
  src.stop(time + 0.17);
}

function scheduleHat(ctx, dest, noiseBuf, time, gainAmt = 0.16, open = false) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.setValueAtTime(open ? 6800 : 8600, time);

  const decay = open ? 0.17 : 0.042;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(gainAmt, time + 0.002);
  gain.gain.exponentialRampToValueAtTime(0.001, time + decay);

  src.connect(hp);
  hp.connect(gain);
  gain.connect(dest);
  src.start(time);
  src.stop(time + decay + 0.02);
}

function scheduleBass(ctx, dest, time, dur, midi, cutoff = 520, gainAmt = 0.4, wave = 'sawtooth') {
  const osc = ctx.createOscillator();
  const sub = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  const freq = midiToFreq(midi);
  osc.type = wave;
  osc.frequency.setValueAtTime(freq, time);
  sub.type = 'sine';
  sub.frequency.setValueAtTime(freq * 0.5, time);

  filter.type = 'lowpass';
  filter.Q.setValueAtTime(3.2, time);
  filter.frequency.setValueAtTime(cutoff * 2.1, time);
  filter.frequency.exponentialRampToValueAtTime(Math.max(120, cutoff * 0.45), time + dur * 0.85);

  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(gainAmt, time + 0.008);
  gain.gain.exponentialRampToValueAtTime(gainAmt * 0.55, time + dur * 0.45);
  gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

  osc.connect(filter);
  sub.connect(filter);
  filter.connect(gain);
  gain.connect(dest);

  osc.start(time);
  sub.start(time);
  osc.stop(time + dur + 0.02);
  sub.stop(time + dur + 0.02);
}

function scheduleChordStab(ctx, dest, time, dur, midis, cutoff = 1800, gainAmt = 0.14, wave = 'sawtooth') {
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  filter.type = 'lowpass';
  filter.Q.setValueAtTime(2.0, time);
  filter.frequency.setValueAtTime(cutoff * 1.6, time);
  filter.frequency.exponentialRampToValueAtTime(Math.max(320, cutoff * 0.35), time + dur);

  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(gainAmt, time + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

  filter.connect(gain);
  gain.connect(dest);

  midis.forEach((m, idx) => {
    const osc = ctx.createOscillator();
    osc.type = wave;
    osc.frequency.setValueAtTime(midiToFreq(m), time);
    osc.detune.setValueAtTime((idx - 1) * 7, time);
    osc.connect(filter);
    osc.start(time);
    osc.stop(time + dur + 0.03);
  });
}

function schedulePluck(ctx, dest, time, dur, midi, gainAmt = 0.14, panVal = 0) {
  const osc = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  const pan = ctx.createStereoPanner();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(midiToFreq(midi), time);

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(3400, time);
  filter.frequency.exponentialRampToValueAtTime(520, time + dur);

  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(gainAmt, time + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

  pan.pan.setValueAtTime(panVal, time);
  osc.connect(filter);
  filter.connect(gain);
  gain.connect(pan);
  pan.connect(dest);
  osc.start(time);
  osc.stop(time + dur + 0.02);
}

const trackBufferCache = new Map();

export async function renderBuiltInTrack(trackMeta) {
  if (trackBufferCache.has(trackMeta.id)) {
    return trackBufferCache.get(trackMeta.id);
  }

  const sampleRate = 44100;
  const beatDur = 60 / trackMeta.bpm;
  const stepDur = beatDur / 4; // 16th note
  const totalBeats = trackMeta.bars * 4;
  const duration = totalBeats * beatDur;
  const totalFrames = Math.ceil(duration * sampleRate);

  const offline = new OfflineAudioContext(2, totalFrames, sampleRate);
  const master = offline.createGain();
  master.gain.value = 0.85;

  const comp = offline.createDynamicsCompressor();
  comp.threshold.value = -10;
  comp.knee.value = 14;
  comp.ratio.value = 4.5;
  comp.attack.value = 0.004;
  comp.release.value = 0.12;

  master.connect(comp);
  comp.connect(offline.destination);

  // Subtle stereo delay send for melodic depth
  const delayL = offline.createDelay(1.0);
  const delayR = offline.createDelay(1.0);
  delayL.delayTime.value = beatDur * 0.75;
  delayR.delayTime.value = beatDur * 0.5;
  const fbL = offline.createGain();
  const fbR = offline.createGain();
  fbL.gain.value = 0.34;
  fbR.gain.value = 0.3;
  const delayLP = offline.createBiquadFilter();
  delayLP.type = 'lowpass';
  delayLP.frequency.value = 2200;
  const delayOut = offline.createGain();
  delayOut.gain.value = 0.28;
  const panL = offline.createStereoPanner();
  const panR = offline.createStereoPanner();
  panL.pan.value = -0.65;
  panR.pan.value = 0.65;

  const fxSend = offline.createGain();
  fxSend.gain.value = 0.65;
  fxSend.connect(delayL);
  fxSend.connect(delayR);
  delayL.connect(fbL);
  fbL.connect(delayLP);
  delayR.connect(fbR);
  fbR.connect(delayLP);
  delayLP.connect(delayL);
  delayL.connect(panL);
  delayR.connect(panR);
  panL.connect(delayOut);
  panR.connect(delayOut);
  delayOut.connect(master);

  const noiseBuf = createNoiseBuffer(offline, 0.7);
  const root = trackMeta.rootMidi;
  const minor = [0, 3, 7, 10];
  const chords = [
    [0, 3, 7, 10],
    [-4, 0, 3, 7],
    [-2, 2, 5, 10],
    [-5, 0, 3, 7],
  ];

  for (let bar = 0; bar < trackMeta.bars; bar++) {
    const chord = chords[Math.floor(bar / 4) % chords.length];
    const barTime = bar * beatDur * 4;
    const isBreakBar = bar === 7 || bar === 15;
    const isFullBar = bar >= 4;

    for (let step = 0; step < 16; step++) {
      const swing = step % 2 === 1 && (trackMeta.style === 'deepHouse' || trackMeta.style === 'nuDisco')
        ? stepDur * 0.14
        : 0;
      const t = barTime + step * stepDur + swing;
      if (t >= duration) continue;

      if (trackMeta.style === 'deepHouse') {
        if (step % 4 === 0 && !(isBreakBar && step >= 12)) {
          scheduleKick(offline, master, t, 0.92, 138, 44, 0.3);
        }
        if ((step === 4 || step === 12) && !isBreakBar) {
          scheduleClap(offline, master, noiseBuf, t, 0.28, 1550);
        }
        if (step % 4 === 2) {
          scheduleHat(offline, master, noiseBuf, t, 0.16, true);
        } else if (step % 2 === 1 && isFullBar) {
          scheduleHat(offline, master, noiseBuf, t, 0.06, false);
        }
        if (step === 2 || step === 6 || step === 10 || step === 14) {
          const bMidi = root + chord[0];
          scheduleBass(offline, master, t, stepDur * 1.85, bMidi, isFullBar ? 580 : 380, 0.42, 'sawtooth');
        }
        if (step === 0 || step === 10) {
          const stabMidis = chord.map((n) => root + 24 + n);
          scheduleChordStab(offline, fxSend, t, beatDur * 0.65, stabMidis, bar >= 8 ? 2100 : 1200, 0.13);
          scheduleChordStab(offline, master, t, beatDur * 0.55, stabMidis, bar >= 8 ? 1900 : 1100, 0.12);
        }
      } else if (trackMeta.style === 'melodicTech') {
        if (step % 4 === 0) {
          scheduleKick(offline, master, t, 0.95, 165, 42, 0.26);
        }
        if (step === 4 || step === 12) {
          scheduleClap(offline, master, noiseBuf, t, 0.32, 1950);
        }
        if (step % 2 === 1) {
          scheduleHat(offline, master, noiseBuf, t, step % 4 === 2 ? 0.16 : 0.08, step === 2 || step === 10);
        }
        if (step % 2 === 0 && step !== 0) {
          const arpNote = root + 24 + minor[(step / 2 + bar) % minor.length] + (step > 8 ? 12 : 0);
          schedulePluck(offline, fxSend, t, stepDur * 1.4, arpNote, 0.14, step % 4 === 0 ? -0.4 : 0.4);
          schedulePluck(offline, master, t, stepDur * 1.1, arpNote, 0.09, step % 4 === 0 ? -0.4 : 0.4);
        }
        if (step === 0 || step === 3 || step === 6 || step === 10 || step === 14) {
          scheduleBass(offline, master, t, stepDur * 1.45, root + chord[0], 680, 0.42, 'sawtooth');
        }
      } else if (trackMeta.style === 'minimalDub') {
        if (step % 4 === 0 && !(isBreakBar && step === 12)) {
          scheduleKick(offline, master, t, 0.9, 128, 41, 0.32);
        }
        if (step === 12 || (bar % 2 === 1 && step === 14)) {
          scheduleClap(offline, master, noiseBuf, t, 0.22, 1300);
        }
        if (step % 4 === 2) {
          scheduleHat(offline, master, noiseBuf, t, 0.13, true);
        } else if (step % 2 === 0) {
          scheduleHat(offline, master, noiseBuf, t, 0.04, false);
        }
        if (step === 0 || step === 6 || step === 11) {
          scheduleBass(offline, master, t, stepDur * 2.1, root + (step === 11 ? 7 : 0), 340, 0.46, 'triangle');
        }
        if (step === 3 || (bar % 2 === 1 && step === 9)) {
          const dubMidis = minor.map((n) => root + 24 + n);
          scheduleChordStab(offline, fxSend, t, beatDur * 0.45, dubMidis, 1100, 0.18, 'triangle');
          scheduleChordStab(offline, master, t, beatDur * 0.35, dubMidis, 1000, 0.12, 'triangle');
        }
      } else if (trackMeta.style === 'clubBreaks') {
        // Broken syncopated kick pattern
        if (step === 0 || step === 6 || step === 10) {
          scheduleKick(offline, master, t, 0.94, 158, 44, 0.25);
        }
        if (step === 4 || step === 12 || (isBreakBar && step === 14)) {
          scheduleClap(offline, master, noiseBuf, t, 0.38, 1750);
        }
        if (step % 2 === 0) {
          scheduleHat(offline, master, noiseBuf, t, step === 2 || step === 14 ? 0.15 : 0.08, step === 14);
        } else if (isFullBar) {
          scheduleHat(offline, master, noiseBuf, t, 0.055, false);
        }
        if (step === 0 || step === 3 || step === 6 || step === 10 || step === 13) {
          scheduleBass(offline, master, t, stepDur * 1.5, root + chord[0] + (step === 13 ? 3 : 0), 820, 0.4, 'square');
        }
        if (bar >= 4 && (step === 0 || step === 6 || step === 12)) {
          schedulePluck(offline, fxSend, t, stepDur * 1.8, root + 24 + chord[step % 4], 0.15, step % 2 === 0 ? -0.3 : 0.3);
        }
      } else if (trackMeta.style === 'techno') {
        if (step % 4 === 0 && !(bar === 15 && step >= 12)) {
          scheduleKick(offline, master, t, 0.98, 178, 39, 0.27);
        }
        if (step % 4 === 2) {
          scheduleHat(offline, master, noiseBuf, t, 0.18, true);
        }
        if (step === 4 || step === 12) {
          scheduleClap(offline, master, noiseBuf, t, 0.34, 2100);
        }
        // Rolling 16th-note techno bass rumble
        if (step % 4 !== 0) {
          scheduleBass(offline, master, t, stepDur * 0.92, root + (step === 15 ? 3 : 0), isFullBar ? 620 : 390, 0.36, 'sawtooth');
        }
        if (isFullBar && (step === 3 || step === 9 || step === 14)) {
          scheduleChordStab(offline, fxSend, t, stepDur * 1.2, [root + 24, root + 27, root + 31], 2400, 0.14, 'square');
          scheduleChordStab(offline, master, t, stepDur * 0.9, [root + 24, root + 27, root + 31], 2100, 0.09, 'square');
        }
      } else {
        // Nu-Disco groove
        if (step % 4 === 0) {
          scheduleKick(offline, master, t, 0.88, 145, 48, 0.24);
        }
        if (step === 4 || step === 12) {
          scheduleClap(offline, master, noiseBuf, t, 0.32, 1850);
        }
        if (step % 2 === 0) {
          scheduleHat(offline, master, noiseBuf, t, step % 4 === 2 ? 0.16 : 0.075, step % 4 === 2);
        }
        const discoLine = [0, 0, 12, 0, 3, 7, 10, 7, 0, 0, 12, 3, 5, 7, 10, 12];
        if (step % 2 === 0 || step === 7 || step === 15) {
          scheduleBass(offline, master, t, stepDur * 1.15, root + discoLine[step], 950, 0.34, 'sawtooth');
        }
        if (step === 2 || step === 6 || step === 10 || step === 14) {
          const dChord = chord.map((n) => root + 24 + n);
          scheduleChordStab(offline, master, t, stepDur * 1.3, dChord, 2600, 0.13, 'sawtooth');
          scheduleChordStab(offline, fxSend, t, stepDur * 1.2, dChord, 2200, 0.08, 'triangle');
        }
      }
    }
  }

  const rendered = await offline.startRendering();
  trackBufferCache.set(trackMeta.id, rendered);
  return rendered;
}
