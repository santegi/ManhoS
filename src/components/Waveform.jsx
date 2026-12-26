import { useId, useMemo, useRef } from 'react';

function formatTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '0:00.0';
  const mins = Math.floor(sec / 60);
  const rem = sec - mins * 60;
  const whole = Math.floor(rem);
  const tenths = Math.floor((rem - whole) * 10);
  return `${mins}:${String(whole).padStart(2, '0')}.${tenths}`;
}

// High-contrast pure-vector <svg> screen with scrolling RGB waveform,
// red center playhead needle, beat-grid markers, and monospace time-remaining readout.
const WINDOW_SEC = 10; // ±5 seconds around center red playhead

export function Waveform({
  waveform,
  duration,
  currentSec,
  bpm,
  firstBeatSec = 0,
  loop,
  cues,
  scratching,
  deckColors,
  skin,
  height = 76,
  onSeek,
}) {
  const gradId = useId();
  const screenRef = useRef(null);
  const dragRef = useRef(null);

  const halfWindow = WINDOW_SEC / 2;
  const startWindowSec = currentSec - halfWindow;
  const endWindowSec = currentSec + halfWindow;
  const remaining = Math.max(0, (duration || 0) - currentSec);

  // Sample visible RGB waveform bars (~96 bars across 600px viewBox for crisp vector speed)
  const visibleBars = useMemo(() => {
    if (!waveform || !waveform.peaks || !waveform.peaks.length || !duration) return [];
    const bins = waveform.peaks.length;
    const barCount = 92;
    const bars = [];
    for (let i = 0; i < barCount; i++) {
      const t = startWindowSec + (i / (barCount - 1)) * WINDOW_SEC;
      if (t < 0 || t > duration) continue;
      const idx = Math.min(bins - 1, Math.max(0, Math.floor((t / duration) * bins)));
      const peak = waveform.peaks[idx] || 0;
      const low = waveform.low[idx] || 0;
      const mid = waveform.mid[idx] || 0;
      const high = waveform.high[idx] || 0;
      const x = (i / (barCount - 1)) * 600;
      bars.push({
        i,
        x,
        passed: t < currentSec,
        peak,
        low,
        mid,
        high,
      });
    }
    return bars;
  }, [waveform, duration, currentSec, startWindowSec]);

  // Visible scrolling beat-grid markers
  const beatMarkers = useMemo(() => {
    if (!bpm || bpm <= 40 || !duration) return [];
    const beatSec = 60 / bpm;
    const firstIdx = Math.max(0, Math.floor((startWindowSec - firstBeatSec) / beatSec));
    const lastIdx = Math.ceil((endWindowSec - firstBeatSec) / beatSec);
    const list = [];
    for (let b = firstIdx; b <= lastIdx; b++) {
      const t = firstBeatSec + b * beatSec;
      if (t < 0 || t > duration) continue;
      const x = ((t - startWindowSec) / WINDOW_SEC) * 600;
      if (x < 0 || x > 600) continue;
      list.push({
        b,
        x,
        isBar: ((b % 4) + 4) % 4 === 0,
      });
    }
    return list;
  }, [bpm, duration, firstBeatSec, startWindowSec, endWindowSec]);

  // Loop highlight in scrolling window
  const loopRect = useMemo(() => {
    if (!loop || !loop.active || loop.endSec <= loop.startSec || !duration) return null;
    const x1 = Math.max(0, ((loop.startSec - startWindowSec) / WINDOW_SEC) * 600);
    const x2 = Math.min(600, ((loop.endSec - startWindowSec) / WINDOW_SEC) * 600);
    if (x2 <= 0 || x1 >= 600 || x2 <= x1) return null;
    return { x: x1, width: x2 - x1 };
  }, [loop, duration, startWindowSec]);

  // Hot cue markers in scrolling window
  const visibleCues = useMemo(() => {
    if (!cues || !duration) return [];
    const palette = ['#f59e0b', '#38bdf8', '#22c55e', '#fb7185'];
    return cues
      .map((sec, slot) => {
        if (sec == null) return null;
        const x = ((sec - startWindowSec) / WINDOW_SEC) * 600;
        if (x < -10 || x > 610) return null;
        return { slot, x, color: palette[slot % 4] };
      })
      .filter(Boolean);
  }, [cues, duration, startWindowSec]);

  const handleScreenPointerDown = (e) => {
    if (!duration || !screenRef.current) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      startX: e.clientX,
      startSec: currentSec,
      rectWidth: screenRef.current.getBoundingClientRect().width || 300,
    };
  };

  const handleScreenPointerMove = (e) => {
    const drag = dragRef.current;
    if (!drag || !duration) return;
    const dx = e.clientX - drag.startX;
    // Dragging waveform left advances forward in time like tape/vinyl scrub
    const deltaSec = -(dx / drag.rectWidth) * WINDOW_SEC;
    const targetSec = Math.max(0, Math.min(duration, drag.startSec + deltaSec));
    onSeek(targetSec / duration);
  };

  const handleScreenPointerUp = (e) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
  };

  const handleOverviewSeek = (e) => {
    if (!duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const norm = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    onSeek(norm);
  };

  const progressPct = duration > 0 ? Math.max(0, Math.min(100, (currentSec / duration) * 100)) : 0;

  return (
    <div
      className="relative w-full rounded-xl overflow-hidden flex flex-col"
      style={{
        background: '#050810',
        border: `1px solid ${skin.screenBorder}`,
        boxShadow: 'inset 0 2px 10px rgba(0, 0, 0, 0.75)',
      }}
    >
      {/* Top Vector Screen Bezel: Elapsed + Status + High-Contrast Monospace Time Remaining */}
      <div className="flex items-center justify-between px-2.5 py-1 border-b border-white/10 bg-black/50 text-[10px] font-mono tabular-nums">
        <span className="text-slate-300">{formatTime(currentSec)}</span>
        <span
          className="text-[9px] font-semibold tracking-wider uppercase"
          style={{ color: scratching ? '#ef4444' : deckColors.accent }}
        >
          {scratching
            ? 'SCRATCH'
            : loop?.active
            ? `LOOP ${loop.beats}B`
            : duration > 0
            ? 'REMAIN'
            : 'EMPTY'}
        </span>
        <span className="text-xs font-bold tracking-tight text-white">
          -{formatTime(remaining)}
        </span>
      </div>

      {/* Scrolling Vector RGB Waveform + Beat-Grid + Center Red Playhead Needle */}
      <div
        ref={screenRef}
        onPointerDown={handleScreenPointerDown}
        onPointerMove={handleScreenPointerMove}
        onPointerUp={handleScreenPointerUp}
        onPointerCancel={handleScreenPointerUp}
        className="relative w-full cursor-ew-resize touch-none"
        style={{ height }}
      >
        <svg
          viewBox="0 0 600 100"
          preserveAspectRatio="none"
          className="w-full h-full block pointer-events-none"
          aria-label="Scrolling RGB waveform"
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#070c18" />
              <stop offset="50%" stopColor="#0b1324" />
              <stop offset="100%" stopColor="#070c18" />
            </linearGradient>
          </defs>

          <rect x="0" y="0" width="600" height="100" fill={`url(#${gradId})`} />

          {/* Subtle grid horizon line */}
          <line x1="0" y1="50" x2="600" y2="50" stroke="rgba(255,255,255,0.1)" strokeWidth="1" />

          {/* Loop region shading */}
          {loopRect && (
            <g>
              <rect x={loopRect.x} y="0" width={loopRect.width} height="100" fill={deckColors.accent} fillOpacity="0.18" />
              <line x1={loopRect.x} y1="0" x2={loopRect.x} y2="100" stroke={deckColors.accent} strokeWidth="2" />
              <line
                x1={loopRect.x + loopRect.width}
                y1="0"
                x2={loopRect.x + loopRect.width}
                y2="100"
                stroke={deckColors.accent}
                strokeWidth="2"
              />
            </g>
          )}

          {/* Scrolling Beat-Grid Markers */}
          <g>
            {beatMarkers.map((m) => (
              <g key={m.b}>
                <line
                  x1={m.x}
                  y1="0"
                  x2={m.x}
                  y2="100"
                  stroke={m.isBar ? 'rgba(255, 255, 255, 0.36)' : 'rgba(148, 163, 184, 0.16)'}
                  strokeWidth={m.isBar ? '1.6' : '1'}
                />
                {m.isBar && <rect x={m.x - 2} y="0" width="4" height="5" fill="#f59e0b" />}
              </g>
            ))}
          </g>

          {/* Scrolling RGB 3-Band Waveform Bars */}
          <g>
            {visibleBars.map((b) => {
              const totalH = Math.max(4, b.peak * 44);
              const lowH = Math.max(2, totalH * (0.45 + b.low * 0.55));
              const midH = Math.max(1.5, totalH * (0.3 + b.mid * 0.48));
              const hiH = Math.max(1, totalH * (0.15 + b.high * 0.38));
              const alpha = b.passed ? 0.42 : 0.95;

              return (
                <g key={b.i} opacity={alpha}>
                  {/* Red Low-End Bass Layer */}
                  <rect x={b.x - 2.2} y={50 - lowH} width="4.4" height={lowH * 2} rx="1" fill="#ef4444" />
                  {/* Green Mid-Range Body */}
                  <rect x={b.x - 1.8} y={50 - midH} width="3.6" height={midH * 2} rx="1" fill="#22c55e" />
                  {/* Blue/Cyan Highs & Transients */}
                  <rect x={b.x - 1.2} y={50 - hiH} width="2.4" height={hiH * 2} rx="0.8" fill="#38bdf8" />
                </g>
              );
            })}
          </g>

          {/* Hot Cue Flags */}
          {visibleCues.map((c) => (
            <g key={c.slot}>
              <line x1={c.x} y1="0" x2={c.x} y2="100" stroke={c.color} strokeWidth="1.8" />
              <polygon points={`${c.x - 5},0 ${c.x + 5},0 ${c.x},9`} fill={c.color} />
            </g>
          ))}

          {/* Fixed Center Red Playhead Needle */}
          <g>
            <line x1="300" y1="0" x2="300" y2="100" stroke="#ef4444" strokeWidth="2.6" />
            <polygon points="294,0 306,0 300,9" fill="#ef4444" />
            <polygon points="294,100 306,100 300,91" fill="#ef4444" />
          </g>
        </svg>

        {!duration && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <span className="font-mono text-[11px] text-slate-400">Load track to render RGB waveform</span>
          </div>
        )}
      </div>

      {/* Bottom Interactive Track Overview Strip for Quick Scrubbing */}
      <div
        role="slider"
        aria-label="Track overview scrubber"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progressPct)}
        onPointerDown={handleOverviewSeek}
        className="relative h-2 w-full bg-slate-900/95 border-t border-white/10 cursor-pointer"
        title="Click anywhere to jump within track"
      >
        <div
          className="h-full transition-[width] duration-75"
          style={{
            width: `${progressPct}%`,
            background: `linear-gradient(90deg, ${deckColors.accent}, #ef4444)`,
          }}
        />
        <div
          className="absolute top-0 bottom-0 w-0.5 bg-red-500"
          style={{ left: `${progressPct}%` }}
        />
      </div>
    </div>
  );
}
