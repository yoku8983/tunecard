import { object, names, text, largest } from './metadata.ts';
import type { Kind, Info } from './metadata.ts';

export function parseEmbed(html: string, kind: Kind, id: string): Info | null {
  if (html.length > 524288) return null;
  const marker = /<script\b[^>]{0,512}\bid=["']__NEXT_DATA__["'][^>]{0,512}>/gi;
  const start = marker.exec(html);
  if (!start || marker.test(html)) return null;
  const offset = start.index + start[0].length;
  const end = html.indexOf('</script>', offset);
  if (end < 0) return null;
  try {
    const root = JSON.parse(html.slice(offset, end)) as {
      props?: { pageProps?: { state?: { data?: { entity?: unknown } } } };
    };
    const item = object(root?.props?.pageProps?.state?.data?.entity);
    if (
      (item.id == null && item.uri == null) ||
      (item.id != null && item.id !== id) ||
      (item.type != null && item.type !== kind) ||
      (item.uri != null && item.uri !== 'spotify:' + kind + ':' + id)
    )
      return null;
    const title = text(item.title) ?? text(item.name);
    const artist = names(item.artists) ?? text(item.subtitle) ?? names(item.authors);
    if (!title || !artist) return null;
    return {
      title,
      artist,
      thumbnailUrl: largest(object(item.visualIdentity).image, object(item.coverArt).sources),
    };
  } catch {
    return null;
  }
}
