import 'dotenv/config';
import express from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import dns from 'dns/promises';
import net from 'net';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = 3000;

interface ExtractedTrack {
  title: string;
  artist: string;
  genre: string;
  url: string;
}

function isPrivateIp(ip: string): boolean {
  if (!ip) return true;
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts[0] === 10) return true;
    if (parts[0] === 127) return true;
    if (parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] >= 224) return true;
    return false;
  }
  const normalized = ip.toLowerCase();
  if (
    normalized === '::1' ||
    normalized === '::' ||
    normalized.startsWith('fc') ||
    normalized.startsWith('fd') ||
    normalized.startsWith('fe80') ||
    normalized.startsWith('::ffff:127.') ||
    normalized.startsWith('::ffff:10.') ||
    normalized.startsWith('::ffff:192.168.') ||
    normalized.startsWith('::ffff:169.254.')
  ) {
    return true;
  }
  return false;
}

async function assertSafeExternalUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid URL format.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only HTTP and HTTPS URLs are supported.');
  }
  const host = parsed.hostname.toLowerCase();
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new Error('Local network hosts are not allowed.');
  }
  if (net.isIP(host)) {
    if (isPrivateIp(host)) throw new Error('Private IP addresses are not allowed.');
    return parsed;
  }
  const resolved = await dns.lookup(host, { all: true });
  if (!resolved.length || resolved.some((entry) => isPrivateIp(entry.address))) {
    throw new Error('Resolved address is restricted.');
  }
  return parsed;
}

function parseM3uEntries(text: string, baseUrl: string): ExtractedTrack[] {
  const lines = text.split(/\r?\n/);
  const items: ExtractedTrack[] = [];
  let pendingMeta: { artist: string; title: string } | null = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith('#EXTINF:')) {
      const commaIdx = line.indexOf(',');
      const label = commaIdx >= 0 ? line.slice(commaIdx + 1).trim() : '';
      const parts = label.split(' - ');
      pendingMeta = {
        artist: parts.length > 1 ? parts[0].trim() : 'M3U Stream',
        title: parts.length > 1 ? parts.slice(1).join(' - ').trim() : label || 'Audio Track',
      };
    } else if (!line.startsWith('#')) {
      let resolvedUrl = line;
      try {
        resolvedUrl = new URL(line, baseUrl).toString();
      } catch {
        // Keep raw if malformed
      }
      const fallbackName = decodeURIComponent(
        resolvedUrl.split('/').pop()?.split('?')[0] || 'Audio Track'
      ).replace(/\.[^/.]+$/, '');
      items.push({
        title: pendingMeta?.title || fallbackName || 'Audio Track',
        artist: pendingMeta?.artist || 'M3U Playlist',
        genre: 'M3U',
        url: resolvedUrl,
      });
      pendingMeta = null;
    }
  }
  return items;
}

function parseRssEntries(xmlText: string, baseUrl: string): ExtractedTrack[] {
  const items: ExtractedTrack[] = [];
  const itemRegex = /<item\b[^>]*>([\s\S]*?)<\/item>/gi;
  let match: RegExpExecArray | null;
  while ((match = itemRegex.exec(xmlText)) !== null) {
    const block = match[1];
    const encMatch = block.match(/<enclosure\b[^>]*url=["']([^"']+)["'][^>]*>/i);
    if (!encMatch) continue;
    let resolvedUrl = encMatch[1].trim();
    try {
      resolvedUrl = new URL(resolvedUrl, baseUrl).toString();
    } catch {
      // Keep raw
    }
    const titleMatch = block.match(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i);
    const authorMatch = block.match(/<(?:itunes:author|author)>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/(?:itunes:author|author)>/i);
    items.push({
      title: (titleMatch?.[1] || 'RSS Audio Episode').replace(/<[^>]+>/g, '').trim(),
      artist: (authorMatch?.[1] || 'RSS Feed').replace(/<[^>]+>/g, '').trim(),
      genre: 'Podcast / RSS',
      url: resolvedUrl,
    });
  }
  return items;
}

