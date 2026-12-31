import { getJson, UpstreamError } from './http.ts';
import { text, names, object, largest } from './metadata.ts';
import type { Kind, Result } from './metadata.ts';

export interface Env {
  SPOTIFY_CLIENT_ID?: string;
  SPOTIFY_CLIENT_SECRET?: string;
  ENABLE_EMBED_FALLBACK?: string;
}
interface Token {
  value: string;
  expires: number;
}
let current: Token | undefined;
let pending: Promise<Token> | undefined;
let pausedUntil = 0;

export function isPaused() {
  return Date.now() < pausedUntil;
}

async function authenticate(credentials: string, deadline: number) {
  const data = await getJson('https://accounts.spotify.com/api/token', deadline, 1200, 16384, {
    method: 'POST',
    headers: {
      Authorization: 'Basic ' + btoa(credentials),
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  });
  const ttl = data.expires_in;
  if (
    typeof data.access_token !== 'string' ||
    !data.access_token.trim() ||
    typeof ttl !== 'number' ||
    !Number.isSafeInteger(ttl) ||
    ttl <= 0
  )
    throw Error('Token');
  current = { value: data.access_token, expires: Date.now() + (ttl - 60) * 1000 };
  return current;
}
function token(credentials: string, deadline: number) {
  if (current && current.expires > Date.now()) return current;
  pending ??= authenticate(credentials, deadline).finally(() => {
    pending = undefined;
  });
  return pending;
}
function pause(raw: string | null) {
  const now = Date.now();
  const until = raw && /^\d+$/.test(raw) ? now + Number(raw) * 1000 : Date.parse(raw ?? '');
  pausedUntil = Math.max(pausedUntil, Number.isFinite(until) && until > now ? until : now + 60000);
}

export async function webApi(
  env: Env,
  kind: Kind,
  id: string,
  deadline: number,
): Promise<Result | 'restricted' | 'fallback' | 'missing'> {
  if (isPaused()) return 'restricted';
  if (!env.SPOTIFY_CLIENT_ID || !env.SPOTIFY_CLIENT_SECRET) return 'fallback';
  for (let attempt = 0; attempt < 2; attempt++) {
    let generation: Token | undefined;
    try {
      generation = await token(env.SPOTIFY_CLIENT_ID + ':' + env.SPOTIFY_CLIENT_SECRET, deadline);
      if (isPaused()) return 'restricted';
      const url = new URL('https://api.spotify.com/v1/' + kind + 's/' + id);
      if (kind === 'playlist')
        url.searchParams.set('fields', 'id,type,name,owner(display_name),images');
      const data = await getJson(url.href, deadline, 1800, 1024 * 1024, {
        headers: { Authorization: 'Bearer ' + generation.value },
      });
      if (data.id !== id || data.type !== kind) return 'fallback';
      const title = text(data.name);
      if (!title) return 'fallback';
      const artist =
        kind === 'playlist' ? text(object(data.owner).display_name) : names(data.artists);
      const thumbnailUrl = largest(kind === 'track' ? object(data.album).images : data.images);
      return { title, artist, thumbnailUrl, source: 'web-api' };
    } catch (error) {
      if (error instanceof UpstreamError) {
        if (error.status === 429) {
          pause(error.retryAfter);
          return 'restricted';
        }
        if (error.status === 403) return 'restricted';
        if (generation) {
          if (error.status === 400 || error.status === 404) return 'missing';
          if (error.status === 401) {
            // 旧トークンへの遅延応答で更新済みトークンを無効化しない。
            if (current === generation) current = undefined;
            if (attempt === 0 && !isPaused()) continue;
          }
        }
      }
      return isPaused() ? 'restricted' : 'fallback';
    }
  }
  return 'fallback';
}
