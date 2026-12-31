import { isPaused } from './spotify-api.ts';
import { getJson, receive, UpstreamError } from './http.ts';
import { parseEmbed } from './embed-parser.ts';
import { parseOgp } from './ogp-parser.ts';
import { text } from './metadata.ts';
import type { Kind, Result } from './metadata.ts';
import { isAllowedImageUrl } from './validation.ts';

export async function fallback(
  kind: Kind,
  id: string,
  deadline: number,
  allowHtml: boolean,
): Promise<Result> {
  const base = 'https://open.spotify.com/';
  const path = kind + '/' + id;
  if (allowHtml) {
    for (const source of ['embed', 'html'] as const) {
      try {
        const embed = source === 'embed';
        if (isPaused()) break;
        const { bytes } = await receive(
          base + (embed ? 'embed/' : '') + path,
          deadline,
          1100,
          embed ? 524288 : 131072,
          {},
          true,
        );
        const info = (embed ? parseEmbed : parseOgp)(new TextDecoder().decode(bytes), kind, id);
        if (info) return { ...info, source };
      } catch (error) {
        if (error instanceof UpstreamError && (error.status === 403 || error.status === 429)) break;
      }
    }
  }
  const data = await getJson(
    base + 'oembed?url=' + encodeURIComponent(base + path),
    deadline,
    1300,
    65536,
  );
  const title = text(data.title);
  if (!title) throw Error('Missing title');
  const image = data.thumbnail_url;
  return {
    title,
    artist: null,
    thumbnailUrl: typeof image === 'string' && isAllowedImageUrl(image) ? image : null,
    source: 'oembed',
  };
}
