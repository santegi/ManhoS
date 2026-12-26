import { useMemo, useState } from 'react';
import { Search, Music, Upload, Link, Trash2, X } from 'lucide-react';

export function TrackCrate({
  tracks,
  loadedTrackIds,
  skin,
  onLoadToDeck,
  onUploadFiles,
  onExtractSource,
  onDeleteTrack,
  onClose,
}) {
  const [query, setQuery] = useState('');
  const [genreFilter, setGenreFilter] = useState('All');
  const [sourceInput, setSourceInput] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const genres = useMemo(() => {
    const set = new Set(['All']);
    tracks.forEach((t) => {
      if (t.genre) set.add(t.genre);
    });
    return Array.from(set);
  }, [tracks]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tracks.filter((t) => {
      if (genreFilter !== 'All' && t.genre !== genreFilter) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        (t.genre && t.genre.toLowerCase().includes(q))
      );
    });
  }, [tracks, query, genreFilter]);

  const handleExtractSubmit = async (e) => {
    e.preventDefault();
    if (!sourceInput.trim() || extracting) return;
    setExtracting(true);
    try {
      const ok = await onExtractSource(sourceInput);
      if (ok) setSourceInput('');
    } finally {
      setExtracting(false);
    }
  };

  return (
    <section
      aria-label="Track Crate & Library"
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        const files = Array.from(e.dataTransfer.files || []);
        if (files.length) onUploadFiles(files);
      }}
      className="rounded-2xl p-4 flex flex-col gap-3 transition-colors"
      style={{
        background: skin.panelBg,
        border: `1px solid ${dragOver ? skin.deckA.accent : skin.panelBorder}`,
        boxShadow: skin.panelShadow,
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h2 className="font-display text-base font-semibold" style={{ color: skin.textPrimary }}>
            Library & Track Crate
          </h2>
          <span className="text-xs tabular-nums" style={{ color: skin.textMuted }}>
            {filtered.length} track{filtered.length === 1 ? '' : 's'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search
              className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: skin.textMuted }}
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search title, artist, genre…"
              aria-label="Search tracks"
              className="h-9 pl-8 pr-3 rounded-lg text-xs outline-none w-[190px]"
              style={{
                background: skin.recessBg,
                border: `1px solid ${skin.recessBorder}`,
                color: skin.textPrimary,
              }}
            />
          </div>

          <div
            className="flex items-center gap-0.5 p-0.5 rounded-lg overflow-x-auto max-w-full"
            style={{ background: skin.segmentedBg }}
          >
            {genres.slice(0, 6).map((g) => {
              const active = genreFilter === g;
              return (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGenreFilter(g)}
                  className="h-8 px-2.5 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                  style={{
                    background: active ? skin.segmentedActiveBg : 'transparent',
                    color: active ? skin.segmentedActiveText : skin.textMuted,
                  }}
                >
                  {g}
                </button>
              );
            })}
          </div>

          <label
            className="h-9 px-3 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            style={{
              background: skin.buttonBg,
              border: `1px solid ${skin.buttonBorder}`,
              color: skin.buttonText,
            }}
          >
            <Upload className="w-3.5 h-3.5" />
            Import MP3
            <input
              type="file"
              accept=".mp3,audio/mpeg,audio/mp3,audio/*,.wav,.ogg,.m4a,.flac,.aac,.webm"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) onUploadFiles(Array.from(e.target.files));
                e.target.value = '';
              }}
            />
          </label>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close library"
              className="w-9 h-9 rounded-lg flex items-center justify-center cursor-pointer shrink-0"
              style={{
                background: skin.buttonBg,
                border: `1px solid ${skin.buttonBorder}`,
                color: skin.textSecondary,
              }}
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* URL / M3U / RSS / CSV Audio Extractor */}
      <form onSubmit={handleExtractSubmit} className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Link
            className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            style={{ color: skin.textMuted }}
          />
          <input
            type="text"
            value={sourceInput}
            onChange={(e) => setSourceInput(e.target.value)}
            placeholder="Paste audio URL, M3U, RSS feed, or CSV playlist…"
            aria-label="URL, M3U, RSS, or CSV source"
            className="w-full h-9 pl-8 pr-3 rounded-lg text-xs outline-none"
            style={{
              background: skin.recessBg,
              border: `1px solid ${skin.recessBorder}`,
              color: skin.textPrimary,
            }}
          />
        </div>
        <button
          type="submit"
          disabled={extracting || !sourceInput.trim()}
          className="h-9 px-3.5 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-45 whitespace-nowrap shrink-0"
          style={{
            background: skin.deckA.accent,
            color: '#0b0f16',
          }}
        >
          {extracting ? 'Extracting…' : 'Extract Audio'}
        </button>
      </form>

      {/* Track Table */}
      <div className="overflow-x-auto dj-scroll max-h-[42dvh]">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr
              className="text-[11px] font-medium"
              style={{ color: skin.textMuted, borderBottom: `1px solid ${skin.divider}` }}
            >
              <th className="py-2 pr-3 font-medium">Title</th>
              <th className="py-2 px-3 font-medium">Artist</th>
              <th className="py-2 px-3 font-medium hidden sm:table-cell">Source</th>
              <th className="py-2 px-3 font-medium hidden md:table-cell">Key</th>
              <th className="py-2 px-3 font-medium text-right">BPM</th>
              <th className="py-2 pl-3 font-medium text-right w-[190px]">Load</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((track) => {
              const onA = loadedTrackIds.A === track.id;
              const onB = loadedTrackIds.B === track.id;
              const removable = track.isLocal || track.isRemote;
              return (
                <tr
                  key={track.id}
                  className="text-xs transition-colors"
                  style={{ borderBottom: `1px solid ${skin.divider}` }}
                >
                  <td className="py-2.5 pr-3">
                    <div className="flex items-center gap-2">
                      <Music className="w-3.5 h-3.5 shrink-0" style={{ color: skin.textMuted }} />
                      <span className="font-medium truncate max-w-[210px]" style={{ color: skin.textPrimary }}>
                        {track.title}
                      </span>
                    </div>
                  </td>
                  <td className="py-2.5 px-3 truncate max-w-[140px]" style={{ color: skin.textSecondary }}>
                    {track.artist}
                  </td>
                  <td className="py-2.5 px-3 hidden sm:table-cell" style={{ color: skin.textMuted }}>
                    {track.genre}
                    {removable ? ' · Saved' : ''}
                  </td>
                  <td className="py-2.5 px-3 font-mono tabular-nums hidden md:table-cell" style={{ color: skin.textMuted }}>
                    {track.key || '—'}
                  </td>
                  <td className="py-2.5 px-3 font-mono tabular-nums text-right" style={{ color: skin.textPrimary }}>
                    {track.bpm ? track.bpm.toFixed(1) : 'Auto'}
                  </td>
                  <td className="py-2.5 pl-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onLoadToDeck(track, 'A')}
                        className="h-7 px-2.5 rounded-md text-[11px] font-semibold cursor-pointer whitespace-nowrap transition-colors"
                        style={{
                          background: onA ? skin.deckA.accent : skin.buttonBg,
                          color: onA ? '#0b0f16' : skin.deckA.accentText,
                          border: `1px solid ${onA ? skin.deckA.accent : skin.buttonBorder}`,
                        }}
                      >
                        {onA ? 'On A' : 'Deck A'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onLoadToDeck(track, 'B')}
                        className="h-7 px-2.5 rounded-md text-[11px] font-semibold cursor-pointer whitespace-nowrap transition-colors"
                        style={{
                          background: onB ? skin.deckB.accent : skin.buttonBg,
                          color: onB ? '#0b0f16' : skin.deckB.accentText,
                          border: `1px solid ${onB ? skin.deckB.accent : skin.buttonBorder}`,
                        }}
                      >
                        {onB ? 'On B' : 'Deck B'}
                      </button>
                      {removable && onDeleteTrack && (
                        <button
                          type="button"
                          onClick={() => onDeleteTrack(track.id)}
                          aria-label={`Remove ${track.title}`}
                          className="w-7 h-7 rounded-md flex items-center justify-center cursor-pointer"
                          style={{
                            background: skin.buttonBg,
                            border: `1px solid ${skin.buttonBorder}`,
                            color: skin.textMuted,
                          }}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={6} className="py-6 text-center text-xs" style={{ color: skin.textMuted }}>
                  No matching tracks. Upload local audio or paste a URL / M3U / RSS / CSV source above.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
