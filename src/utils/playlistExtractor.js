// Client-side + server-assisted URL / M3U / RSS / CSV audio track extractor.

function parseInlineM3u(text) {
  const lines = text.split(/\r?\n/);
  const items = [];
  let pending = null;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('#EXTINF:')) {
      const comma = line.indexOf(',');
      const label = comma >= 0 ? line.slice(comma + 1).trim() : '';
      const parts = label.split(' - ');
      pending = {
        artist: parts.length > 1 ? parts[0].trim() : 'M3U Stream',
        title: parts.length > 1 ? parts.slice(1).join(' - ').trim() : label || 'M3U Track',
      };
    } else if (!line.startsWith('#') && /^https?:\/\//i.test(line)) {
      items.push({
        title: pending?.title || decodeURIComponent(line.split('/').pop()?.split('?')[0] || 'M3U Track').replace(/\.[^/.]+$/, ''),
        artist: pending?.artist || 'M3U Playlist',
        genre: 'M3U',
        url: line,
      });
      pending = null;
    }
  }
  return items;
}

function parseInlineRss(xmlText) {
  const items = [];
  const regex = /<item\b[^>]*>([\s\S]*?)<\/item>/gi;
  let m;
  while ((m = regex.exec(xmlText)) !== null) {
    const block = m[1];
    const enc = block.match(/<enclosure\b[^>]*url=["']([^"']+)["'][^>]*>/i);
    if (!enc) continue;
    const title = block.match(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i);
    const author = block.match(/<(?:itunes:author|author)>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/(?:itunes:author|author)>/i);
    items.push({
      title: (title?.[1] || 'RSS Episode').replace(/<[^>]+>/g, '').trim(),
      artist: (author?.[1] || 'RSS Feed').replace(/<[^>]+>/g, '').trim(),
      genre: 'Podcast / RSS',
      url: enc[1].trim(),
    });
  }
  return items;
}

function parseInlineCsv(csvText) {
  const lines = csvText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const items = [];
  for (const line of lines) {
    const cols = line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
    const url = cols.find((c) => /^https?:\/\//i.test(c));
    if (!url) continue;
    const title = cols.find((c) => c !== url && c.length > 0) || 'CSV Track';
    items.push({
      title,
      artist: cols.length > 2 && cols[1] !== url ? cols[1] : 'CSV List',
      genre: 'CSV',
      url,
    });
  }
  return items;
}

export async function extractAudioSources(input) {
  const trimmed = (input || '').trim();
  if (!trimmed) {
    throw new Error('Paste a URL or M3U / RSS / CSV content.');
  }

  // Single direct URL or remote M3U/RSS/CSV URL -> delegate to Express SSRF-safe extractor
  if (/^https?:\/\/\S+$/i.test(trimmed)) {
    const res = await fetch('/api/extract', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: trimmed }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Could not extract audio from URL.');
    }
    return data.tracks || [];
  }

  // Multi-line pasted M3U, RSS, CSV, or raw URL list
  if (trimmed.includes('#EXTM3U') || trimmed.includes('#EXTINF:')) {
    return parseInlineM3u(trimmed);
  }
  if (trimmed.includes('<rss') || trimmed.includes('<enclosure')) {
    return parseInlineRss(trimmed);
  }
  if (trimmed.includes(',')) {
    const csv = parseInlineCsv(trimmed);
    if (csv.length > 0) return csv;
  }

  const urls = trimmed.match(/https?:\/\/[^\s"'<>]+/gi) || [];
  return urls.map((u) => ({
    title: decodeURIComponent(u.split('/').pop()?.split('?')[0] || 'Audio Stream').replace(/\.[^/.]+$/, ''),
    artist: 'Extracted URL',
    genre: 'Web URL',
    url: u,
  }));
}
