import { describe, it, expect } from 'vitest';
import { isValidSpotifyId, isAllowedImageUrl } from '../../functions/_lib/validation.ts';

describe('isValidSpotifyId', () => {
  it('accepts a 22-char base62 ID', () => {
    expect(isValidSpotifyId('6rqhFgbbKwnb9MLmUQDhG6')).toBe(true);
  });

  it.each([
    ['empty', ''],
    ['too short', '6rqhFgbbKwnb9MLmUQDhG'],
    ['too long', '6rqhFgbbKwnb9MLmUQDhG6x'],
    ['path traversal', '../artists/0TnOYISbd1XYRBk9myaseg'],
    ['slash', '6rqhFgbbKwnb9MLmUQ/hG6'],
    ['query injection', '6rqhFgbbKwnb9MLmUQ?a=1'],
    ['encoded chars', '6rqhFgbbKwnb9MLm%2F%2E%2E'],
  ])('rejects %s', (_label, id) => {
    expect(isValidSpotifyId(id)).toBe(false);
  });
});

describe('isAllowedImageUrl', () => {
  it('accepts https URLs on Spotify image CDNs', () => {
    expect(isAllowedImageUrl('https://i.scdn.co/image/ab67616d0000b273abc')).toBe(true);
    expect(isAllowedImageUrl('https://image-cdn-fa.spotifycdn.com/image/a')).toBe(true);
    expect(isAllowedImageUrl('https://mosaic.scdn.co/640/abc')).toBe(true);
    expect(isAllowedImageUrl('https://image-cdn-ak.spotifycdn.com/image/abc')).toBe(true);
  });

  it.each([
    ['fragment', 'https://i.scdn.co/a#'],
    ['long', 'https://i.scdn.co/' + 'a'.repeat(2048)],
    ['empty user', 'https://@i.scdn.co/a'],
    ['fragment only', 'https://i.scdn.co/image/a#fragment'],
    ['explicit non-default port', 'https://i.scdn.co:80/a'],
    ['host encoding', 'https://%69.scdn.co/a'],
    ['other host', 'https://example.com/image.png'],
    ['lookalike host', 'https://i.scdn.co.evil.example/image'],
    ['subdomain of allowed host', 'https://x.i.scdn.co/image'],
    ['http scheme', 'http://i.scdn.co/image/abc'],
    ['non-default port', 'https://i.scdn.co:8443/image/abc'],
    ['userinfo', 'https://user@i.scdn.co/image/abc'],
    ['not a URL', 'not a url'],
  ])('rejects %s', (_label, url) => {
    expect(isAllowedImageUrl(url)).toBe(false);
  });
});
