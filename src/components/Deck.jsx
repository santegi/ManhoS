import { useRef, useState } from 'react';
import { RotateCcw, Upload, Repeat, Link2 } from 'lucide-react';
import { JogWheel } from './JogWheel.jsx';
import { Waveform } from './Waveform.jsx';

const LOOP_SIZES = [0.5, 1, 2, 4, 8];
const PITCH_RANGES = [8, 16, 50];
const SECONDS_PER_REV = 1.8;

export function Deck({
  deckId,
  state,
  otherEffectiveBpm,
  deckColors,
  skin,
  density = 'full',
  className = '',
  onTogglePlay,
  onCueDown,
  onCueUp,
  onSync,
  onSeek,
  onRateChange,
  onPitchRangeChange,
  onNudgeStart,
  onNudgeEnd,
  onScratchStart,
  onScratchMove,
  onScratchEnd,
  onHotCue,
  onLoopToggle,
  onSlipToggle,
  onBrakeToggle,
  onFileDrop,
}) {
  const fileInputRef = useRef(null);
  const [dragOver, setDragOver] = useState(false);
  const [tension, setTension] = useState(0.5);
  const [cuePressed, setCuePressed] = useState(false);

  const isMicro = density === 'micro';
  const isCompact = density === 'compact' || isMicro;

  const platterSize = isMicro ? 108 : density === 'compact' ? 150 : 196;
  const waveHeight = isMicro ? 40 : density === 'compact' ? 54 : 70;
  const pitchHeight = isMicro ? 76 : density === 'compact' ? 104 : 132;

  const effectiveBpm = state.bpm ? state.bpm * state.rate : 0;
  const pitchPct = (state.rate - 1) * 100;
  const rotationDeg = ((state.currentSec / SECONDS_PER_REV) * 360) % 360;
  const progress = state.duration > 0 ? Math.max(0, Math.min(1, state.currentSec / state.duration)) : 0;

  const bpmDiff =
    otherEffectiveBpm > 0 && effectiveBpm > 0 ? Math.abs(otherEffectiveBpm - effectiveBpm) : 99;
  const isBeatMatched = state.duration > 0 && otherEffectiveBpm > 0 && bpmDiff < 0.15;

  const isCueActive =
    cuePressed ||
    (!state.playing && state.duration > 0 && Math.abs(state.currentSec - state.cuePointSec) < 0.08);

  const handleDragOver = (e) => {
    e.preventDefault();
    setDragOver(true);
  };

  const handleDragLeave = () => {
    setDragOver(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length) onFileDrop(files);
  };

  const isFourBeatActive = state.loop.active && state.loop.beats === 4;

  return (
    <section
      aria-label={`Deck ${deckId}`}
      data-playing={state.playing ? 'true' : 'false'}
      data-cue-active={isCueActive ? 'true' : 'false'}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`relative min-w-0 rounded-2xl flex flex-col justify-between transition-colors duration-200 ${
        isMicro ? 'p-2 gap-1.5' : isCompact ? 'p-2.5 gap-2' : 'p-3.5 gap-2.5'
      } ${className}`}
      style={{
        '--jog-rotation': `${rotationDeg.toFixed(2)}deg`,
        '--play-state': state.playing ? '1' : '0',
        '--cue-active': isCueActive ? '1' : '0',
        '--track-progress': progress.toFixed(4),
        background: skin.panelBg,
        backdropFilter: skin.glassBlur || undefined,
        WebkitBackdropFilter: skin.glassBlur || undefined,
        border: `1px solid ${dragOver ? deckColors.accent : skin.panelBorder}`,
        boxShadow: skin.panelShadow,
      }}
    >
      {dragOver && (
        <div
          className="absolute inset-0 z-20 rounded-2xl flex items-center justify-center backdrop-blur-sm pointer-events-none"
          style={{
            background: `${deckColors.accent}22`,
            border: `2px dashed ${deckColors.accent}`,
          }}
        >
          <span
            className="font-display text-sm font-semibold text-center px-3"
            style={{ color: skin.textPrimary }}
          >
            Drop audio onto Deck {deckId}
          </span>
        </div>
      )}

      {/* Track Header & Pitch Readout */}
      <div className="flex items-start justify-between gap-2 min-w-0">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className="font-display text-[11px] font-bold tracking-wider shrink-0"
              style={{ color: deckColors.accentText }}
            >
              DECK {deckId}
            </span>
            {state.track && !isMicro && (
              <span className="text-[11px] truncate" style={{ color: skin.textMuted }}>
                {state.track.artist}
                {state.track.key ? ` · ${state.track.key}` : ''}
              </span>
            )}
          </div>
          <h2
            className={`font-display font-semibold truncate leading-tight ${
              isMicro ? 'text-xs' : 'text-base'
            }`}
            style={{ color: skin.textPrimary }}
          >
            {state.loading
              ? 'Decoding…'
              : state.track
              ? state.track.title
              : 'Empty'}
          </h2>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="text-right leading-none">
            <div
              className={`font-mono font-semibold tabular-nums ${
                isMicro ? 'text-sm' : 'text-lg'
              }`}
              style={{ color: skin.textPrimary }}
            >
              {effectiveBpm > 0 ? effectiveBpm.toFixed(1) : '--.-'}
            </div>
            <div
              className="font-mono text-[9px] tabular-nums mt-0.5"
              style={{ color: skin.textMuted }}
            >
              {pitchPct >= 0 ? '+' : ''}
              {pitchPct.toFixed(1)}%
            </div>
          </div>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className={`${
              isMicro ? 'h-7 px-2 text-[11px]' : 'h-8 px-2.5 text-xs'
            } rounded-lg font-medium flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap shrink-0`}
            style={{
              background: skin.buttonBg,
              border: `1px solid ${skin.buttonBorder}`,
              color: skin.buttonText,
            }}
            title={`Import MP3 or audio file to Deck ${deckId}`}
          >
            <Upload className="w-3 h-3" />
            {!isMicro && <span>MP3</span>}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".mp3,audio/mpeg,audio/mp3,audio/*,.wav,.ogg,.m4a,.flac,.aac,.webm"
            multiple
            className="hidden"
            onChange={(e) => {
              const files = Array.from(e.target.files || []);
              if (files.length) onFileDrop(files);
              e.target.value = '';
            }}
          />
        </div>
      </div>

      {/* Above the Wheel: High-Contrast Vector Screen (Scrolling RGB Waveform + Red Center Needle + Monospace Time Remaining) */}
      <Waveform
        waveform={state.waveform}
        duration={state.duration}
        currentSec={state.currentSec}
        bpm={state.bpm}
        firstBeatSec={state.firstBeatSec}
        loop={state.loop}
        cues={state.hotCues}
        scratching={state.scratching}
        deckColors={deckColors}
        skin={skin}
        height={waveHeight}
        onSeek={onSeek}
      />

      {/* Platter + Vertical Pitch Strip */}
      <div
        className={`grid items-center ${
          isMicro
            ? 'grid-cols-[minmax(0,1fr)_54px] gap-1.5'
            : 'grid-cols-[minmax(0,1fr)_78px] gap-2'
        }`}
      >
        <div className="flex flex-col items-center min-w-0">
          <JogWheel
            deckId={deckId}
            trackTitle={state.track?.title || ''}
            bpm={effectiveBpm}
            currentSec={state.currentSec}
            duration={state.duration}
            playing={state.playing}
            scratching={state.scratching}
            tension={tension}
            deckColors={deckColors}
            skin={skin}
            size={platterSize}
            onTensionChange={setTension}
            onScratchStart={onScratchStart}
            onScratchMove={onScratchMove}
            onScratchEnd={onScratchEnd}
          />
          {!isMicro && (
            <div className="flex items-center gap-1.5 mt-1">
              <button
                type="button"
                onClick={onSlipToggle}
                className="h-6 px-2 rounded text-[10px] font-medium cursor-pointer transition-colors whitespace-nowrap"
                style={{
                  background: state.slipMode ? deckColors.accentSoft : skin.buttonBg,
                  border: `1px solid ${state.slipMode ? deckColors.accent : skin.buttonBorder}`,
                  color: state.slipMode ? deckColors.accentText : skin.textSecondary,
                }}
              >
                Slip
              </button>
              <button
                type="button"
                onClick={onBrakeToggle}
                className="h-6 px-2 rounded text-[10px] font-medium cursor-pointer transition-colors whitespace-nowrap"
                style={{
                  background: state.motorBrake ? deckColors.accentSoft : skin.buttonBg,
                  border: `1px solid ${state.motorBrake ? deckColors.accent : skin.buttonBorder}`,
                  color: state.motorBrake ? deckColors.accentText : skin.textSecondary,
                }}
              >
                Brake
              </button>
            </div>
          )}
        </div>

        {/* Tempo / Pitch Control Column */}
        <div
          className={`rounded-xl flex flex-col items-center justify-between h-full ${
            isMicro ? 'p-1.5 gap-1' : 'p-2 gap-1.5'
          }`}
          style={{
            background: skin.recessBg,
            border: `1px solid ${skin.recessBorder}`,
          }}
        >
          <button
            type="button"
            onClick={() => {
              const idx = PITCH_RANGES.indexOf(state.pitchRange);
              onPitchRangeChange(PITCH_RANGES[(idx + 1) % PITCH_RANGES.length]);
            }}
            className="font-mono text-[9px] px-1.5 py-0.5 rounded cursor-pointer tabular-nums whitespace-nowrap"
            style={{
              background: skin.buttonBg,
              border: `1px solid ${skin.buttonBorder}`,
              color: skin.textPrimary,
            }}
            title="Cycle tempo range"
          >
            ±{state.pitchRange}%
          </button>

          <div
            className="relative flex items-center justify-center w-full"
            style={{ height: pitchHeight }}
          >
            <input
              type="range"
              aria-label={`Deck ${deckId} tempo fader`}
              min={-state.pitchRange}
              max={state.pitchRange}
              step={0.1}
              value={Math.max(-state.pitchRange, Math.min(state.pitchRange, pitchPct))}
              onChange={(e) => onRateChange(1 + parseFloat(e.target.value) / 100)}
              onDoubleClick={() => onRateChange(1)}
              className="dj-fader dj-fader-horiz origin-center"
              style={{
                width: Math.max(64, pitchHeight - 10),
                transform: 'rotate(90deg)',
              }}
            />
          </div>

          <div className="flex items-center gap-0.5 w-full">
            <button
              type="button"
              onPointerDown={() => onNudgeStart(-1)}
              onPointerUp={onNudgeEnd}
              onPointerLeave={onNudgeEnd}
              className="flex-1 h-6 rounded text-[11px] font-mono font-semibold cursor-pointer"
              style={{
                background: skin.buttonBg,
                border: `1px solid ${skin.buttonBorder}`,
                color: skin.buttonText,
              }}
              title="Nudge slower"
            >
              -
            </button>
            {!isMicro && (
              <button
                type="button"
                onClick={() => onRateChange(1)}
                className="h-6 px-1 rounded cursor-pointer flex items-center justify-center"
                style={{
                  background: skin.buttonBg,
                  border: `1px solid ${skin.buttonBorder}`,
                  color: skin.textMuted,
                }}
                title="Reset tempo"
              >
                <RotateCcw className="w-2.5 h-2.5" />
              </button>
            )}
            <button
              type="button"
              onPointerDown={() => onNudgeStart(1)}
              onPointerUp={onNudgeEnd}
              onPointerLeave={onNudgeEnd}
              className="flex-1 h-6 rounded text-[11px] font-mono font-semibold cursor-pointer"
              style={{
                background: skin.buttonBg,
                border: `1px solid ${skin.buttonBorder}`,
                color: skin.buttonText,
              }}
              title="Nudge faster"
            >
              +
            </button>
          </div>
        </div>
      </div>

      {/* Auto-Loops & Hot Cue Pads */}
      {!isMicro && (
        <div className="grid grid-cols-2 gap-1.5">
          <div className="flex flex-col gap-1">
            <div
              className="flex items-center justify-between text-[10px]"
              style={{ color: skin.textMuted }}
            >
              <span className="flex items-center gap-1 font-medium">
                <Repeat className="w-2.5 h-2.5" />
                Auto-Loop
              </span>
              {state.loop.active && (
                <button
                  type="button"
                  onClick={() => onLoopToggle(null)}
                  className="font-medium cursor-pointer"
                  style={{ color: deckColors.accentText }}
                >
                  Exit
                </button>
              )}
            </div>
            <div className="grid grid-cols-5 gap-1">
              {LOOP_SIZES.map((beats) => {
                const isActive = state.loop.active && state.loop.beats === beats;
                return (
                  <button
                    key={beats}
                    type="button"
                    onClick={() => onLoopToggle(beats)}
                    disabled={!state.duration}
                    className="h-7 rounded font-mono text-[10px] font-medium tabular-nums cursor-pointer disabled:opacity-40 transition-colors"
                    style={{
                      background: isActive ? deckColors.accent : skin.buttonBg,
                      color: isActive ? '#0b0f16' : skin.buttonText,
                      border: `1px solid ${isActive ? deckColors.accent : skin.buttonBorder}`,
                    }}
                  >
                    {beats === 0.5 ? '½' : beats}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <div
              className="flex items-center justify-between text-[10px]"
              style={{ color: skin.textMuted }}
            >
              <span className="font-medium">Hot Cues</span>
            </div>
            <div className="grid grid-cols-4 gap-1">
              {[0, 1, 2, 3].map((slot) => {
                const setSec = state.hotCues[slot];
                const cueColor = ['#f59e0b', '#38bdf8', '#10b981', '#fb7185'][slot];
                return (
                  <button
                    key={slot}
                    type="button"
                    disabled={!state.duration}
                    onClick={(e) => onHotCue(slot, e.shiftKey)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      onHotCue(slot, true);
                    }}
                    className="h-7 rounded font-mono text-[10px] font-semibold cursor-pointer disabled:opacity-40 transition-colors"
                    style={{
                      background: setSec != null ? `${cueColor}26` : skin.buttonBg,
                      border: `1px solid ${setSec != null ? cueColor : skin.buttonBorder}`,
                      color: setSec != null ? (skin.isDark ? '#f8fafc' : '#0f172a') : skin.textMuted,
                    }}
                    title={
                      setSec != null
                        ? `Jump to cue ${slot + 1} — Shift+click to clear`
                        : `Set cue ${slot + 1}`
                    }
                  >
                    {setSec != null ? `C${slot + 1}` : slot + 1}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Below the Wheel: Tactile Vector Play/Pause (Green LED Ring) + Cue (Amber LED Ring) + 4-Beat Auto-Loop & Sync */}
      <div className="flex items-center justify-between gap-2 pt-0.5">
        <div className="flex items-center gap-2">
          {/* Tactile Vector Circular Play/Pause Button (Green LED Ring) */}
          <button
            type="button"
            onClick={onTogglePlay}
            disabled={!state.duration}
            aria-label={state.playing ? `Pause Deck ${deckId}` : `Play Deck ${deckId}`}
            className={`cdj-transport-circle relative rounded-full flex items-center justify-center cursor-pointer disabled:opacity-40 ${
              isMicro ? 'w-10 h-10' : 'w-12 h-12'
            }`}
            style={{
              background: 'radial-gradient(circle at 35% 30%, #273244 0%, #0f172a 72%, #060911 100%)',
            }}
          >
            <svg viewBox="0 0 64 64" className="w-full h-full pointer-events-none">
              <circle cx="32" cy="32" r="28" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="1.5" />
              <circle
                cx="32"
                cy="32"
                r="25"
                fill="none"
                stroke="#22c55e"
                strokeWidth="3"
                className="cdj-led-play-ring"
                opacity={state.playing ? 1 : 0.45}
              />
              {state.playing ? (
                <g fill="#22c55e">
                  <rect x="24" y="22" width="5" height="20" rx="1.5" />
                  <rect x="35" y="22" width="5" height="20" rx="1.5" />
                </g>
              ) : (
                <polygon points="26,21 44,32 26,43" fill="#22c55e" />
              )}
            </svg>
          </button>

          {/* Tactile Vector Circular Cue Button (Amber LED Ring) */}
          <button
            type="button"
            onPointerDown={() => {
              setCuePressed(true);
              onCueDown();
            }}
            onPointerUp={() => {
              setCuePressed(false);
              onCueUp();
            }}
            onPointerLeave={() => {
              if (cuePressed) {
                setCuePressed(false);
                onCueUp();
              }
            }}
            disabled={!state.duration}
            aria-label={`Cue Deck ${deckId}`}
            className={`cdj-transport-circle relative rounded-full flex items-center justify-center cursor-pointer disabled:opacity-40 ${
              isMicro ? 'w-10 h-10' : 'w-12 h-12'
            }`}
            style={{
              background: 'radial-gradient(circle at 35% 30%, #273244 0%, #0f172a 72%, #060911 100%)',
            }}
          >
            <svg viewBox="0 0 64 64" className="w-full h-full pointer-events-none">
              <circle cx="32" cy="32" r="28" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="1.5" />
              <circle
                cx="32"
                cy="32"
                r="25"
                fill="none"
                stroke="#f59e0b"
                strokeWidth="3"
                className="cdj-led-cue-ring"
                opacity={isCueActive ? 1 : 0.45}
              />
              <text
                x="32"
                y="35.5"
                textAnchor="middle"
                fill="#fbbf24"
                fontSize="12"
                fontWeight="700"
                fontFamily="Outfit, system-ui, sans-serif"
                letterSpacing="0.8"
              >
                CUE
              </text>
            </svg>
          </button>
        </div>

        {/* 4-Beat Auto-Loop + Sync Controls */}
        <div className="flex items-center gap-1.5 flex-1 justify-end">
          <button
            type="button"
            onClick={() => onLoopToggle(4)}
            disabled={!state.duration}
            className={`${
              isMicro ? 'h-8 px-2.5 text-[11px]' : 'h-9 px-3 text-xs'
            } rounded-xl font-display font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-40 transition-colors whitespace-nowrap`}
            style={{
              background: isFourBeatActive ? '#f59e0b' : skin.buttonBg,
              color: isFourBeatActive ? '#0b0f16' : skin.buttonText,
              border: `1px solid ${isFourBeatActive ? '#f59e0b' : skin.buttonBorder}`,
              boxShadow: isFourBeatActive ? '0 0 14px rgba(245, 158, 11, 0.45)' : 'none',
            }}
            title="Toggle 4-beat auto loop"
          >
            <Repeat className="w-3.5 h-3.5" />
            <span>4-Beat</span>
          </button>

          <button
            type="button"
            onClick={onSync}
            disabled={!state.duration || otherEffectiveBpm <= 0}
            className={`${
              isMicro ? 'h-8 px-2.5 text-[11px]' : 'h-9 px-3 text-xs'
            } rounded-xl font-display font-semibold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40 transition-colors whitespace-nowrap`}
            style={{
              background: isBeatMatched ? deckColors.accentSoft : skin.buttonBg,
              color: isBeatMatched ? deckColors.accentText : skin.buttonText,
              border: `1px solid ${isBeatMatched ? deckColors.accent : skin.buttonBorder}`,
            }}
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>Sync</span>
          </button>
        </div>
      </div>
    </section>
  );
}
