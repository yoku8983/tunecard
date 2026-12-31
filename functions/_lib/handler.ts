import { isValidSpotifyId, isAllowedImageUrl, forbidden } from './validation.ts';
import { createLimiter } from './rate-limit.ts';
import { webApi } from './spotify-api.ts';
import type { Env } from './spotify-api.ts';
import type { Kind } from './metadata.ts';
import { lookup, respond } from './cache.ts';
import { fallback } from './oembed.ts';
import { receive } from './http.ts';
import { imageExtension, IMAGE_LIMIT } from '../../src/core/image-format.ts';

const limit = createLimiter();
export function failure(status: number, headers: Record<string, string> = {}) {
  return Response.json(
    { error: 'Request failed' },
    { status, headers: { ...headers, 'Cache-Control': 'no-store' } },
  );
}
async function image(url: string, deadline: number) {
  if (!isAllowedImageUrl(url)) return failure(400);
  const { bytes, type } = await receive(url, deadline, 5500, IMAGE_LIMIT);
  if (!imageExtension(type, bytes)) return failure(502);
  return new Response(bytes, {
    headers: {
      'Content-Type': type,
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Cross-Origin-Resource-Policy': 'same-origin',
      'Cache-Control': 'public, max-age=86400',
    },
  });
}
export function handler(kind: Kind | 'image'): PagesFunction<Env> {
  return async (context) => {
    try {
      // フロントの8秒以内に応答できるよう、再試行にも同じ期限を適用する。
      const deadline = Date.now() + 7200;
      const { request, env } = context;
      const url = new URL(request.url);
      if (url.pathname !== '/api/' + kind) return failure(404);
      if (request.method !== 'GET') return failure(405, { Allow: 'GET' });
      if (forbidden(request.headers, url.origin)) return failure(403);
      const retry = limit(request.headers);
      if (retry) return failure(429, { 'Retry-After': String(retry) });
      const params = url.searchParams.getAll(kind === 'image' ? 'url' : 'id');
      if (params.length !== 1) return failure(400);
      const [id] = params;
      if (kind === 'image') return await image(id, deadline);
      if (!isValidSpotifyId(id)) return failure(400);
      const enabled = env.ENABLE_EMBED_FALLBACK === 'true';
      const key = url.origin + '/api/cache/' + (enabled ? 'v1-html' : 'v1') + '/' + kind + '/' + id;
      const hit = await lookup(key);
      if (hit) return hit;
      const primary = await webApi(env, kind, id, Math.min(deadline - 1400, Date.now() + 4000));
      if (primary === 'missing') return failure(404);
      const result =
        typeof primary === 'string'
          ? await fallback(kind, id, deadline, enabled && primary === 'fallback')
          : primary;
      return respond(result, key, context);
    } catch {
      return failure(502);
    }
  };
}
