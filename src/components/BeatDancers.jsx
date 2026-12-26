import { useEffect, useState } from 'react';

// Beat-synced stage dancers driven directly by active deck BPM & live audio energy.
export function BeatDancers({ bpm, playing, level, deckAColor, deckBColor, skin }) {
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    if (!playing || bpm <= 0) return undefined;
    let rafId = null;
    let last = performance.now();
    const tick = (now) => {
      const dt = (now - last) / 1000;
      last = now;
      const beatsPerSec = bpm / 60;
      setPhase((p) => (p + dt * beatsPerSec) % 4);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [playing, bpm]);

  const beatPulse = playing ? Math.pow(Math.max(0, Math.cos(phase * Math.PI * 2)), 4) : 0;
  const energy = Math.min(1, level * 1.3 + beatPulse * 0.45);

  const dancers = [
    { offset: 0, color: deckAColor, flip: 1 },
    { offset: 0.5, color: deckBColor, flip: -1 },
    { offset: 1, color: deckAColor, flip: 1 },
  ];

  return (
    <div
      className="rounded-xl px-3 py-1.5 flex items-center justify-between gap-4 overflow-hidden"
      style={{
        background: skin.recessBg,
        border: `1px solid ${skin.recessBorder}`,
      }}
      aria-label="Beat-synced dancers stage"
    >
      <div className="flex flex-col leading-tight shrink-0">
        <span className="font-display text-[11px] font-semibold" style={{ color: skin.textPrimary }}>
          Beat Stage
        </span>
        <span className="font-mono text-[10px] tabular-nums" style={{ color: skin.textMuted }}>
          {playing && bpm > 0 ? `${bpm.toFixed(1)} BPM` : 'Paused'}
        </span>
      </div>

      <div className="flex items-end justify-center gap-5 flex-1 h-12">
        {dancers.map((d, idx) => {
          const swing = playing ? Math.sin((phase + d.offset) * Math.PI) : 0;
          const bounce = playing ? Math.abs(Math.sin((phase + d.offset) * Math.PI)) * (4 + energy * 5) : 0;
          const armL = playing ? -18 + swing * 28 : -8;
          const armR = playing ? 18 + swing * 28 : 8;
          const lean = playing ? swing * 7 * d.flip : 0;

          return (
            <svg
              key={idx}
              width="34"
              height="44"
              viewBox="0 0 40 52"
              className="overflow-visible"
              style={{
                transform: `translateY(${-bounce.toFixed(1)}px) rotate(${lean.toFixed(1)}deg)`,
              }}
            >
              {/* Floor shadow */}
              <ellipse
                cx="20"
                cy="49"
                rx={10 - bounce * 0.35}
                ry="2.5"
                fill={d.color}
                opacity={0.22 + beatPulse * 0.25}
              />
              {/* Head */}
              <circle cx="20" cy="11" r="4.5" fill={d.color} />
              {/* Torso */}
              <line
                x1="20"
                y1="16"
                x2="20"
                y2="32"
                stroke={d.color}
                strokeWidth="3.5"
                strokeLinecap="round"
              />
              {/* Left Arm */}
              <line
                x1="20"
                y1="19"
                x2={20 - 11}
                y2={19 + armL * 0.35}
                stroke={d.color}
                strokeWidth="2.8"
                strokeLinecap="round"
              />
              {/* Right Arm */}
              <line
                x1="20"
                y1="19"
                x2={20 + 11}
                y2={19 + armR * 0.35}
                stroke={d.color}
                strokeWidth="2.8"
                strokeLinecap="round"
              />
              {/* Left Leg */}
              <line
                x1="20"
                y1="32"
                x2={14 + swing * 3}
                y2="46"
                stroke={d.color}
                strokeWidth="3"
                strokeLinecap="round"
              />
              {/* Right Leg */}
              <line
                x1="20"
                y1="32"
                x2={26 - swing * 3}
                y2="46"
                stroke={d.color}
                strokeWidth="3"
                strokeLinecap="round"
              />
            </svg>
          );
        })}
      </div>

      {/* Beat bar pulse indicator */}
      <div className="flex items-end gap-1 h-7 shrink-0">
        {[0, 1, 2, 3].map((step) => {
          const active = playing && Math.floor(phase) % 4 === step;
          return (
            <span
              key={step}
              className="w-1.5 rounded-full transition-all duration-75"
              style={{
                height: active ? 24 : 8,
                backgroundColor: active ? deckAColor : skin.vuTrack,
              }}
            />
          );
        })}
      </div>
    </div>
  );
}
