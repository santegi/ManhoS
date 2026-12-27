const SKINS = [
  { id: 'diamond-liquid', label: '💎 Diamond Liquid' },
  { id: 'club-dark', label: '🎧 Classic Club' },
  { id: 'cyber-gold', label: '⚡ Liquid Gold' },
];

export default function SkinSwitcher({ activeSkin, onSelectSkin }) {
  return (
    <nav className="top-bar" aria-label="Console Skins">
      {SKINS.map((skin) => (
        <button
          key={skin.id}
          type="button"
          className={`skin-btn ${activeSkin === skin.id ? 'active' : ''}`}
          onClick={() => onSelectSkin(skin.id)}
        >
          {skin.label}
        </button>
      ))}
    </nav>
  );
}