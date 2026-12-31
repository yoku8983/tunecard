import { parseSpotifyTitle } from '../../src/core/oembed-title-parser.ts';
import { isAllowedImageUrl } from './validation.ts';
import type { Kind, Info } from './metadata.ts';
const entities: Record<string, string> = {
  amp: '&',
  quot: '"',
  apos: "'",
  gt: '>',
  lt: '<',
  nbsp: ' ',
};
function decode(value = '') {
  return value
    .replace(/&(amp|quot|apos|gt|lt|nbsp|#x[\da-f]{1,6}|#\d{1,7});/gi, (raw, key: string) => {
      if (!key.startsWith('#')) return entities[key] ?? raw;
      const n = Number(key.slice(1).replace(/^x/i, '0x'));
      return n <= 0x10ffff ? String.fromCodePoint(n) : raw;
    })
    .trim();
}
export function parseOgp(html: string, kind: Kind, id: string): Info | null {
  if (html.length > 131072) return null;
  const meta = new Map<string, string>();
  for (const [tag] of html.matchAll(/<meta\b[^>]{1,4096}>/gi)) {
    const key = tag.match(/\s(?:property|name)\s*=\s*["']([^"']+)["']/i)?.[1];
    const value = tag.match(/\scontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    if (key && value && !meta.has(key)) meta.set(key, decode(value[1] ?? value[2]));
  }
  const canonical = meta.get('og:url');
  if (canonical) {
    try {
      const url = new URL(canonical);
      if (
        url.origin !== 'https://open.spotify.com' ||
        url.pathname.replace(/^\/intl-[a-z]{2}\//, '/') !== '/' + kind + '/' + id
      )
        return null;
    } catch {
      return null;
    }
  }
  const raw = meta.get('og:title') || '';
  const page = parseSpotifyTitle(decode(html.match(/<title>([^<]{1,2048})<\/title>/i)?.[1]));
  const parsed = parseSpotifyTitle(kind === 'album' ? raw.replace(/^Listen to /, '') : raw);
  const title = parsed.title || page.title;
  const artist =
    meta.get('music:musician_description') ||
    parsed.artist ||
    page.artist ||
    (kind === 'album'
      ? meta
          .get('og:description')
          ?.match(/^(.{1,512}) · Album · /)?.[1]
          ?.trim()
      : null);
  if (!title.trim() || !artist?.trim() || title.length > 1024 || artist.length > 1024) return null;
  const image = meta.get('og:image');
  return {
    cacheable: Boolean(canonical),
    title,
    artist,
    thumbnailUrl: image && isAllowedImageUrl(image) ? image : null,
  };
}
