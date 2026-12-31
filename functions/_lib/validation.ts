// Spotify ID は base62 の 22 文字。これ以外を Spotify API のパスに埋め込まない
// （`../` 等で /v1/tracks/ の外へ出るパスインジェクションを防ぐ）。
const SPOTIFY_ID_PATTERN = /^[A-Za-z0-9]{22}$/;

export function isValidSpotifyId(id: string): boolean {
  return SPOTIFY_ID_PATTERN.test(id);
}

const IMAGE_HOST_ALLOWLIST = new Set([
  'i.scdn.co',
  'mosaic.scdn.co',
  'image-cdn-fa.spotifycdn.com',
  'image-cdn-ak.spotifycdn.com',
]);

export function isAllowedImageUrl(raw: string): boolean {
  if (
    typeof raw !== 'string' ||
    raw.length > 2048 ||
    !/^https:\/\/[a-z0-9.-]+(?::443)?(?:[/?]|$)/i.test(raw) ||
    raw.includes('#') ||
    /[\s\\]/.test(raw)
  )
    return false;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  return (
    url.protocol === 'https:' &&
    url.port === '' &&
    url.username === '' &&
    url.password === '' &&
    IMAGE_HOST_ALLOWLIST.has(url.hostname)
  );
}

export function forbidden(headers: Headers, origin: string) {
  const from = headers.get('Origin');
  const site = headers.get('Sec-Fetch-Site');
  return (from !== null && from !== origin) || site === 'cross-site' || site === 'same-site';
}
