import { SKIN_LIST } from '../skins.js';

export function SkinSwitcher({ skinId, skin, compact = false, onSkinChange }) {
  const coreSkins = SKIN_LIST.slice(0, 3);

  return (
    <div className="flex items-center gap-1.5 min-w-0 overflow-x-auto">
      <div
        role="group"
        aria-label="Core skins"
        className="hidden sm:flex items-center gap-1 p-0.5 rounded-lg"
        style={{ background: skin.segmentedBg }}
      >
        {coreSkins.map((item) => {
          const active = skinId === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSkinChange(item.id)}
              className={`${
                compact ? 'h-7 px-2 text-[11px]' : 'h-8 px-2.5 text-xs'
              } rounded-md font-medium cursor-pointer transition-all whitespace-nowrap shrink-0`}
              style={{
                background: active ? skin.segmentedActiveBg : 'transparent',
                color: active ? skin.segmentedActiveText : skin.textSecondary,
              }}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      <select
        aria-label="Select theme"
        value={skinId}
        onChange={(e) => onSkinChange(e.target.value)}
        className={`${
          compact ? 'h-7 text-[11px]' : 'h-8 text-xs'
        } px-2 rounded-lg font-medium cursor-pointer outline-none shrink-0`}
        style={{
          background: skin.buttonBg,
          border: `1px solid ${skin.buttonBorder}`,
          color: skin.buttonText,
        }}
      >
        {SKIN_LIST.map((theme) => (
          <option
            key={theme.id}
            value={theme.id}
            style={{
              background: skin.isDark ? '#0f172a' : '#ffffff',
              color: skin.isDark ? '#f8fafc' : '#0f172a',
            }}
          >
            {theme.label}
          </option>
        ))}
      </select>
    </div>
  );
}