function parseCsvEntries(csvText: string, baseUrl: string): ExtractedTrack[] {
  const lines = csvText.split(/\r?\n/).filter((l: string) => l.trim().length > 0);
  if (lines.length === 0) return [];
  const items: ExtractedTrack[] = [];

  const splitCsvRow = (row: string): string[] => {
    const cols = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < row.length; i++) {
      const ch = row[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        cols.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    cols.push(cur.trim());
    return cols;
  };

  const firstCols = splitCsvRow(lines[0]).map((c) => c.toLowerCase());
  const urlCol = firstCols.findIndex((c) => c === 'url' || c === 'src' || c === 'audio' || c === 'stream');
  const titleCol = firstCols.findIndex((c) => c === 'title' || c === 'name' || c === 'track');
  const artistCol = firstCols.findIndex((c) => c === 'artist' || c === 'author');
  const hasHeader = urlCol >= 0 || titleCol >= 0;

  for (let i = hasHeader ? 1 : 0; i < lines.length; i++) {
    const cols = splitCsvRow(lines[i]);
    let candidateUrl = urlCol >= 0 ? cols[urlCol] : cols.find((c) => /^https?:\/\//i.test(c));
    if (!candidateUrl) continue;
    try {
      candidateUrl = new URL(candidateUrl, baseUrl).toString();
    } catch {
      continue;
    }
    const title =
      (titleCol >= 0 && cols[titleCol]) ||
      decodeURIComponent(candidateUrl.split('/').pop()?.split('?')[0] || 'CSV Audio').replace(/\.[^/.]+$/, '');
    const artist = (artistCol >= 0 && cols[artistCol]) || 'CSV List';
    items.push({
      title,
      artist,
      genre: 'CSV',
      url: candidateUrl,
    });
  }
  return items;
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Extract playable audio links from a direct URL, M3U playlist, RSS feed, or CSV sheet
  app.post('/api/extract', async (req, res) => {
    const { url } = req.body || {};
    if (!url || typeof url !== 'string') {
      return res.status(400).json({ error: 'Provide a valid HTTP/HTTPS URL.' });
    }

    try {
      const safeUrl = await assertSafeExternalUrl(url.trim());
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);

      const headOrGet = await fetch(safeUrl.toString(), {
        method: 'GET',
        signal: controller.signal,
        headers: { 'User-Agent': 'GlassKitAudioPlayer/1.0' },
      });
      clearTimeout(timeout);

      if (!headOrGet.ok) {
        return res.status(400).json({ error: `Remote server returned ${headOrGet.status}.` });
      }

      const contentType = (headOrGet.headers.get('content-type') || '').toLowerCase();
      const pathname = safeUrl.pathname.toLowerCase();

      // Direct audio file / stream
      if (
        contentType.startsWith('audio/') ||
        /\.(mp3|wav|ogg|m4a|flac|aac|webm)$/i.test(pathname)
      ) {
        if (headOrGet.body) {
          headOrGet.body.cancel().catch(() => {});
        }
        const rawName = decodeURIComponent(safeUrl.pathname.split('/').pop() || 'Remote Track');
        const title = rawName.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ') || 'Remote Audio';
        return res.json({
          tracks: [
            {
              title,
              artist: safeUrl.hostname,
              genre: 'Web URL',
              url: safeUrl.toString(),
            },
          ],
        });
      }

      // Text-based playlist / feed / CSV (cap at 2MB)
      const text = (await headOrGet.text()).slice(0, 2 * 1024 * 1024);
      let tracks: ExtractedTrack[] = [];

      if (pathname.endsWith('.m3u') || pathname.endsWith('.m3u8') || text.includes('#EXTM3U') || text.includes('#EXTINF:')) {
        tracks = parseM3uEntries(text, safeUrl.toString());
      } else if (pathname.endsWith('.rss') || pathname.endsWith('.xml') || text.includes('<rss') || text.includes('<enclosure')) {
        tracks = parseRssEntries(text, safeUrl.toString());
      } else if (pathname.endsWith('.csv') || contentType.includes('text/csv')) {
        tracks = parseCsvEntries(text, safeUrl.toString());
      } else {
        // Fallback: scan HTML or text for direct audio URLs
        const urlMatches = text.match(/https?:\/\/[^\s"'<>]+\.(?:mp3|wav|ogg|m4a|flac|aac)/gi) || [];
        const unique = Array.from(new Set(urlMatches)).slice(0, 40);
        tracks = unique.map((u) => ({
          title: decodeURIComponent(u.split('/').pop()?.split('?')[0] || 'Extracted Audio').replace(/\.[^/.]+$/, ''),
          artist: safeUrl.hostname,
          genre: 'Web Extract',
          url: u,
        }));
      }

      return res.json({ tracks: tracks.slice(0, 60) });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not extract audio from URL.';
      return res.status(400).json({ error: message });
    }
  });

  // Stream/proxy external audio for Web Audio decodeAudioData without CORS blocks
  app.get('/api/audio-proxy', async (req, res) => {
    const rawUrl = req.query.url;
    if (!rawUrl || typeof rawUrl !== 'string') {
      return res.status(400).json({ error: 'Missing url parameter.' });
    }

    try {
      const safeUrl = await assertSafeExternalUrl(rawUrl);
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);

      const upstream = await fetch(safeUrl.toString(), {
        signal: controller.signal,
        headers: { 'User-Agent': 'GlassKitAudioPlayer/1.0' },
      });
      clearTimeout(timeout);

      if (!upstream.ok) {
        return res.status(upstream.status).json({ error: `Upstream returned ${upstream.status}` });
      }

      const contentLength = Number(upstream.headers.get('content-length') || 0);
      if (contentLength > 35 * 1024 * 1024) {
        return res.status(413).json({ error: 'Audio file exceeds 35MB proxy limit.' });
      }

      const ct = upstream.headers.get('content-type') || 'audio/mpeg';
      res.setHeader('Content-Type', ct);
      const arrayBuffer = await upstream.arrayBuffer();
      if (arrayBuffer.byteLength > 35 * 1024 * 1024) {
        return res.status(413).json({ error: 'Audio file exceeds 35MB proxy limit.' });
      }
      return res.send(Buffer.from(arrayBuffer));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to fetch remote audio.';
      return res.status(400).json({ error: message });
    }
  });

  const setPwaHeaders = (res: express.Response, filePath: string) => {
    if (filePath.endsWith('.webmanifest')) {
      res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    } else if (path.basename(filePath) === 'sw.js') {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
    }
  };

  const httpServer = http.createServer(app);
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const publicDir = path.resolve(__dirname, 'public');
    if (fs.existsSync(publicDir)) {
      app.use(express.static(publicDir, { setHeaders: setPwaHeaders }));
    }
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { setHeaders: setPwaHeaders }));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`GlassKit Audio Player listening on http://0.0.0.0:${PORT}`);
  });
}

createServer();
