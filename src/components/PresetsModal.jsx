import { useState } from 'react';
import { BookmarkPlus, Check, Download, RefreshCw, Trash2, Upload, X } from 'lucide-react';
import { SKINS } from '../skins.js';

function formatSavedTime(ts) {
  if (!ts) return '';
  try {
    return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export function PresetsModal({
  presets,
  skin,
  onSavePreset,
  onApplyPreset,
  onDeletePreset,
  onImportPresets,
  onClose,
}) {
  const [presetName, setPresetName] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    const label = presetName.trim() || `Session ${presets.length + 1}`;
    onSavePreset(label, null);
    setPresetName('');
  };

  const handleExport = () => {
    if (!presets.length) return;
    const blob = new Blob([JSON.stringify(presets, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'glasskit-presets.json';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Session Presets"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl rounded-2xl p-5 flex flex-col gap-4 max-h-[84dvh]"
        style={{
          background: skin.panelBg,
          border: `1px solid ${skin.panelBorder}`,
          boxShadow: skin.panelShadow,
          color: skin.textPrimary,
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-semibold">Saved DJ Presets</h3>
            <p className="text-xs mt-0.5" style={{ color: skin.textMuted }}>
              Saves theme, weather, 10-band EQ, mixer channels, and deck cue/pitch settings.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Presets"
            className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer shrink-0"
            style={{
              background: skin.buttonBg,
              border: `1px solid ${skin.buttonBorder}`,
              color: skin.textSecondary,
            }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Save current setup form */}
        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <input
            type="text"
            value={presetName}
            onChange={(e) => setPresetName(e.target.value)}
            placeholder="Preset name (e.g. Club Bass + Diamond)"
            aria-label="Preset name"
            className="flex-1 h-9 px-3 rounded-lg text-xs outline-none"
            style={{
              background: skin.recessBg,
              border: `1px solid ${skin.recessBorder}`,
              color: skin.textPrimary,
            }}
          />
          <button
            type="submit"
            className="h-9 px-3.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            style={{
              background: skin.deckA.accentSoft,
              border: `1px solid ${skin.deckA.accent}`,
              color: skin.deckA.accentText,
            }}
          >
            <BookmarkPlus className="w-3.5 h-3.5" />
            <span>Save Current</span>
          </button>
        </form>

        {/* Saved preset list */}
        <div
          className="flex-1 min-h-0 overflow-y-auto dj-scroll rounded-xl p-2 flex flex-col gap-2"
          style={{
            background: skin.recessBg,
            border: `1px solid ${skin.recessBorder}`,
          }}
        >
          {presets.length === 0 ? (
            <div className="py-8 text-center text-xs" style={{ color: skin.textMuted }}>
              No presets saved yet. Name your current deck &amp; mixer setup above to save it.
            </div>
          ) : (
            presets.map((preset) => {
              const skinMeta = SKINS[preset.skinId];
              const eqEdited = Array.isArray(preset.masterEq) && preset.masterEq.some((g) => g !== 0);
              return (
                <div
                  key={preset.id}
                  className="rounded-xl p-3 flex flex-wrap items-center justify-between gap-2.5"
                  style={{
                    background: skin.panelBg,
                    border: `1px solid ${skin.panelBorder}`,
                  }}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold truncate">{preset.name}</span>
                      <span
                        className="font-mono text-[10px] tabular-nums"
                        style={{ color: skin.textMuted }}
                      >
                        {formatSavedTime(preset.updatedAt)}
                      </span>
                    </div>
                    <div
                      className="text-[11px] mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5"
                      style={{ color: skin.textSecondary }}
                    >
                      <span>{skinMeta?.name || preset.skinId}</span>
                      <span>·</span>
                      <span className="capitalize">{preset.weather || 'clear'}</span>
                      {eqEdited && (
                        <>
                          <span>·</span>
                          <span>Custom EQ</span>
                        </>
                      )}
                      {preset.showDancers && (
                        <>
                          <span>·</span>
                          <span>Dancers</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onApplyPreset(preset)}
                      className="h-7 px-2.5 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                      style={{
                        background: skin.deckA.accentSoft,
                        border: `1px solid ${skin.deckA.accent}`,
                        color: skin.deckA.accentText,
                      }}
                    >
                      <Check className="w-3 h-3" />
                      <span>Load</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onSavePreset(preset.name, preset.id)}
                      title="Overwrite with current setup"
                      aria-label={`Update ${preset.name}`}
                      className="h-7 w-7 rounded-lg flex items-center justify-center cursor-pointer"
                      style={{
                        background: skin.buttonBg,
                        border: `1px solid ${skin.buttonBorder}`,
                        color: skin.buttonText,
                      }}
                    >
                      <RefreshCw className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeletePreset(preset.id)}
                      title="Delete preset"
                      aria-label={`Delete ${preset.name}`}
                      className="h-7 w-7 rounded-lg flex items-center justify-center cursor-pointer"
                      style={{
                        background: skin.buttonBg,
                        border: `1px solid ${skin.buttonBorder}`,
                        color: skin.textMuted,
                      }}
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer: Export / Import / Cross-tab Sync info */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <span className="text-[11px]" style={{ color: skin.textMuted }}>
            Auto-synced across tabs &amp; saved locally
          </span>
          <div className="flex items-center gap-2">
            <label
              className="h-7 px-2.5 rounded-lg text-[11px] font-medium flex items-center gap-1 cursor-pointer"
              style={{
                background: skin.buttonBg,
                border: `1px solid ${skin.buttonBorder}`,
                color: skin.buttonText,
              }}
            >
              <Upload className="w-3 h-3" />
              <span>Import</span>
              <input
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    const text = await file.text();
                    onImportPresets(text);
                  }
                  e.target.value = '';
                }}
              />
            </label>
            <button
              type="button"
              onClick={handleExport}
              disabled={!presets.length}
              className="h-7 px-2.5 rounded-lg text-[11px] font-medium flex items-center gap-1 cursor-pointer disabled:opacity-40"
              style={{
                background: skin.buttonBg,
                border: `1px solid ${skin.buttonBorder}`,
                color: skin.buttonText,
              }}
            >
              <Download className="w-3 h-3" />
              <span>Export</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
