import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronUp,
  ChevronDown,
  Disc3,
  RotateCw,
  SlidersHorizontal,
  CloudRain,
  Sparkles,
  Upload,
  Bookmark,
  X,
} from 'lucide-react';
import { SKINS } from './skins.js';
import { audioEngine } from './audio/audioEngine.js';
import { BUILT_IN_TRACKS, renderBuiltInTrack } from './audio/demoTracks.js';
import {
  saveLibraryTrack,
  getAllLibraryTracks,
  deleteLibraryTrack,
} from './utils/indexedDbLibrary.js';
import { extractAudioSources } from './utils/playlistExtractor.js';
import { TopBar } from './components/TopBar.jsx';
import { Deck } from './components/Deck.jsx';
import { Mixer } from './components/Mixer.jsx';
import { TrackCrate } from './components/TrackCrate.jsx';
import { WeatherOverlay, WEATHER_OPTIONS } from './components/WeatherOverlay.jsx';
import { BeatDancers } from './components/BeatDancers.jsx';
import { TenBandEqModal } from './components/TenBandEqModal.jsx';
import { OfflineIndicator } from './components/OfflineIndicator.jsx';
import { PresetsModal } from './components/PresetsModal.jsx';
import {
  buildPresetSnapshot,
  parseImportedPresets,
  readPresets,
  subscribePresetSync,
  writePresets,
} from './utils/presetStorage.js';

const createInitialDeckState = () => ({
  track: null,
  loading: false,
  waveform: null,
  duration: 0,
  bpm: 0,
  firstBeatSec: 0,
  rate: 1.0,
  pitchRange: 8,
  currentSec: 0,
  playing: false,
  scratching: false,
  slipMode: false,
  motorBrake: false,
  hotCues: [null, null, null, null],
  cuePointSec: 0,
  loop: { active: false, beats: 0, startSec: 0, endSec: 0 },
});

const createInitialMixerState = () => ({
  A: {
    trim: 1.0,
    high: 0,
    mid: 0,
    low: 0,
    kills: { high: false, mid: false, low: false },
    filter: 0,
    fader: 0.9,
    pfl: false,
  },
  B: {
    trim: 1.0,
    high: 0,
    mid: 0,
    low: 0,
    kills: { high: false, mid: false, low: false },
    filter: 0,
    fader: 0.9,
    pfl: false,
  },
  crossfader: 0,
  crossCurve: 'smooth',
  master: 0.85,
  cueMix: 0.65,
});

const SHORTCUTS = [
  { key: 'Q / P', action: 'Play or pause Deck A / B' },
  { key: 'W / O', action: 'Cue jump Deck A / B' },
  { key: 'E / I', action: 'Beat-sync Deck A / B' },
  { key: '1–4', action: 'Trigger or set Hot Cues (Deck A)' },
  { key: '7–0', action: 'Trigger or set Hot Cues (Deck B)' },
  { key: '← / →', action: 'Nudge crossfader left / right' },
  { key: 'C', action: 'Toggle Track Crate / Library drawer' },
  { key: 'Double-click', action: 'Reset any knob, fader, or crossfader' },
];

function getDeviceOrientationState() {
  if (typeof window === 'undefined') {
    return { width: 1280, height: 800, isLandscape: true };
  }
  const width = window.innerWidth;
  const height = window.innerHeight;
  const mediaLandscape = window.matchMedia
    ? window.matchMedia('(orientation: landscape)').matches
    : width >= height;
  const angle = window.screen?.orientation?.angle;
  const isLandscape =
    typeof angle === 'number' && width < 1024
      ? angle === 90 || angle === 270 || width >= height
      : mediaLandscape || width >= height;

  return { width, height, isLandscape };
}

