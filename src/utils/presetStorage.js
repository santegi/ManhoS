// Persistent DJ preset manager with live cross-tab sync via BroadcastChannel + storage events.

export const PRESETS_STORAGE_KEY = 'glasskit-presets-v1';
const PRESET_SYNC_CHANNEL = 'glasskit-presets-sync';

function cloneChannelState(ch) {
  return {
    trim: typeof ch?.trim === 'number' ? ch.trim : 1.0,
    high: typeof ch?.high === 'number' ? ch.high : 0,
    mid: typeof ch?.mid === 'number' ? ch.mid : 0,
    low: typeof ch?.low === 'number' ? ch.low : 0,
    kills: {
      high: Boolean(ch?.kills?.high),
      mid: Boolean(ch?.kills?.mid),
      low: Boolean(ch?.kills?.low),
    },
    filter: typeof ch?.filter === 'number' ? ch.filter : 0,
    fader: typeof ch?.fader === 'number' ? ch.fader : 0.9,
    pfl: Boolean(ch?.pfl),
  };
}

function cloneDeckConfig(deck) {
  return {
    rate: typeof deck?.rate === 'number' ? deck.rate : 1.0,
    pitchRange: typeof deck?.pitchRange === 'number' ? deck.pitchRange : 8,
    slipMode: Boolean(deck?.slipMode),
    motorBrake: Boolean(deck?.motorBrake),
    cuePointSec: typeof deck?.cuePointSec === 'number' ? deck.cuePointSec : 0,
    hotCues: Array.isArray(deck?.hotCues)
      ? deck.hotCues.slice(0, 4).map((v) => (typeof v === 'number' ? v : null))
      : [null, null, null, null],
    trackId: deck?.track?.id || null,
    trackTitle: deck?.track?.title || null,
  };
}

export function buildPresetSnapshot({
  id,
  name,
  skinId,
  weather,
  showDancers,
  masterEq,
  mixer,
  deckA,
  deckB,
}) {
  return {
    id: id || `preset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: (name || 'Custom Setup').trim() || 'Custom Setup',
    updatedAt: Date.now(),
    skinId,
    weather,
    showDancers: Boolean(showDancers),
    masterEq: Array.isArray(masterEq) && masterEq.length === 10
      ? masterEq.map((v) => Number(v) || 0)
      : new Array(10).fill(0),
    mixer: {
      A: cloneChannelState(mixer?.A),
      B: cloneChannelState(mixer?.B),
      crossfader: typeof mixer?.crossfader === 'number' ? mixer.crossfader : 0,
      crossCurve: mixer?.crossCurve || 'smooth',
      master: typeof mixer?.master === 'number' ? mixer.master : 0.85,
      cueMix: typeof mixer?.cueMix === 'number' ? mixer.cueMix : 0.65,
    },
    decks: {
      A: cloneDeckConfig(deckA),
      B: cloneDeckConfig(deckB),
    },
  };
}

export function readPresets() {
  try {
    const raw = localStorage.getItem(PRESETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item) => item && typeof item === 'object' && item.id && item.name);
  } catch {
    return [];
  }
}

export function writePresets(presets) {
  const safeList = Array.isArray(presets) ? presets : [];
  try {
    localStorage.setItem(PRESETS_STORAGE_KEY, JSON.stringify(safeList));
  } catch {
    // Ignore quota errors
  }

  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const ch = new BroadcastChannel(PRESET_SYNC_CHANNEL);
      ch.postMessage({ type: 'presets-updated', presets: safeList });
      ch.close();
    } catch {
      // Ignore BroadcastChannel unavailability
    }
  }
  return safeList;
}

export function subscribePresetSync(onUpdate) {
  let channel = null;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      channel = new BroadcastChannel(PRESET_SYNC_CHANNEL);
      channel.onmessage = (event) => {
        if (event.data?.type === 'presets-updated' && Array.isArray(event.data.presets)) {
          onUpdate(event.data.presets);
        }
      };
    } catch {
      channel = null;
    }
  }

  const handleStorage = (e) => {
    if (e.key === PRESETS_STORAGE_KEY) {
      onUpdate(readPresets());
    }
  };
  window.addEventListener('storage', handleStorage);

  return () => {
    window.removeEventListener('storage', handleStorage);
    if (channel) {
      try {
        channel.close();
      } catch {
        // Ignore
      }
    }
  };
}

export function parseImportedPresets(rawText) {
  const parsed = JSON.parse(rawText);
  const items = Array.isArray(parsed) ? parsed : [parsed];
  return items
    .filter((item) => item && typeof item === 'object' && (item.name || item.skinId || item.mixer))
    .map((item) =>
      buildPresetSnapshot({
        id: item.id,
        name: item.name || 'Imported Preset',
        skinId: item.skinId || 'diamond-liquid',
        weather: item.weather || 'clear',
        showDancers: item.showDancers,
        masterEq: item.masterEq,
        mixer: item.mixer,
        deckA: {
          ...item.decks?.A,
          track: item.decks?.A?.trackId
            ? { id: item.decks.A.trackId, title: item.decks.A.trackTitle }
            : null,
        },
        deckB: {
          ...item.decks?.B,
          track: item.decks?.B?.trackId
            ? { id: item.decks.B.trackId, title: item.decks.B.trackTitle }
            : null,
        },
      })
    );
}
