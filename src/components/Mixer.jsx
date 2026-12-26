import { Headphones, RotateCcw } from 'lucide-react';
import { RotaryKnob } from './RotaryKnob.jsx';

function VuMeter({ level, color, skin, height = 92 }) {
  const segments = height < 68 ? 8 : 12;
  const activeCount = Math.round(Math.max(0, Math.min(1, level * 1.15)) * segments);
  return (
    <div className="flex flex-col-reverse gap-[2px] items-center justify-start" style={{ height }}>
      {Array.from({ length: segments }).map((_, i) => {
        const lit = i < activeCount;
        const segColor = i >= segments - 2 ? '#ef4444' : i >= segments - 4 ? '#f59e0b' : color;
        return (
          <span
            key={i}
            className="w-2 rounded-[1.5px] transition-opacity duration-75"
            style={{
              height: Math.max(3, Math.floor((height - segments * 2) / segments)),
              backgroundColor: lit ? segColor : skin.vuTrack,
              opacity: lit ? 1 : 0.7,
            }}
          />
        );
      })}
    </div>
  );
}

const CURVES = [
  { id: 'smooth', label: 'Smooth' },
  { id: 'linear', label: 'Linear' },
  { id: 'cut', label: 'Cut' },
];

export function Mixer({
  mixer,
  meterA,
  meterB,
  meterMaster,
  skin,
  density = 'full',
  onChannelChange,
  onKillToggle,
  onPflToggle,
  onCrossfaderChange,
  onCurveChange,
  onMasterChange,
  onCueMixChange,
  onResetMixer,
}) {
  const isMicro = density === 'micro';
  const knobSize = isMicro ? 28 : density === 'compact' ? 34 : 40;
  const faderHeight = isMicro ? 56 : density === 'compact' ? 84 : 104;
  const vuHeight = isMicro ? 56 : density === 'compact' ? 82 : 102;

  const renderChannel = (id) => {
    const ch = mixer[id];
    const deckColors = id === 'A' ? skin.deckA : skin.deckB;

    return (
      <div
        key={id}
        className={`flex flex-col items-center flex-1 min-w-0 ${
          isMicro ? 'gap-1' : density === 'compact' ? 'gap-1.5' : 'gap-2'
        }`}
      >
        <span
          className="font-display text-[11px] font-bold tracking-wider"
          style={{ color: deckColors.accentText }}
        >
          CH {id}
        </span>

        {!isMicro && (
          <RotaryKnob
            label="Trim"
            value={ch.trim}
            min={0}
            max={1.8}
            defaultValue={1.0}
            step={0.05}
            size={knobSize}
            accent={deckColors.accent}
            skin={skin}
            onChange={(v) => onChannelChange(id, 'trim', v)}
          />
        )}

        {/* 3-band EQ with Kill buttons */}
        <div className="flex flex-col items-center gap-1">
          {['high', 'mid', 'low'].map((band) => {
            const killed = ch.kills[band];
            const label = band === 'high' ? 'Hi' : band === 'mid' ? 'Mid' : 'Low';
            return (
              <div key={band} className="flex flex-col items-center gap-0.5">
                <RotaryKnob
                  label={label}
                  value={ch[band]}
                  min={-24}
                  max={9}
                  defaultValue={0}
                  step={0.5}
                  size={knobSize}
                  accent={deckColors.accent}
                  skin={skin}
                  killed={killed}
                  onChange={(v) => onChannelChange(id, band, v)}
                />
                {!isMicro && (
                  <button
                    type="button"
                    onClick={() => onKillToggle(id, band)}
                    className="text-[9px] font-medium px-1.5 py-0 rounded cursor-pointer transition-colors"
                    style={{
                      background: killed ? 'rgba(239, 68, 68, 0.2)' : 'transparent',
                      border: `1px solid ${killed ? '#ef4444' : skin.divider}`,
                      color: killed ? '#ef4444' : skin.textMuted,
                    }}
                  >
                    Kill
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {!isMicro && (
          <RotaryKnob
            label="Filter"
            value={ch.filter}
            min={-1}
            max={1}
            defaultValue={0}
            step={0.02}
            size={knobSize}
            accent={deckColors.accent}
            skin={skin}
            onChange={(v) => onChannelChange(id, 'filter', v)}
          />
        )}

        <button
          type="button"
          onClick={() => onPflToggle(id)}
          className="h-6 w-full max-w-[74px] rounded text-[10px] font-medium flex items-center justify-center gap-1 cursor-pointer transition-colors"
          style={{
            background: ch.pfl ? deckColors.accent : skin.buttonBg,
            color: ch.pfl ? '#0b0f16' : skin.textSecondary,
            border: `1px solid ${ch.pfl ? deckColors.accent : skin.buttonBorder}`,
          }}
        >
          <Headphones className="w-2.5 h-2.5" />
          Cue
        </button>

        {/* Channel Volume Fader */}
        <div
          className="relative w-full flex items-center justify-center"
          style={{ height: faderHeight }}
        >
          <input
            type="range"
            aria-label={`Channel ${id} volume`}
            min={0}
            max={1}
            step={0.01}
            value={ch.fader}
            onChange={(e) => onChannelChange(id, 'fader', parseFloat(e.target.value))}
            className="dj-fader dj-fader-horiz origin-center"
            style={{
              width: Math.max(48, faderHeight - 8),
              transform: 'rotate(-90deg)',
            }}
          />
        </div>
      </div>
    );
  };

  return (
    <section
      aria-label="Mixer"
      className={`min-w-0 rounded-2xl flex flex-col justify-between transition-colors duration-200 ${
        isMicro ? 'p-2 gap-1.5' : density === 'compact' ? 'p-2.5 gap-2' : 'p-3.5 gap-3'
      }`}
      style={{
        background: skin.mixerBg,
        backdropFilter: skin.glassBlur || undefined,
        WebkitBackdropFilter: skin.glassBlur || undefined,
        border: `1px solid ${skin.panelBorder}`,
        boxShadow: skin.panelShadow,
      }}
    >
      {/* Mixer header & Master controls */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="font-display text-xs font-semibold" style={{ color: skin.textPrimary }}>
              Mixer
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {isMicro && (
              <div className="flex items-center gap-1.5">
                <RotaryKnob
                  label="Mst"
                  value={mixer.master}
                  min={0}
                  max={1.25}
                  defaultValue={0.85}
                  step={0.02}
                  size={28}
                  accent={skin.deckA.accent}
                  skin={skin}
                  onChange={onMasterChange}
                />
              </div>
            )}
            <button
              type="button"
              onClick={onResetMixer}
              className="h-6 px-2 rounded text-[10px] font-medium flex items-center gap-1 cursor-pointer"
              style={{
                background: skin.buttonBg,
                border: `1px solid ${skin.buttonBorder}`,
                color: skin.textMuted,
              }}
            >
              <RotateCcw className="w-2.5 h-2.5" />
              Reset
            </button>
          </div>
        </div>

        {!isMicro && (
          <div
            className="rounded-xl p-2 flex items-center justify-around gap-2"
            style={{
              background: skin.recessBg,
              border: `1px solid ${skin.recessBorder}`,
            }}
          >
            <RotaryKnob
              label="Master"
              value={mixer.master}
              min={0}
              max={1.25}
              defaultValue={0.85}
              step={0.02}
              size={knobSize}
              accent={skin.deckA.accent}
              skin={skin}
              onChange={onMasterChange}
              formatValue={density === 'full' ? (v) => `${Math.round(v * 100)}%` : undefined}
            />
            <RotaryKnob
              label="Cue Vol"
              value={mixer.cueMix}
              min={0}
              max={1}
              defaultValue={0.65}
              step={0.02}
              size={knobSize}
              accent={skin.deckB.accent}
              skin={skin}
              onChange={onCueMixChange}
              formatValue={density === 'full' ? (v) => `${Math.round(v * 100)}%` : undefined}
            />
          </div>
        )}
      </div>

      {/* Dual Channel Strips + Center VU Stack */}
      <div className="flex items-stretch justify-between gap-1.5">
        {renderChannel('A')}

        <div
          className="flex flex-col items-center justify-end gap-2 px-1 pb-2 shrink-0"
          style={{
            borderLeft: `1px solid ${skin.divider}`,
            borderRight: `1px solid ${skin.divider}`,
          }}
        >
          {!isMicro && (
            <div className="flex flex-col items-center gap-0.5">
              <span className="font-mono text-[8px]" style={{ color: skin.textMuted }}>
                OUT
              </span>
              <VuMeter level={meterMaster} color={skin.deckA.accent} skin={skin} height={vuHeight} />
            </div>
          )}
          <div className="flex items-end gap-1">
            <div className="flex flex-col items-center gap-0.5">
              <VuMeter level={meterA} color={skin.deckA.accent} skin={skin} height={vuHeight} />
              <span className="font-mono text-[9px]" style={{ color: skin.deckA.accentText }}>
                A
              </span>
            </div>
            <div className="flex flex-col items-center gap-0.5">
              <VuMeter level={meterB} color={skin.deckB.accent} skin={skin} height={vuHeight} />
              <span className="font-mono text-[9px]" style={{ color: skin.deckB.accentText }}>
                B
              </span>
            </div>
          </div>
        </div>

        {renderChannel('B')}
      </div>

      {/* Crossfader Zone */}
      <div
        className={`rounded-xl flex flex-col ${isMicro ? 'p-2 gap-1' : 'p-2.5 gap-2'}`}
        style={{
          background: skin.recessBg,
          border: `1px solid ${skin.recessBorder}`,
        }}
      >
        <div className="flex items-center justify-between gap-1.5">
          <span className="text-[11px] font-medium" style={{ color: skin.textSecondary }}>
            Crossfader
          </span>
          <div
            className="flex items-center gap-0.5 p-0.5 rounded-md"
            style={{ background: skin.segmentedBg }}
          >
            {CURVES.map((c) => {
              const active = mixer.crossCurve === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onCurveChange(c.id)}
                  className="px-1.5 py-0.5 text-[9px] font-medium rounded cursor-pointer transition-colors whitespace-nowrap"
                  style={{
                    background: active ? skin.segmentedActiveBg : 'transparent',
                    color: active ? skin.segmentedActiveText : skin.textMuted,
                  }}
                >
                  {c.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="relative py-1.5">
          <div
            className="absolute left-1/2 -translate-x-1/2 top-0 bottom-0 w-px pointer-events-none"
            style={{ background: skin.divider }}
          />
          <input
            type="range"
            aria-label="Crossfader"
            min={-1}
            max={1}
            step={0.005}
            value={mixer.crossfader}
            onChange={(e) => onCrossfaderChange(parseFloat(e.target.value))}
            onDoubleClick={() => onCrossfaderChange(0)}
            className="dj-fader dj-fader-cross w-full relative z-10"
          />
        </div>

        <div className="flex items-center justify-between font-mono text-[10px] font-semibold">
          <span style={{ color: skin.deckA.accentText }}>A</span>
          <span className="text-[9px] font-normal tabular-nums" style={{ color: skin.textMuted }}>
            {Math.abs(mixer.crossfader) < 0.02
              ? 'Center'
              : mixer.crossfader < 0
              ? `A ${Math.round(Math.abs(mixer.crossfader) * 100)}%`
              : `B ${Math.round(mixer.crossfader * 100)}%`}
          </span>
          <span style={{ color: skin.deckB.accentText }}>B</span>
        </div>
      </div>
    </section>
  );
}
