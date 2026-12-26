import { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../utils/usePWAInstall.js';

export function PWAInstallButton({ skin, compact = false }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`${
          compact ? 'h-7 px-2.5 text-[11px]' : 'h-8 px-3 text-xs'
        } rounded-lg font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors`}
        style={{
          background: skin.deckA.accentSoft,
          border: `1px solid ${skin.deckA.accent}`,
          color: skin.deckA.accentText,
        }}
        title="Install GlassKit Audio Player as an app"
      >
        <Download className="w-3.5 h-3.5" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`${
            compact ? 'h-7 px-2.5 text-[11px]' : 'h-8 px-3 text-xs'
          } rounded-lg font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors`}
          style={{
            background: skin.buttonBg,
            border: `1px solid ${skin.buttonBorder}`,
            color: skin.buttonText,
          }}
        >
          <Download className="w-3.5 h-3.5" />
          <span>Install</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Install GlassKit Audio Player on iOS"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl p-5 flex flex-col gap-3.5"
              style={{
                background: skin.panelBg,
                border: `1px solid ${skin.panelBorder}`,
                boxShadow: skin.panelShadow,
                color: skin.textPrimary,
              }}
            >
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-display text-base font-semibold">Install on iPhone / iPad</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close"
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
              <div
                className="text-xs leading-relaxed flex flex-col gap-2"
                style={{ color: skin.textSecondary }}
              >
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span>1. Tap the</span>
                  <Share className="w-3.5 h-3.5 inline shrink-0" style={{ color: skin.deckA.accent }} />
                  <strong style={{ color: skin.textPrimary }}>Share</strong>
                  <span>button in Safari.</span>
                </div>
                <div>
                  <span>2. Scroll down and tap </span>
                  <strong style={{ color: skin.textPrimary }}>Add to Home Screen</strong>.
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full h-9 rounded-lg text-xs font-semibold cursor-pointer"
                style={{
                  background: skin.buttonBg,
                  border: `1px solid ${skin.buttonBorder}`,
                  color: skin.buttonText,
                }}
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
