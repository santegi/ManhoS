import { useRef, useState } from 'react';

// Precision vertical-drag rotary knob with double-click reset, arc LED ring,
// and keyboard arrow support for tactile DJ mixer EQ, Trim, Filter, and Master controls.
export function RotaryKnob({
  label,
  value,
  min = -1,
  max = 1,
  defaultValue = 0,
  step = 0.02,
  size = 44,
  accent,
  skin,
  killed = false,
  onChange,
  formatValue,
}) {
  const dragRef = useRef(null);
  const [active, setActive] = useState(false);

  const clamped = Math.max(min, Math.min(max, value));
  const norm = (clamped - min) / (max - min || 1);
  const startAngle = -135;
  const endAngle = 135;
  const angle = startAngle + norm * (endAngle - startAngle);
  const centerNorm = (defaultValue - min) / (max - min || 1);

  const radius = size * 0.44;
  const cx = size / 2;
  const cy = size / 2;

  const polar = (deg) => {
    const rad = ((deg - 90) * Math.PI) / 180;
    return { x: cx + radius * Math.cos(rad), y: cy + radius * Math.sin(rad) };
  };

  const describeArc = (fromDeg, toDeg) => {
    if (Math.abs(toDeg - fromDeg) < 0.8) return '';
    const a = fromDeg < toDeg ? fromDeg : toDeg;
    const b = fromDeg < toDeg ? toDeg : fromDeg;
    const start = polar(b);
    const end = polar(a);
    const largeArc = b - a <= 180 ? '0' : '1';
    return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${radius.toFixed(2)} ${radius.toFixed(2)} 0 ${largeArc} 0 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
  };

  const activeStartDeg = startAngle + centerNorm * (endAngle - startAngle);
  const trackPath = describeArc(startAngle, endAngle);
  const valuePath = killed ? '' : describeArc(activeStartDeg, angle);

  const handlePointerDown = (e) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setActive(true);
    dragRef.current = {
      startY: e.clientY,
      startValue: clamped,
    };
  };

  const handlePointerMove = (e) => {
    if (!dragRef.current) return;
    const dy = dragRef.current.startY - e.clientY;
    const sensitivity = e.shiftKey ? 420 : 150;
    const next = dragRef.current.startValue + (dy / sensitivity) * (max - min);
    onChange(Math.max(min, Math.min(max, next)));
  };

  const handlePointerUp = (e) => {
    if (dragRef.current) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if already released
      }
      dragRef.current = null;
      setActive(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
      e.preventDefault();
      onChange(Math.min(max, clamped + step * (e.shiftKey ? 4 : 1)));
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
      e.preventDefault();
      onChange(Math.max(min, clamped - step * (e.shiftKey ? 4 : 1)));
    } else if (e.key === 'Home' || e.key === 'Backspace') {
      e.preventDefault();
      onChange(defaultValue);
    }
  };

  const displayText = formatValue ? formatValue(clamped) : '';

  return (
    <div className="flex flex-col items-center gap-1 select-none">
      <div
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={Number(clamped.toFixed(2))}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDoubleClick={() => onChange(defaultValue)}
        onKeyDown={handleKeyDown}
        className="relative flex items-center justify-center rounded-full cursor-ns-resize touch-none focus-visible:outline-2 focus-visible:outline-offset-2"
        style={{
          width: size,
          height: size,
          outlineColor: accent,
        }}
        title={`${label} (drag vertically, double-click to reset)`}
      >
        <svg width={size} height={size} className="overflow-visible pointer-events-none">
          <path
            d={trackPath}
            fill="none"
            stroke={skin.knobRing}
            strokeWidth={3}
            strokeLinecap="round"
          />
          {valuePath && (
            <path
              d={valuePath}
              fill="none"
              stroke={accent}
              strokeWidth={3}
              strokeLinecap="round"
            />
          )}
        </svg>

        <div
          className="absolute rounded-full flex items-center justify-center transition-transform duration-75"
          style={{
            width: size * 0.68,
            height: size * 0.68,
            background: skin.knobBody,
            border: `1px solid ${active ? accent : skin.knobRing}`,
            boxShadow: active
              ? `0 0 10px ${accent}55, inset 0 1px 0 rgba(255,255,255,0.22)`
              : '0 2px 6px rgba(0,0,0,0.38), inset 0 1px 0 rgba(255,255,255,0.18)',
            transform: `rotate(${angle}deg)`,
          }}
        >
          <span
            className="block rounded-full"
            style={{
              width: 2.5,
              height: size * 0.22,
              backgroundColor: killed ? '#ef4444' : skin.knobIndicator,
              transform: `translateY(-${size * 0.14}px)`,
            }}
          />
        </div>
      </div>

      <div className="flex flex-col items-center leading-tight">
        <span
          className="text-[11px] font-medium tracking-tight whitespace-nowrap"
          style={{ color: killed ? '#ef4444' : skin.textSecondary }}
        >
          {label}
        </span>
        {displayText && (
          <span
            className="font-mono text-[10px] tabular-nums"
            style={{ color: active ? accent : skin.textMuted }}
          >
            {displayText}
          </span>
        )}
      </div>
    </div>
  );
}
