import { RotateCcw, X } from 'lucide-react';
import { EQ_BANDS } from '../audio/audioEngine.js';

const PRESETS = [
  { id: 'flat', label: 'Flat', gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { id: 'club', label: 'Club Bass', gains: [5, 4.5, 3, 1, -1, 0, 1.5, 2.5, 3, 2] },
  { id: 'vocal', label: 'Vocal', gains: [-2, -1.5, 0, 1, 3.5, 4, 3, 1.5, 0.5, 0] },
  { id: 'sparkle', label: 'Crisp Air', gains: [1, 0.5, 0, 0, 0, 1, 2.5, 4, 5, 4.5] },
  { id: 'night', label: 'Warm', gains: [3, 2, 1.5, 1, 0, -1, -2, -2.5, -3, -3.5] },
];

function formatBand(freq) {
  return freq >= 1000 ? `${freq / 1000}k` : `${freq}`;
}

export function TenBandEqModal({ gains, skin, onChangeBand, onApplyPreset, onClose }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="10-Band Master Equalizer"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-2xl p-5 flex flex-col gap-4"
        style={{
          background: skin.panelBg,
          border: `1px solid ${skin.panelBorder}`,
          boxShadow: skin.panelShadow,
          color: skin.textPrimary,
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-semibold">10-Band Master EQ</h3>
            <p className="text-xs" style={{ color: skin.textMuted }}>
              Shapes the final stereo master output across 32 Hz – 16 kHz.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onApplyPreset(PRESETS[0].gains)}
              className="h-8 px-2.5 rounded-lg text-xs font-medium flex items-center gap-1 cursor-pointer"
              style={{
                background: skin.buttonBg,
                border: `1px solid ${skin.buttonBorder}`,
                color: skin.buttonText,
              }}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Flat
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close 10-Band EQ"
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
        </div>

        {/* Preset pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onApplyPreset(p.gains)}
              className="h-7 px-3 rounded-lg text-xs font-medium cursor-pointer transition-colors"
              style={{
                background: skin.buttonBg,
                border: `1px solid ${skin.buttonBorder}`,
                color: skin.buttonText,
              }}
            >
              {p.label}
            </button>
          ))}
        </div>

        {/* 10 Vertical Faders */}
        <div
          className="rounded-xl p-4 grid grid-cols-5 sm:grid-cols-10 gap-2"
          style={{
            background: skin.recessBg,
            border: `1px solid ${skin.recessBorder}`,
          }}
        >
          {EQ_BANDS.map((freq, idx) => {
            const val = gains[idx] ?? 0;
            return (
              <div key={freq} className="flex flex-col items-center gap-2">
                <span
                  className="font-mono text-[10px] tabular-nums"
                  style={{ color: val !== 0 ? skin.deckA.accentText : skin.textMuted }}
                >
                  {val > 0 ? `+${val.toFixed(0)}` : val.toFixed(0)}dB
                </span>
                <div className="relative h-[132px] w-full flex items-center justify-center">
                  <input
                    type="range"
                    aria-label={`${formatBand(freq)} Hz`}
                    min={-12}
                    max={12}
                    step={0.5}
                    value={val}
                    onChange={(e) => onChangeBand(idx, parseFloat(e.target.value))}
                    onDoubleClick={() => onChangeBand(idx, 0)}
                    className="dj-fader dj-fader-horiz w-[118px] origin-center"
                    style={{ transform: 'rotate(-90deg)' }}
                  />
                </div>
                <span className="font-mono text-[10px]" style={{ color: skin.textSecondary }}>
                  {formatBand(freq)}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
