import { useEffect, useState } from 'react';
import SkinSwitcher from './components/SkinSwitcher.jsx';
import Deck from './components/Deck.jsx';
import Mixer from './components/Mixer.jsx';

export default function App() {
  const [skin, setSkin] = useState('diamond-liquid');
  const [volA, setVolA] = useState(0.8);
  const [volB, setVolB] = useState(0.8);
  const [xfader, setXfader] = useState(0.5);
  const [notice, setNotice] = useState('');

  // Apply skin attribute to <body> for full-viewport theme variables
  useEffect(() => {
    document.body.setAttribute('data-skin', skin);
  }, [skin]);

  // Auto-dismiss status notices
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 3000);
    return () => clearTimeout(timer);
  }, [notice]);

  const effectiveVolA = Math.max(0, Math.min(1, volA * (1 - xfader)));
  const effectiveVolB = Math.max(0, Math.min(1, volB * xfader));

  return (
    <div className="app-shell">
      {/* Liquid Refractive Background Orbs */}
      <div className="liquid-bg" aria-hidden="true">
        <div className="blob blob-1" />
        <div className="blob blob-2" />
      </div>

      {/* Skin Switcher Bar */}
      <SkinSwitcher activeSkin={skin} onSelectSkin={setSkin} />

      {/* Non-blocking Toast Notice */}
      {notice && (
        <div className="toast-notice" role="status">
          {notice}
        </div>
      )}

      {/* Dual CDJ Console */}
      <main className="cdj-console">
        <Deck
          deckId="A"
          volume={effectiveVolA}
          onNotify={setNotice}
        />

        <Mixer
          volA={volA}
          volB={volB}
          xfader={xfader}
          onVolAChange={setVolA}
          onVolBChange={setVolB}
          onXfaderChange={setXfader}
        />

        <Deck
          deckId="B"
          volume={effectiveVolB}
          onNotify={setNotice}
        />
      </main>
    </div>
  );
}