import { useMemo, useRef, useState } from 'react';

// Tactile scalable <svg viewBox="0 0 400 400"> direct-drive jog wheel
// driven by --jog-rotation and --track-progress CSS variables on the deck root.
const SECONDS_PER_REV = 1.8;

function hashTitle(str = '') {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function JogWheel({
  deckId,
  trackTitle,
  bpm,
  currentSec,
  duration,
  playing,
  scratching,
  tension = 0.5,
  deckColors,
  skin,
  size = 200,
  onTensionChange,
  onScratchStart,
  onScratchMove,
  onScratchEnd,
}) {
  const wheelRef = useRef(null);
  const dragRef = useRef(null);
  const tensionDragRef = useRef(null);
  const [hovered, setHovered] = useState(false);

  const ticks = useMemo(() => {
    const arr = [];
    for (let i = 0; i < 72; i++) {
      const deg = i * 5;
      const rad = ((deg - 90) * Math.PI) / 180;
      const major = i % 6 === 0;
      const r1 = major ? 176 : 181;
      const r2 = 191;
      arr.push({
        i,
        major,
        x1: 200 + r1 * Math.cos(rad),
        y1: 200 + r1 * Math.sin(rad),
        x2: 200 + r2 * Math.cos(rad),
        y2: 200 + r2 * Math.sin(rad),
      });
    }
    return arr;
  }, []);

  const progress = duration > 0 ? Math.max(0, Math.min(1, currentSec / duration)) : 0;
  const lcdRadius = 64;
  const lcdCirc = 2 * Math.PI * lcdRadius;
  const lcdOffset = lcdCirc * (1 - progress);

  // Procedural pure-vector artwork parameters derived from track title
  const artSeed = useMemo(() => hashTitle(trackTitle || `Deck ${deckId}`), [trackTitle, deckId]);
  const artPoints = useMemo(() => {
    const pts = [];
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const amp = 18 + ((artSeed >> (i * 2)) % 22);
      pts.push(`${(200 + amp * Math.cos(ang)).toFixed(1)},${(200 + amp * Math.sin(ang)).toFixed(1)}`);
    }
    return pts.join(' ');
  }, [artSeed]);

  const getAngleFromEvent = (e) => {
    const rect = wheelRef.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    return Math.atan2(e.clientY - cy, e.clientX - cx);
  };

  const handlePointerDown = (e) => {
    if (!duration) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const angle = getAngleFromEvent(e);
    const now = performance.now();
    dragRef.current = {
      lastAngle: angle,
      virtualSec: currentSec,
      lastTime: now,
      velocity: 0,
    };
    onScratchStart();
  };

  const handlePointerMove = (e) => {
    const drag = dragRef.current;
    if (!drag) return;
    const angle = getAngleFromEvent(e);
    let delta = angle - drag.lastAngle;
    if (delta > Math.PI) delta -= 2 * Math.PI;
    if (delta < -Math.PI) delta += 2 * Math.PI;

    const now = performance.now();
    const dt = Math.max(0.002, (now - drag.lastTime) / 1000);
    const deltaSec = (delta / (2 * Math.PI)) * SECONDS_PER_REV;

    drag.virtualSec = Math.max(0, Math.min(duration, drag.virtualSec + deltaSec));
    const instVel = deltaSec / dt;
    const damping = 0.35 + tension * 0.35;
    drag.velocity = drag.velocity * damping + instVel * (1 - damping);
    drag.lastAngle = angle;
    drag.lastTime = now;

    onScratchMove(drag.virtualSec);
  };

  const handlePointerUp = (e) => {
    const drag = dragRef.current;
    if (!drag) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    const stale = performance.now() - drag.lastTime > 65;
    const glideScale = 0.45 - tension * 0.28;
    const releaseVel = stale ? 0 : Math.max(-8, Math.min(8, drag.velocity));
    dragRef.current = null;
    onScratchEnd(playing ? null : releaseVel * glideScale);
  };

  const handleTensionPointerDown = (e) => {
    e.stopPropagation();
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    tensionDragRef.current = { startY: e.clientY, startVal: tension };
  };

  const handleTensionPointerMove = (e) => {
    if (!tensionDragRef.current || !onTensionChange) return;
    const dy = tensionDragRef.current.startY - e.clientY;
    const next = Math.max(0, Math.min(1, tensionDragRef.current.startVal + dy / 90));
    onTensionChange(next);
  };

  const handleTensionPointerUp = (e) => {
    if (!tensionDragRef.current) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    tensionDragRef.current = null;
  };

  const tensionAngle = -135 + tension * 270;
  const uid = `d${deckId}`;

  return (
    <div className="relative flex items-center justify-center select-none">
      <div
        className="relative flex items-center justify-center shrink-0"
        style={{ width: size, height: size }}
      >
        <svg
          ref={wheelRef}
          viewBox="0 0 400 400"
          role="application"
          aria-label={`Deck ${deckId} jog wheel. Drag in a circle to scratch.`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerEnter={() => setHovered(true)}
          onPointerLeave={() => setHovered(false)}
          className="w-full h-full touch-none cursor-grab active:cursor-grabbing overflow-visible"
          style={{
            filter: scratching
              ? `drop-shadow(0 0 18px ${deckColors.accent}66)`
              : hovered
              ? `drop-shadow(0 0 10px ${deckColors.accent}44)`
              : 'drop-shadow(0 10px 18px rgba(0, 0, 0, 0.45))',
            transition: 'filter 140ms ease',
          }}
        >
          <defs>
            {/* Brushed metallic concentric outer housing */}
            <radialGradient id={`${uid}-metal-rim`} cx="50%" cy="45%" r="55%">
              <stop offset="0%" stopColor="#475569" />
              <stop offset="55%" stopColor="#1e293b" />
              <stop offset="84%" stopColor="#64748b" />
              <stop offset="93%" stopColor="#cbd5e1" />
              <stop offset="100%" stopColor="#0f172a" />
            </radialGradient>

            {/* Brushed platter sheen */}
            <linearGradient id={`${uid}-brushed`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#e2e8f0" stopOpacity="0.28" />
              <stop offset="32%" stopColor="#ffffff" stopOpacity="0.06" />
              <stop offset="52%" stopColor="#94a3b8" stopOpacity="0.32" />
              <stop offset="78%" stopColor="#0f172a" stopOpacity="0.55" />
              <stop offset="100%" stopColor="#cbd5e1" stopOpacity="0.22" />
            </linearGradient>

            {/* Dark concentric vinyl platter gradient */}
            <radialGradient id={`${uid}-platter`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#060911" />
              <stop offset="48%" stopColor="#111827" />
              <stop offset="68%" stopColor="#1f2937" />
              <stop offset="85%" stopColor="#0b101b" />
              <stop offset="97%" stopColor="#334155" />
              <stop offset="100%" stopColor="#090d16" />
            </radialGradient>

            {/* Center LCD procedural vector artwork gradient */}
            <radialGradient id={`${uid}-lcd-art`} cx="35%" cy="30%" r="75%">
              <stop offset="0%" stopColor={deckColors.accent} stopOpacity="0.85" />
              <stop offset="55%" stopColor={deckColors.waveLow || '#0369a1'} stopOpacity="0.55" />
              <stop offset="100%" stopColor="#050811" stopOpacity="0.98" />
            </radialGradient>

            <clipPath id={`${uid}-lcd-clip`}>
              <circle cx="200" cy="200" r="56" />
            </clipPath>
          </defs>

          {/* Outer Beveled Metallic Chassis Ring */}
          <circle cx="200" cy="200" r="194" fill={`url(#${uid}-metal-rim)`} stroke={skin.panelBorder} strokeWidth="2" />
          <circle cx="200" cy="200" r="175" fill="#090d16" stroke="rgba(255,255,255,0.16)" strokeWidth="1.5" />

          {/* Knurled Outer Edge Ticks */}
          <g opacity="0.82">
            {ticks.map((t) => (
              <line
                key={t.i}
                x1={t.x1}
                y1={t.y1}
                x2={t.x2}
                y2={t.y2}
                stroke={t.major ? deckColors.accent : '#cbd5e1'}
                strokeWidth={t.major ? '2.4' : '1.3'}
                strokeLinecap="round"
                opacity={t.major ? 0.95 : 0.45}
              />
            ))}
          </g>

          {/* Rotating Brushed Platter + White Vinyl-Cue Marker (driven by --jog-rotation) */}
          <g className="cdj-jog-rotator">
            <circle cx="200" cy="200" r="168" fill={`url(#${uid}-platter)`} />
            <circle cx="200" cy="200" r="168" fill={`url(#${uid}-brushed)`} />

            {/* Concentric vinyl micro-grooves */}
            {[152, 138, 124, 110, 96, 82].map((rVal) => (
              <circle
                key={rVal}
                cx="200"
                cy="200"
                r={rVal}
                fill="none"
                stroke="rgba(255,255,255,0.08)"
                strokeWidth="1"
              />
            ))}

            {/* Brushed metallic inner bezel ring */}
            <circle
              cx="200"
              cy="200"
              r="72"
              fill="none"
              stroke="rgba(226,232,240,0.45)"
              strokeWidth="2.5"
            />

            {/* Rotating White Vinyl-Cue Marker */}
            <rect
              x="196.5"
              y="40"
              width="7"
              height="44"
              rx="3.5"
              fill="#ffffff"
              stroke={deckColors.accent}
              strokeWidth="1.2"
            />
            <circle cx="200" cy="94" r="3" fill="#ffffff" opacity="0.9" />
          </g>

          {/* Center Circular LCD Display */}
          <g>
            <circle cx="200" cy="200" r="68" fill="#060912" stroke="rgba(255,255,255,0.22)" strokeWidth="2" />

            {/* Progress Track Ring on LCD perimeter driven by --track-progress */}
            <circle cx="200" cy="200" r={lcdRadius} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="4" />
            <circle
              cx="200"
              cy="200"
              r={lcdRadius}
              fill="none"
              stroke={deckColors.accent}
              strokeWidth="4"
              strokeDasharray={lcdCirc}
              strokeDashoffset={lcdOffset}
              strokeLinecap="round"
              transform="rotate(-90 200 200)"
              opacity={duration > 0 ? 0.95 : 0.25}
              style={{
                strokeDashoffset: `calc(${lcdCirc.toFixed(3)} * (1 - var(--track-progress, 0)))`,
              }}
            />

            {/* Pure Vector Track Artwork inside Center LCD */}
            <g clipPath={`url(#${uid}-lcd-clip)`}>
              <circle cx="200" cy="200" r="56" fill={`url(#${uid}-lcd-art)`} />
              <polygon
                points={artPoints}
                fill={deckColors.accent}
                fillOpacity="0.28"
                stroke="#ffffff"
                strokeOpacity="0.35"
                strokeWidth="1.2"
              />
              <circle cx="200" cy="200" r="34" fill="rgba(5, 9, 18, 0.72)" stroke="rgba(255,255,255,0.18)" strokeWidth="1" />
            </g>

            {/* LCD BPM & Deck Readout */}
            <text
              x="200"
              y="181"
              textAnchor="middle"
              fill={deckColors.accent}
              fontSize="12"
              fontWeight="700"
              fontFamily="Outfit, system-ui, sans-serif"
              letterSpacing="1.5"
            >
              DECK {deckId}
            </text>
            <text
              x="200"
              y="206"
              textAnchor="middle"
              fill="#ffffff"
              fontSize="22"
              fontWeight="700"
              fontFamily="JetBrains Mono, monospace"
            >
              {bpm ? bpm.toFixed(1) : '--.-'}
            </text>
            <text
              x="200"
              y="224"
              textAnchor="middle"
              fill="#cbd5e1"
              fontSize="10"
              fontWeight="600"
              fontFamily="JetBrains Mono, monospace"
              letterSpacing="1"
            >
              BPM
            </text>
          </g>

          {/* Fixed 12 o'clock Scratch Needle Tick */}
          <polygon points="195,4 205,4 200,15" fill={scratching || playing ? deckColors.accent : '#94a3b8'} />

          {/* Corner Vector Tension Adjust Knob (top-right) */}
          <g
            role="slider"
            aria-label={`Deck ${deckId} jog tension`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(tension * 100)}
            onPointerDown={handleTensionPointerDown}
            onPointerMove={handleTensionPointerMove}
            onPointerUp={handleTensionPointerUp}
            onPointerCancel={handleTensionPointerUp}
            onDoubleClick={(e) => {
              e.stopPropagation();
              if (onTensionChange) onTensionChange(0.5);
            }}
            className="cursor-ns-resize"
          >
            <circle cx="358" cy="42" r="24" fill="#0f172a" stroke="rgba(255,255,255,0.28)" strokeWidth="1.5" />
            <circle cx="358" cy="42" r="17" fill={`url(#${uid}-metal-rim)`} stroke="rgba(255,255,255,0.4)" strokeWidth="1" />
            <g transform={`rotate(${tensionAngle} 358 42)`}>
              <line x1="358" y1="42" x2="358" y2="27" stroke={deckColors.accent} strokeWidth="2.8" strokeLinecap="round" />
            </g>
            <text
              x="358"
              y="76"
              textAnchor="middle"
              fill={skin.textMuted}
              fontSize="9"
              fontWeight="700"
              fontFamily="Manrope, sans-serif"
              letterSpacing="0.8"
            >
              TENSION
            </text>
          </g>
        </svg>
      </div>

      {!trackTitle && (
        <span className="sr-only">No track loaded on Deck {deckId}</span>
      )}
    </div>
  );
}
