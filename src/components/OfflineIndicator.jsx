import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../utils/usePWAInstall.js';

export function OfflineIndicator({ skin }) {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-12 left-4 z-50 flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-medium shadow-lg backdrop-blur-md"
      style={{
        background: skin.headerBg,
        border: `1px solid ${skin.deckB.accent}`,
        color: skin.textPrimary,
      }}
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" style={{ color: skin.deckB.accent }} />
      <span>Offline Mode — Local &amp; cached audio active</span>
    </div>
  );
}