export default function App() {
  const [skinId, setSkinId] = useState(() => {
    try {
      const saved = localStorage.getItem('velour-decks-skin');
      if (saved && SKINS[saved]) return saved;
    } catch {
      // Ignore
    }
    const bodySkin = typeof document !== 'undefined' ? document.body?.dataset?.skin : null;
    return bodySkin && SKINS[bodySkin] ? bodySkin : 'diamond-liquid';
  });
  const skin = SKINS[skinId] || SKINS['diamond-liquid'];

  const [weather, setWeather] = useState(() => {
    try {
      return localStorage.getItem('glasskit-weather') || 'clear';
    } catch {
      return 'clear';
    }
  });
  const [showDancers, setShowDancers] = useState(false);
  const [showEqModal, setShowEqModal] = useState(false);
  const [masterEq, setMasterEq] = useState(() => new Array(10).fill(0));

  const [viewport, setViewport] = useState(getDeviceOrientationState);
  const [viewMode, setViewMode] = useState('auto');
  const [activeSingleDeck, setActiveSingleDeck] = useState('A');

  const [tracks, setTracks] = useState(BUILT_IN_TRACKS);
  const [deckA, setDeckA] = useState(createInitialDeckState);
  const [deckB, setDeckB] = useState(createInitialDeckState);
  const [mixer, setMixer] = useState(createInitialMixerState);
  const [meters, setMeters] = useState({ A: 0, B: 0, master: 0 });
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showPresetsModal, setShowPresetsModal] = useState(false);
  const [presets, setPresets] = useState(() => readPresets());
  const [crateOpen, setCrateOpen] = useState(false);
  const [toast, setToast] = useState(null);

  const localBuffersRef = useRef(new Map());
  const rawBuffersRef = useRef(new Map());
  const deckARef = useRef(deckA);
  const deckBRef = useRef(deckB);
  const meterRef = useRef({ A: 0, B: 0, master: 0 });
  const toastTimerRef = useRef(null);
  const preNudgeRateRef = useRef({ A: 1, B: 1 });
  const engineReadyRef = useRef(false);
  const initialLoadDoneRef = useRef(false);

  useEffect(() => {
    const updateViewport = () => setViewport(getDeviceOrientationState());
    const handleRotate = () => {
      setViewMode('auto');
      updateViewport();
    };
    window.addEventListener('resize', updateViewport);
    window.addEventListener('orientationchange', handleRotate);
    if (window.screen?.orientation?.addEventListener) {
      window.screen.orientation.addEventListener('change', handleRotate);
    }
    return () => {
      window.removeEventListener('resize', updateViewport);
      window.removeEventListener('orientationchange', handleRotate);
      if (window.screen?.orientation?.removeEventListener) {
        window.screen.orientation.removeEventListener('change', handleRotate);
      }
    };
  }, []);

  useEffect(() => {
    deckARef.current = deckA;
  }, [deckA]);

  useEffect(() => {
    deckBRef.current = deckB;
  }, [deckB]);

  useEffect(() => {
    document.body.setAttribute('data-skin', skinId);
    try {
      localStorage.setItem('velour-decks-skin', skinId);
    } catch {
      // Ignore
    }
  }, [skinId]);

  useEffect(() => {
    try {
      localStorage.setItem('glasskit-weather', weather);
    } catch {
      // Ignore
    }
  }, [weather]);

  // Hydrate saved tracks from IndexedDB library
  useEffect(() => {
    let mounted = true;
    getAllLibraryTracks().then((savedRows) => {
      if (!mounted || !savedRows.length) return;
      const restored = savedRows.map((row) => {
        if (row.arrayBuffer) {
          rawBuffersRef.current.set(row.id, row.arrayBuffer);
        }
        return {
          id: row.id,
          title: row.title,
          artist: row.artist,
          genre: row.genre,
          bpm: row.bpm || 0,
          key: row.key || '',
          sourceUrl: row.sourceUrl || null,
          isLocal: Boolean(row.isLocal),
          isRemote: Boolean(row.isRemote),
        };
      });
      setTracks((prev) => {
        const existingIds = new Set(prev.map((t) => t.id));
        const uniqueRestored = restored.filter((t) => !existingIds.has(t.id));
        return [...uniqueRestored, ...prev];
      });
    });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    return subscribePresetSync((synced) => setPresets(synced));
  }, []);

  const showNotice = useCallback((message, tone = 'info') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message, tone });
    toastTimerRef.current = setTimeout(() => setToast(null), 2600);
  }, []);

  const setDeckState = useCallback((deckId, updater) => {
    if (deckId === 'A') {
      setDeckA(updater);
    } else {
      setDeckB(updater);
    }
  }, []);

  const attachDeckListeners = useCallback(() => {
    if (engineReadyRef.current) return;
    engineReadyRef.current = true;

    ['A', 'B'].forEach((id) => {
      const ch = audioEngine.getDeck(id);
      if (!ch) return;
      ch.subscribe((msg) => {
        if (msg.type === 'ended') {
          setDeckState(id, (prev) => ({ ...prev, playing: false }));
          return;
        }
        const rawPeak = Math.max(msg.peakL || 0, msg.peakR || 0);
        meterRef.current[id] = Math.max(rawPeak, meterRef.current[id] * 0.84);
        const sec = ch.sampleRate ? msg.frame / ch.sampleRate : 0;
        setDeckState(id, (prev) => ({
          ...prev,
          currentSec: sec,
          playing: msg.playing,
          scratching: msg.scratching,
        }));
      });
    });
  }, [setDeckState]);

  const loadTrackToDeck = useCallback(
    async (track, deckId, silent = false) => {
      setDeckState(deckId, (prev) => ({ ...prev, loading: true }));
      try {
        await audioEngine.ensureReady();
        attachDeckListeners();

        let audioBuffer = localBuffersRef.current.get(track.id) || null;

        if (!audioBuffer) {
          if (track.isLocal) {
            if (track.file) {
              audioBuffer = await audioEngine.decodeAudioFile(track.file);
            } else if (rawBuffersRef.current.has(track.id)) {
              audioBuffer = await audioEngine.decodeAudioArrayBuffer(
                rawBuffersRef.current.get(track.id)
              );
            }
          } else if (track.isRemote && track.sourceUrl) {
            const decoded = await audioEngine.decodeAudioUrl(track.sourceUrl);
            audioBuffer = decoded.audioBuffer;
            rawBuffersRef.current.set(track.id, decoded.rawBuffer);
            saveLibraryTrack({ ...track, arrayBuffer: decoded.rawBuffer });
          } else {
            audioBuffer = await renderBuiltInTrack(track);
          }

          if (audioBuffer) {
            localBuffersRef.current.set(track.id, audioBuffer);
          }
        }

        if (!audioBuffer) {
          throw new Error('Could not decode audio buffer.');
        }

        const deckChannel = audioEngine.getDeck(deckId);
        const info = await deckChannel.loadBuffer(audioBuffer, {
          bpm: track.isLocal || track.isRemote ? undefined : track.bpm,
          firstBeatSec: 0,
        });

        if ((track.isLocal || track.isRemote) && info.bpm) {
          setTracks((prev) =>
            prev.map((t) => (t.id === track.id ? { ...t, bpm: info.bpm } : t))
          );
          if (rawBuffersRef.current.has(track.id)) {
            saveLibraryTrack({
              ...track,
              bpm: info.bpm,
              arrayBuffer: rawBuffersRef.current.get(track.id),
            });
          }
        }

        setDeckState(deckId, (prev) => ({
          ...prev,
          track: { ...track, bpm: info.bpm },
          loading: false,
          waveform: info.waveform,
          duration: info.duration,
          bpm: info.bpm,
          firstBeatSec: info.firstBeatSec,
          currentSec: 0,
          playing: false,
          scratching: false,
          hotCues: [null, null, null, null],
          cuePointSec: 0,
          loop: { active: false, beats: 0, startSec: 0, endSec: 0 },
        }));

        if (!silent) {
          showNotice(`Loaded "${track.title}" onto Deck ${deckId}`);
        }
      } catch (err) {
        console.error(err);
        setDeckState(deckId, (prev) => ({ ...prev, loading: false }));
        showNotice(err?.message || `Could not load "${track.title}".`, 'error');
      }
    },
    [attachDeckListeners, setDeckState, showNotice]
  );

  useEffect(() => {
    if (initialLoadDoneRef.current) return;
    initialLoadDoneRef.current = true;
    loadTrackToDeck(BUILT_IN_TRACKS[0], 'A', true);
    loadTrackToDeck(BUILT_IN_TRACKS[1], 'B', true);
  }, [loadTrackToDeck]);

  useEffect(() => {
    let rafId = null;
    const tick = () => {
      const mPeak = audioEngine.getMasterMeter();
      meterRef.current.master = Math.max(mPeak, meterRef.current.master * 0.86);
      meterRef.current.A *= 0.9;
      meterRef.current.B *= 0.9;
      setMeters({
        A: meterRef.current.A,
        B: meterRef.current.B,
        master: meterRef.current.master,
      });
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const handleTogglePlay = useCallback(
    async (deckId) => {
      await audioEngine.ensureReady();
      attachDeckListeners();
      const ch = audioEngine.getDeck(deckId);
      const state = deckId === 'A' ? deckARef.current : deckBRef.current;
      if (!ch || !state.duration) return;
      if (state.playing) {
        ch.pause(state.motorBrake);
        setDeckState(deckId, (prev) => ({ ...prev, playing: false }));
      } else {
        ch.play();
        setDeckState(deckId, (prev) => ({ ...prev, playing: true }));
      }
    },
    [attachDeckListeners, setDeckState]
  );

  const handleCueDown = useCallback(
    async (deckId) => {
      await audioEngine.ensureReady();
      const ch = audioEngine.getDeck(deckId);
      const state = deckId === 'A' ? deckARef.current : deckBRef.current;
      if (!ch || !state.duration) return;

      if (!state.playing) {
        if (Math.abs(state.currentSec - state.cuePointSec) > 0.08) {
          setDeckState(deckId, (prev) => ({ ...prev, cuePointSec: prev.currentSec }));
          showNotice(`Deck ${deckId} cue set`);
        } else {
          ch.play();
        }
      } else {
        ch.pause(false);
        ch.seekSeconds(state.cuePointSec);
        setDeckState(deckId, (prev) => ({
          ...prev,
          playing: false,
          currentSec: state.cuePointSec,
        }));
      }
    },
    [setDeckState, showNotice]
  );

  const handleCueUp = useCallback((deckId) => {
    const ch = audioEngine.getDeck(deckId);
    const state = deckId === 'A' ? deckARef.current : deckBRef.current;
    if (!ch || !state.duration) return;
    if (!state.playing && ch.playing) {
      ch.pause(false);
      ch.seekSeconds(state.cuePointSec);
    }
  }, []);

  const handleSync = useCallback(
    async (slaveId) => {
      await audioEngine.ensureReady();
      const masterId = slaveId === 'A' ? 'B' : 'A';
      const result = audioEngine.syncDeckTo(slaveId, masterId);
      if (!result) return;
      setDeckState(slaveId, (prev) => ({ ...prev, rate: result.rate }));
      showNotice(`Deck ${slaveId} synced to ${result.effectiveBpm.toFixed(1)} BPM`);
    },
    [setDeckState, showNotice]
  );

  const handleSeek = useCallback(
    (deckId, norm) => {
      const ch = audioEngine.getDeck(deckId);
      const state = deckId === 'A' ? deckARef.current : deckBRef.current;
      if (!ch || !state.duration) return;
      const targetSec = Math.max(0, Math.min(state.duration, norm * state.duration));
      ch.seekSeconds(targetSec);
      setDeckState(deckId, (prev) => ({ ...prev, currentSec: targetSec }));
    },
    [setDeckState]
  );

  const handleRateChange = useCallback(
    (deckId, rate) => {
      const ch = audioEngine.getDeck(deckId);
      const clamped = Math.max(0.5, Math.min(1.75, rate));
      if (ch) ch.setRate(clamped);
      setDeckState(deckId, (prev) => ({ ...prev, rate: clamped }));
    },
    [setDeckState]
  );

  const handleNudgeStart = useCallback((deckId, dir) => {
    const ch = audioEngine.getDeck(deckId);
    const state = deckId === 'A' ? deckARef.current : deckBRef.current;
    if (!ch) return;
    preNudgeRateRef.current[deckId] = state.rate;
    ch.setRate(state.rate * (1 + dir * 0.035));
  }, []);

  const handleNudgeEnd = useCallback((deckId) => {
    const ch = audioEngine.getDeck(deckId);
    if (!ch) return;
    ch.setRate(preNudgeRateRef.current[deckId]);
  }, []);

  const handleScratchStart = useCallback(
    async (deckId) => {
      await audioEngine.ensureReady();
      attachDeckListeners();
      const ch = audioEngine.getDeck(deckId);
      if (ch) ch.scratchStart();
      setDeckState(deckId, (prev) => ({ ...prev, scratching: true }));
    },
    [attachDeckListeners, setDeckState]
  );

  const handleScratchMove = useCallback((deckId, targetSec) => {
    const ch = audioEngine.getDeck(deckId);
    if (ch) ch.scratchMoveSeconds(targetSec);
  }, []);

  const handleScratchEnd = useCallback(
    (deckId, velocity) => {
      const ch = audioEngine.getDeck(deckId);
      if (ch) ch.scratchEnd(velocity);
      setDeckState(deckId, (prev) => ({ ...prev, scratching: false }));
    },
    [setDeckState]
  );

  const handleHotCue = useCallback(
    async (deckId, slot, clear) => {
      await audioEngine.ensureReady();
      const ch = audioEngine.getDeck(deckId);
      const state = deckId === 'A' ? deckARef.current : deckBRef.current;
      if (!ch || !state.duration) return;

      if (clear) {
        setDeckState(deckId, (prev) => {
          const next = [...prev.hotCues];
          next[slot] = null;
          return { ...prev, hotCues: next };
        });
        return;
      }

      const existing = state.hotCues[slot];
      if (existing == null) {
        setDeckState(deckId, (prev) => {
          const next = [...prev.hotCues];
          next[slot] = prev.currentSec;
          return { ...prev, hotCues: next };
        });
        showNotice(`Deck ${deckId} Hot Cue ${slot + 1} set`);
      } else {
        ch.seekSeconds(existing);
        setDeckState(deckId, (prev) => ({ ...prev, currentSec: existing }));
      }
    },
    [setDeckState, showNotice]
  );

  const handleLoopToggle = useCallback(
    (deckId, beats) => {
      const ch = audioEngine.getDeck(deckId);
      const state = deckId === 'A' ? deckARef.current : deckBRef.current;
      if (!ch || !state.duration) return;

      if (!beats || (state.loop.active && state.loop.beats === beats)) {
        ch.setLoopSeconds(false, 0, 0);
        setDeckState(deckId, (prev) => ({
          ...prev,
          loop: { active: false, beats: 0, startSec: 0, endSec: 0 },
        }));
        return;
      }

      const beatSec = 60 / Math.max(40, state.bpm);
      const startSec = state.currentSec;
      const endSec = Math.min(state.duration - 0.02, startSec + beatSec * beats);
      ch.setLoopSeconds(true, startSec, endSec);
      setDeckState(deckId, (prev) => ({
        ...prev,
        loop: { active: true, beats, startSec, endSec },
      }));
    },
    [setDeckState]
  );

  const handleSlipToggle = useCallback(
    (deckId) => {
      const ch = audioEngine.getDeck(deckId);
      setDeckState(deckId, (prev) => {
        const next = !prev.slipMode;
        if (ch) ch.setSlipMode(next);
        return { ...prev, slipMode: next };
      });
    },
    [setDeckState]
  );

  const handleBrakeToggle = useCallback(
    (deckId) => {
      const ch = audioEngine.getDeck(deckId);
      setDeckState(deckId, (prev) => {
        const next = !prev.motorBrake;
        if (ch) ch.setMotorBrake(next);
        return { ...prev, motorBrake: next };
      });
    },
    [setDeckState]
  );

  const handleChannelChange = useCallback(async (deckId, param, value) => {
    await audioEngine.ensureReady();
    const ch = audioEngine.getDeck(deckId);
    setMixer((prev) => {
      const nextCh = { ...prev[deckId], [param]: value };
      if (ch) {
        if (param === 'trim') ch.setTrim(value);
        if (param === 'fader') ch.setFader(value);
        if (param === 'filter') ch.setFilter(value);
        if (param === 'high' || param === 'mid' || param === 'low') {
          ch.setEq(param, nextCh.kills[param] ? -42 : value);
        }
      }
      return { ...prev, [deckId]: nextCh };
    });
  }, []);

  const handleKillToggle = useCallback(async (deckId, band) => {
    await audioEngine.ensureReady();
    const ch = audioEngine.getDeck(deckId);
    setMixer((prev) => {
      const nextKilled = !prev[deckId].kills[band];
      const nextCh = {
        ...prev[deckId],
        kills: { ...prev[deckId].kills, [band]: nextKilled },
      };
      if (ch) {
        ch.setEq(band, nextKilled ? -42 : nextCh[band]);
      }
      return { ...prev, [deckId]: nextCh };
    });
  }, []);

  const handlePflToggle = useCallback(async (deckId) => {
    await audioEngine.ensureReady();
    const ch = audioEngine.getDeck(deckId);
    setMixer((prev) => {
      const nextPfl = !prev[deckId].pfl;
      if (ch) ch.setPfl(nextPfl);
      return { ...prev, [deckId]: { ...prev[deckId], pfl: nextPfl } };
    });
  }, []);

  const handleCrossfaderChange = useCallback(
    (pos) => {
      const clamped = Math.max(-1, Math.min(1, pos));
      audioEngine.setCrossfader(clamped, mixer.crossCurve);
      setMixer((prev) => ({ ...prev, crossfader: clamped }));
    },
    [mixer.crossCurve]
  );

  const handleCurveChange = useCallback(
    (curve) => {
      audioEngine.setCrossfader(mixer.crossfader, curve);
      setMixer((prev) => ({ ...prev, crossCurve: curve }));
    },
    [mixer.crossfader]
  );

  const handleMasterChange = useCallback((val) => {
    audioEngine.setMasterVolume(val);
    setMixer((prev) => ({ ...prev, master: val }));
  }, []);

  const handleCueMixChange = useCallback((val) => {
    audioEngine.setCueMix(val);
    setMixer((prev) => ({ ...prev, cueMix: val }));
  }, []);

  const handleResetMixer = useCallback(() => {
    const fresh = createInitialMixerState();
    setMixer(fresh);
    audioEngine.setCrossfader(0, 'smooth');
    audioEngine.setMasterVolume(0.85);
    audioEngine.setCueMix(0.65);
    ['A', 'B'].forEach((id) => {
      const ch = audioEngine.getDeck(id);
      if (!ch) return;
      ch.setTrim(1.0);
      ch.setEq('high', 0);
      ch.setEq('mid', 0);
      ch.setEq('low', 0);
      ch.setFilter(0);
      ch.setFader(0.9);
      ch.setPfl(false);
    });
    showNotice('Mixer reset to neutral');
  }, [showNotice]);

  const handleChangeEqBand = useCallback(async (idx, db) => {
    await audioEngine.ensureReady();
    audioEngine.setMasterEqBand(idx, db);
    setMasterEq((prev) => {
      const next = [...prev];
      next[idx] = db;
      return next;
    });
  }, []);

  const handleApplyEqPreset = useCallback(async (gains) => {
    await audioEngine.ensureReady();
    audioEngine.setMasterEqAll(gains);
    setMasterEq([...gains]);
  }, []);

  const handleSavePreset = useCallback(
    (name, overwriteId = null) => {
      const snapshot = buildPresetSnapshot({
        id: overwriteId,
        name,
        skinId,
        weather,
        showDancers,
        masterEq,
        mixer,
        deckA: deckARef.current,
        deckB: deckBRef.current,
      });
      setPresets((prev) => {
        const next = overwriteId
          ? prev.map((item) => (item.id === overwriteId ? snapshot : item))
          : [snapshot, ...prev];
        writePresets(next);
        return next;
      });
      showNotice(
        overwriteId
          ? `Updated preset "${snapshot.name}"`
          : `Saved preset "${snapshot.name}"`
      );
    },
    [masterEq, mixer, showDancers, showNotice, skinId, weather]
  );

  const handleApplyPreset = useCallback(
    async (preset) => {
      if (preset.skinId && SKINS[preset.skinId]) {
        setSkinId(preset.skinId);
      }
      if (preset.weather) {
        setWeather(preset.weather);
      }
      if (typeof preset.showDancers === 'boolean') {
        setShowDancers(preset.showDancers);
      }

      const eqGains =
        Array.isArray(preset.masterEq) && preset.masterEq.length === 10
          ? preset.masterEq
          : new Array(10).fill(0);
      setMasterEq([...eqGains]);

      if (preset.mixer) {
        setMixer(preset.mixer);
      }

      try {
        await audioEngine.ensureReady();
        audioEngine.setMasterEqAll(eqGains);

        if (preset.mixer) {
          audioEngine.setCrossfader(preset.mixer.crossfader ?? 0, preset.mixer.crossCurve ?? 'smooth');
          audioEngine.setMasterVolume(preset.mixer.master ?? 0.85);
          audioEngine.setCueMix(preset.mixer.cueMix ?? 0.65);

          ['A', 'B'].forEach((id) => {
            const ch = audioEngine.getDeck(id);
            const chState = preset.mixer[id];
            if (!ch || !chState) return;
            ch.setTrim(chState.trim ?? 1.0);
            ch.setFader(chState.fader ?? 0.9);
            ch.setFilter(chState.filter ?? 0);
            ch.setPfl(Boolean(chState.pfl));
            ['high', 'mid', 'low'].forEach((band) => {
              ch.setEq(band, chState.kills?.[band] ? -42 : chState[band] ?? 0);
            });
          });
        }

        ['A', 'B'].forEach((id) => {
          const deckCfg = preset.decks?.[id];
          if (!deckCfg) return;
          const ch = audioEngine.getDeck(id);
          const targetRate = Math.max(0.5, Math.min(1.75, deckCfg.rate ?? 1.0));
          if (ch) {
            ch.setRate(targetRate);
            ch.setSlipMode(Boolean(deckCfg.slipMode));
            ch.setMotorBrake(Boolean(deckCfg.motorBrake));
          }
          setDeckState(id, (prev) => ({
            ...prev,
            rate: targetRate,
            pitchRange: deckCfg.pitchRange ?? prev.pitchRange,
            slipMode: Boolean(deckCfg.slipMode),
            motorBrake: Boolean(deckCfg.motorBrake),
            cuePointSec:
              typeof deckCfg.cuePointSec === 'number' && prev.duration
                ? Math.min(prev.duration, Math.max(0, deckCfg.cuePointSec))
                : prev.cuePointSec,
            hotCues: Array.isArray(deckCfg.hotCues) ? [...deckCfg.hotCues] : prev.hotCues,
          }));
        });
      } catch {
        // State is already applied in React even if Web Audio hasn't been unlocked by a gesture yet
      }

      setShowPresetsModal(false);
      showNotice(`Loaded preset "${preset.name}"`);
    },
    [setDeckState, showNotice]
  );

  const handleDeletePreset = useCallback(
    (id) => {
      setPresets((prev) => {
        const next = prev.filter((item) => item.id !== id);
        writePresets(next);
        return next;
      });
      showNotice('Deleted preset');
    },
    [showNotice]
  );

  const handleImportPresets = useCallback(
    (jsonText) => {
      try {
        const imported = parseImportedPresets(jsonText);
        if (!imported.length) {
          showNotice('No valid presets found in that JSON file.', 'error');
          return;
        }
        setPresets((prev) => {
          const byId = new Map(prev.map((p) => [p.id, p]));
          imported.forEach((p) => byId.set(p.id, p));
          const next = Array.from(byId.values()).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
          writePresets(next);
          return next;
        });
        showNotice(`Imported ${imported.length} preset${imported.length === 1 ? '' : 's'}`);
      } catch {
        showNotice('Could not parse preset JSON file.', 'error');
      }
    },
    [showNotice]
  );

  const handleUploadFiles = useCallback(
    async (files, targetDeckId = null) => {
      const added = [];
      for (const file of files) {
        if (!file.type.startsWith('audio/') && !/\.(mp3|wav|ogg|m4a|flac|aac|webm)$/i.test(file.name)) {
          continue;
        }
        const cleanTitle = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ');
        const id = `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const track = {
          id,
          title: cleanTitle,
          artist: 'Local File',
          genre: 'Local',
          bpm: 0,
          key: '',
          isLocal: true,
          file,
        };
        try {
          const arr = await file.arrayBuffer();
          rawBuffersRef.current.set(id, arr);
          saveLibraryTrack({ ...track, arrayBuffer: arr });
        } catch {
          // Non-fatal if IndexedDB fails
        }
        added.push(track);
      }

      if (added.length === 0) {
        showNotice('Please drop a valid audio file (MP3, WAV, OGG, M4A).', 'error');
        return;
      }

      setTracks((prev) => [...added, ...prev]);
      if (targetDeckId) {
        await loadTrackToDeck(added[0], targetDeckId);
      } else {
        showNotice(`Saved ${added.length} track${added.length === 1 ? '' : 's'} to IndexedDB library`);
      }
    },
    [loadTrackToDeck, showNotice]
  );

  const handleExtractSource = useCallback(
    async (input) => {
      try {
        const extracted = await extractAudioSources(input);
        if (!extracted.length) {
          showNotice('No playable audio links found in that source.', 'error');
          return false;
        }
        const formatted = extracted.map((item, idx) => ({
          id: `remote-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
          title: item.title || 'Remote Audio',
          artist: item.artist || 'Extracted',
          genre: item.genre || 'Web URL',
          bpm: 0,
          key: '',
          isRemote: true,
          sourceUrl: item.url,
        }));
        formatted.forEach((t) => saveLibraryTrack(t));
        setTracks((prev) => [...formatted, ...prev]);
        showNotice(`Extracted ${formatted.length} track${formatted.length === 1 ? '' : 's'} into library`);
        return true;
      } catch (err) {
        showNotice(err?.message || 'Could not extract audio source.', 'error');
        return false;
      }
    },
    [showNotice]
  );

  const handleDeleteTrack = useCallback(
    async (id) => {
      await deleteLibraryTrack(id);
      localBuffersRef.current.delete(id);
      rawBuffersRef.current.delete(id);
      setTracks((prev) => prev.filter((t) => t.id !== id));
      showNotice('Removed track from library');
    },
    [showNotice]
  );

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') return;
      const k = e.key.toLowerCase();

      if (k === 'q') handleTogglePlay('A');
      else if (k === 'p') handleTogglePlay('B');
      else if (k === 'w') handleCueDown('A');
      else if (k === 'o') handleCueDown('B');
      else if (k === 'e') handleSync('A');
      else if (k === 'i') handleSync('B');
      else if (k === 'c') setCrateOpen((v) => !v);
      else if (k === 'arrowleft') {
        e.preventDefault();
        handleCrossfaderChange(mixer.crossfader - 0.1);
      } else if (k === 'arrowright') {
        e.preventDefault();
        handleCrossfaderChange(mixer.crossfader + 0.1);
      } else if (['1', '2', '3', '4'].includes(k)) {
        handleHotCue('A', Number(k) - 1, e.shiftKey);
      } else if (['7', '8', '9', '0'].includes(k)) {
        const slot = k === '0' ? 3 : Number(k) - 7;
        handleHotCue('B', slot, e.shiftKey);
      } else if (k === 'escape') {
        setShowShortcuts(false);
        setCrateOpen(false);
        setShowEqModal(false);
        setShowPresetsModal(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleTogglePlay,
    handleCueDown,
    handleSync,
    handleCrossfaderChange,
    handleHotCue,
    mixer.crossfader,
  ]);

  // Normal mode (portrait) shows 1 deck; Rotation mode (landscape) shows full CDJ table.
  const isFullTable =
    viewMode === 'table'
      ? true
      : viewMode === 'single'
      ? false
      : viewport.isLandscape;
  const isSingleMode = !isFullTable;

  const density =
    viewport.height < 540
      ? 'micro'
      : viewport.height < 790 || viewport.width < 1160 || showDancers
      ? 'compact'
      : 'full';

  const mixerWidth = density === 'micro' ? 208 : density === 'compact' ? 244 : 284;
  const effectiveBpmA = deckA.bpm ? deckA.bpm * deckA.rate : 0;
  const effectiveBpmB = deckB.bpm ? deckB.bpm * deckB.rate : 0;

  // Choose active BPM for beat-synced dancers
  const dancerPlaying = deckA.playing || deckB.playing;
  const dancerBpm = deckA.playing
    ? effectiveBpmA
    : deckB.playing
    ? effectiveBpmB
    : effectiveBpmA || effectiveBpmB;

  const renderDeck = (id, className = '') => {
    const isA = id === 'A';
    const state = isA ? deckA : deckB;
    const otherEffectiveBpm = isA ? effectiveBpmB : effectiveBpmA;
    const deckColors = isA ? skin.deckA : skin.deckB;

    return (
      <Deck
        deckId={id}
        state={state}
        otherEffectiveBpm={otherEffectiveBpm}
        deckColors={deckColors}
        skin={skin}
        density={
          isSingleMode
            ? viewport.height < 640 || (viewport.height < 710 && showDancers)
              ? 'micro'
              : viewport.height < 760 || showDancers
              ? 'compact'
              : 'full'
            : density
        }
        className={className}
        onTogglePlay={() => handleTogglePlay(id)}
        onCueDown={() => handleCueDown(id)}
        onCueUp={() => handleCueUp(id)}
        onSync={() => handleSync(id)}
        onSeek={(norm) => handleSeek(id, norm)}
        onRateChange={(r) => handleRateChange(id, r)}
        onPitchRangeChange={(range) =>
          setDeckState(id, (prev) => ({ ...prev, pitchRange: range }))
        }
        onNudgeStart={(dir) => handleNudgeStart(id, dir)}
        onNudgeEnd={() => handleNudgeEnd(id)}
        onScratchStart={() => handleScratchStart(id)}
        onScratchMove={(sec) => handleScratchMove(id, sec)}
        onScratchEnd={(vel) => handleScratchEnd(id, vel)}
        onHotCue={(slot, clear) => handleHotCue(id, slot, clear)}
        onLoopToggle={(beats) => handleLoopToggle(id, beats)}
        onSlipToggle={() => handleSlipToggle(id)}
        onBrakeToggle={() => handleBrakeToggle(id)}
        onFileDrop={(files) => handleUploadFiles(Array.isArray(files) ? files : [files], id)}
      />
    );
  };

  const activeDeckState = isSingleMode
    ? activeSingleDeck === 'A'
      ? deckA
      : deckB
    : deckA.playing
    ? deckA
    : deckB.playing
    ? deckB
    : deckA;
  const rootJogDeg = (((activeDeckState.currentSec || 0) / 1.8) * 360) % 360;
  const rootProgress =
    activeDeckState.duration > 0
      ? Math.max(0, Math.min(1, activeDeckState.currentSec / activeDeckState.duration))
      : 0;
  const rootCueActive =
    !activeDeckState.playing &&
    activeDeckState.duration > 0 &&
    Math.abs(activeDeckState.currentSec - activeDeckState.cuePointSec) < 0.08;

  return (
    <div
      className={`relative min-h-dvh h-dvh overflow-hidden flex flex-col transition-all duration-300 ${skin.rootClass}`}
      style={{
        '--jog-rotation': `${rootJogDeg.toFixed(2)}deg`,
        '--play-state': activeDeckState.playing ? '1' : '0',
        '--cue-active': rootCueActive ? '1' : '0',
        '--track-progress': rootProgress.toFixed(4),
        background: skin.pageBg,
        color: skin.textPrimary,
      }}
    >
      {/* Liquid Refractive Background Orbs */}
      <div className="liquid-bg" aria-hidden="true">
        <div className="blob blob-1" />
        <div className="blob blob-2" />
      </div>

      <WeatherOverlay
        weather={weather}
        isDark={skin.isDark}
        accent={skin.deckA.accent}
      />

      <TopBar
        skinId={skinId}
        skin={skin}
        compact={density === 'micro' || isSingleMode}
        onSkinChange={setSkinId}
        onShowShortcuts={() => setShowShortcuts(true)}
      />

      <main
        className={`relative z-20 w-full max-w-[1440px] mx-auto flex-1 min-h-0 flex flex-col justify-between ${
          density === 'micro' ? 'px-2 py-1.5 gap-1.5' : 'px-3 py-2 gap-2'
        }`}
      >
        {showDancers && (
          <BeatDancers
            bpm={dancerBpm}
            playing={dancerPlaying}
            level={meters.master}
            deckAColor={skin.deckA.accent}
            deckBColor={skin.deckB.accent}
            skin={skin}
          />
        )}

        {isSingleMode ? (
          /* Normal (Portrait) Mode: 1 Deck at a time + Deck A/B switcher + Live Crossfader */
          <div className="w-full max-w-[560px] mx-auto flex-1 min-h-0 flex flex-col justify-between gap-2">
            <div
              className="grid grid-cols-2 gap-1 p-1 rounded-xl shrink-0"
              style={{
                background: skin.segmentedBg,
                border: `1px solid ${skin.panelBorder}`,
              }}
            >
              {['A', 'B'].map((id) => {
                const selected = activeSingleDeck === id;
                const dState = id === 'A' ? deckA : deckB;
                const dColors = id === 'A' ? skin.deckA : skin.deckB;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveSingleDeck(id)}
                    className="h-9 px-3 rounded-lg flex items-center justify-between gap-2 text-xs font-semibold cursor-pointer transition-all"
                    style={{
                      background: selected ? skin.panelBg : 'transparent',
                      color: selected ? dColors.accentText : skin.textMuted,
                      border: selected ? `1px solid ${dColors.accent}` : '1px solid transparent',
                    }}
                  >
                    <span className="font-display">Deck {id}</span>
                    <span className="font-mono text-[10px] tabular-nums truncate">
                      {dState.playing ? 'Playing' : 'Ready'} ·{' '}
                      {dState.bpm ? (dState.bpm * dState.rate).toFixed(1) : '--.-'}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex-1 min-h-0 flex flex-col justify-center">
              {renderDeck(activeSingleDeck, 'flex-1')}
            </div>

            <div
              className="rounded-xl px-3 py-2 flex items-center gap-3 shrink-0"
              style={{
                background: skin.mixerBg,
                border: `1px solid ${skin.panelBorder}`,
              }}
            >
              <span
                className="font-mono text-xs font-bold shrink-0"
                style={{ color: skin.deckA.accentText }}
              >
                A
              </span>
              <input
                type="range"
                aria-label="Crossfader"
                min={-1}
                max={1}
                step={0.005}
                value={mixer.crossfader}
                onChange={(e) => handleCrossfaderChange(parseFloat(e.target.value))}
                onDoubleClick={() => handleCrossfaderChange(0)}
                className="dj-fader dj-fader-cross flex-1"
              />
              <span
                className="font-mono text-xs font-bold shrink-0"
                style={{ color: skin.deckB.accentText }}
              >
                B
              </span>
            </div>
          </div>
        ) : (
          /* Rotation / Landscape Mode: Full CDJ Table */
          <div
            className={`flex-1 min-h-0 grid items-stretch ${
              density === 'micro' ? 'gap-2' : 'gap-3'
            }`}
            style={{
              gridTemplateColumns: `minmax(0, 1fr) ${mixerWidth}px minmax(0, 1fr)`,
            }}
          >
            {renderDeck('A')}

            <Mixer
              mixer={mixer}
              meterA={meters.A}
              meterB={meters.B}
              meterMaster={meters.master}
              skin={skin}
              density={density}
              onChannelChange={handleChannelChange}
              onKillToggle={handleKillToggle}
              onPflToggle={handlePflToggle}
              onCrossfaderChange={handleCrossfaderChange}
              onCurveChange={handleCurveChange}
              onMasterChange={handleMasterChange}
              onCueMixChange={handleCueMixChange}
              onResetMixer={handleResetMixer}
            />

            {renderDeck('B')}
          </div>
        )}

        {/* Slim Bottom Control Dock: Crate, 10-Band EQ, Weather, Beat Dancers, View Mode */}
        <div
          className="shrink-0 rounded-xl px-2.5 h-9 flex items-center justify-between gap-2 overflow-x-auto dj-scroll"
          style={{
            background: skin.panelBg,
            backdropFilter: skin.glassBlur || undefined,
            WebkitBackdropFilter: skin.glassBlur || undefined,
            border: `1px solid ${skin.panelBorder}`,
          }}
        >
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCrateOpen((v) => !v)}
              className="flex items-center gap-1.5 text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
              style={{ color: skin.textPrimary }}
            >
              <Disc3 className="w-3.5 h-3.5" style={{ color: skin.deckA.accent }} />
              <span>Library ({tracks.length})</span>
              {crateOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
            </button>

            <label
              className="h-6 px-2 rounded text-[11px] font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              style={{
                background: skin.buttonBg,
                border: `1px solid ${skin.buttonBorder}`,
                color: skin.buttonText,
              }}
              title="Import local MP3 or audio files into library"
            >
              <Upload className="w-3 h-3" />
              <span>Import MP3</span>
              <input
                type="file"
                accept=".mp3,audio/mpeg,audio/mp3,audio/*,.wav,.ogg,.m4a,.flac,.aac,.webm"
                multiple
                className="hidden"
                onChange={(e) => {
                  const files = Array.from(e.target.files || []);
                  if (files.length) {
                    handleUploadFiles(files, isSingleMode ? activeSingleDeck : null);
                  }
                  e.target.value = '';
                }}
              />
            </label>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowEqModal(true)}
              className="h-6 px-2 rounded text-[11px] font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap"
              style={{
                background: masterEq.some((g) => g !== 0) ? skin.deckA.accentSoft : skin.buttonBg,
                border: `1px solid ${masterEq.some((g) => g !== 0) ? skin.deckA.accent : skin.buttonBorder}`,
                color: masterEq.some((g) => g !== 0) ? skin.deckA.accentText : skin.buttonText,
              }}
            >
              <SlidersHorizontal className="w-3 h-3" />
              <span>10-Band EQ</span>
            </button>

            <button
              type="button"
              onClick={() => setShowPresetsModal(true)}
              className="h-6 px-2 rounded text-[11px] font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap"
              style={{
                background: presets.length ? skin.deckA.accentSoft : skin.buttonBg,
                border: `1px solid ${presets.length ? skin.deckA.accent : skin.buttonBorder}`,
                color: presets.length ? skin.deckA.accentText : skin.buttonText,
              }}
              title="Save, load, export, and sync DJ setup presets"
            >
              <Bookmark className="w-3 h-3" />
              <span>Presets{presets.length ? ` (${presets.length})` : ''}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowDancers((v) => !v)}
              className="h-6 px-2 rounded text-[11px] font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap"
              style={{
                background: showDancers ? skin.deckB.accentSoft : skin.buttonBg,
                border: `1px solid ${showDancers ? skin.deckB.accent : skin.buttonBorder}`,
                color: showDancers ? skin.deckB.accentText : skin.buttonText,
              }}
            >
              <Sparkles className="w-3 h-3" />
              <span>Dancers</span>
            </button>

            <div className="flex items-center gap-1">
              <CloudRain className="w-3 h-3 hidden sm:inline" style={{ color: skin.textMuted }} />
              <select
                aria-label="Weather effect"
                value={weather}
                onChange={(e) => setWeather(e.target.value)}
                className="h-6 px-1.5 rounded text-[11px] font-medium cursor-pointer outline-none"
                style={{
                  background: skin.buttonBg,
                  border: `1px solid ${skin.buttonBorder}`,
                  color: skin.buttonText,
                }}
              >
                {WEATHER_OPTIONS.map((w) => (
                  <option
                    key={w.id}
                    value={w.id}
                    style={{
                      background: skin.isDark ? '#0f172a' : '#ffffff',
                      color: skin.isDark ? '#f8fafc' : '#0f172a',
                    }}
                  >
                    {w.label}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() =>
                setViewMode((prev) =>
                  prev === 'auto'
                    ? isFullTable
                      ? 'single'
                      : 'table'
                    : prev === 'single'
                    ? 'table'
                    : 'auto'
                )
              }
              className="h-6 px-2 rounded text-[11px] font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap"
              style={{
                background: viewMode !== 'auto' ? skin.deckA.accentSoft : skin.buttonBg,
                border: `1px solid ${viewMode !== 'auto' ? skin.deckA.accent : skin.buttonBorder}`,
                color: viewMode !== 'auto' ? skin.deckA.accentText : skin.buttonText,
              }}
              title="Auto follows device rotation (Portrait = 1 Deck, Landscape = Full CDJ Table)"
            >
              <RotateCw className="w-3 h-3" />
              <span>
                {viewMode === 'auto'
                  ? isFullTable
                    ? 'Full Table'
                    : '1-Deck'
                  : viewMode === 'single'
                  ? '1-Deck Preview'
                  : 'Full Table'}
              </span>
            </button>
          </div>
        </div>
      </main>

      {/* Expandable Library & Extractor Drawer */}
      {crateOpen && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center p-3 sm:p-5 bg-black/50 backdrop-blur-xs"
          onClick={() => setCrateOpen(false)}
        >
          <div
            className="w-full max-w-[1160px] max-h-[82dvh] overflow-y-auto dj-scroll rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <TrackCrate
              tracks={tracks}
              loadedTrackIds={{ A: deckA.track?.id, B: deckB.track?.id }}
              skin={skin}
              onLoadToDeck={(track, deckId) => {
                loadTrackToDeck(track, deckId);
                setCrateOpen(false);
              }}
              onUploadFiles={(files) => handleUploadFiles(files, null)}
              onExtractSource={handleExtractSource}
              onDeleteTrack={handleDeleteTrack}
              onClose={() => setCrateOpen(false)}
            />
          </div>
        </div>
      )}

      {/* 10-Band Graphic EQ Modal */}
      {showEqModal && (
        <TenBandEqModal
          gains={masterEq}
          skin={skin}
          onChangeBand={handleChangeEqBand}
          onApplyPreset={handleApplyEqPreset}
          onClose={() => setShowEqModal(false)}
        />
      )}

      {/* Session Presets Modal */}
      {showPresetsModal && (
        <PresetsModal
          presets={presets}
          skin={skin}
          onSavePreset={handleSavePreset}
          onApplyPreset={handleApplyPreset}
          onDeletePreset={handleDeletePreset}
          onImportPresets={handleImportPresets}
          onClose={() => setShowPresetsModal(false)}
        />
      )}

      {/* Offline Mode Indicator */}
      <OfflineIndicator skin={skin} />

      {/* Subtle Toast Notice */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-12 right-4 z-50 px-3.5 py-2 rounded-xl text-xs font-medium shadow-lg backdrop-blur-md"
          style={{
            background: toast.tone === 'error' ? 'rgba(185, 28, 28, 0.92)' : skin.headerBg,
            border: `1px solid ${toast.tone === 'error' ? '#ef4444' : skin.panelBorder}`,
            color: toast.tone === 'error' ? '#fef2f2' : skin.textPrimary,
          }}
        >
          {toast.message}
        </div>
      )}

      {/* Shortcuts Dialog */}
      {showShortcuts && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
          onClick={() => setShowShortcuts(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Keyboard shortcuts"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl p-5 flex flex-col gap-4"
            style={{
              background: skin.panelBg,
              border: `1px solid ${skin.panelBorder}`,
              boxShadow: skin.panelShadow,
              color: skin.textPrimary,
            }}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold">Keyboard Shortcuts</h3>
              <button
                type="button"
                onClick={() => setShowShortcuts(false)}
                aria-label="Close"
                className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer"
                style={{
                  background: skin.buttonBg,
                  border: `1px solid ${skin.buttonBorder}`,
                  color: skin.textSecondary,
                }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex flex-col divide-y" style={{ borderColor: skin.divider }}>
              {SHORTCUTS.map((s) => (
                <div
                  key={s.key}
                  className="py-2.5 flex items-center justify-between gap-4 text-xs"
                  style={{ borderColor: skin.divider }}
                >
                  <span style={{ color: skin.textSecondary }}>{s.action}</span>
                  <kbd
                    className="font-mono text-[11px] px-2 py-0.5 rounded whitespace-nowrap"
                    style={{
                      background: skin.recessBg,
                      border: `1px solid ${skin.recessBorder}`,
                      color: skin.textPrimary,
                    }}
                  >
                    {s.key}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
