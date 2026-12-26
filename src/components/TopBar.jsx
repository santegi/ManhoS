import { SkinSwitcher } from './SkinSwitcher.jsx';
import { PWAInstallButton } from './PWAInstallButton.jsx';

export function TopBar({ skinId, skin, compact = false, onSkinChange, onShowShortcuts }) {
  return (
    <header
      className={`sticky top-0 z-30 backdrop-blur-md px-4 flex items-center justify-between gap-3 shrink-0 ${
        compact ? 'py-1.5' : 'py-2.5'
      }`}
      style={{
        background: skin.headerBg,
        borderBottom: `1px solid ${skin.headerBorder}`,
      }}
    >
      {/* Zone 1: Brand wordmark */}
      <span
        className={`font-display font-bold tracking-tight whitespace-nowrap shrink-0 ${
          compact ? 'text-sm' : 'text-lg'
        }`}
        style={{ color: skin.textPrimary }}
      >
        GlassKit Audio Player
      </span>

      {/* Zone 2: 3 core skins + full 10-theme selector */}
      <SkinSwitcher
        skinId={skinId}
        skin={skin}
        compact={compact}
        onSkinChange={onSkinChange}
      />

      {/* Zone 3: Primary utility actions */}
      <div className="flex items-center gap-2 shrink-0">
        <PWAInstallButton skin={skin} compact={compact} />
        <button
          type="button"
          onClick={onShowShortcuts}
          className={`${
            compact ? 'h-7 px-2.5 text-[11px]' : 'h-8 px-3 text-xs'
          } rounded-lg font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors`}
          style={{
            background: skin.buttonBg,
            border: `1px solid ${skin.buttonBorder}`,
            color: skin.buttonText,
          }}
        >
          Shortcuts
        </button>
      </div>
    </header>
  );
}
