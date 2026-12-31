import { imageExtension, IMAGE_LIMIT } from '../../src/core/image-format.ts';
import { it, expect } from 'vitest';
const base = process.env.TUNECARD_API_BASE_URL || 'https://tunecard.pages.dev';
it.each([
  ['track', '7qiZfU4dY1lWllzX7mPBI3', 'Shape of You', 'Ed Sheeran'],
  ['album', '2noRn2Aes5aoNVsU6iWThc', 'Random Access Memories', 'Daft Punk'],
  ['playlist', '37i9dQZF1DXcBWIGoYBM5M', "Today's Top Hits", 'Spotify'],
])(
  '本番API /api/%s',
  async (kind, id, title, artist) => {
    const res = await fetch(new URL('/api/' + kind + '?id=' + id, base), {
      signal: AbortSignal.timeout(10000),
      redirect: 'manual',
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toMatch(/^application\/json\b/i);
    expect(res.headers.get('X-TuneCard-Source')).toBe('web-api');
    const data = await res.json();
    expect(data.title).toBe(title);
    expect(data.artist).toBe(artist);
    expect(data.thumbnailUrl).toEqual(expect.stringMatching(/^https:\/\//));
    const image = new URL('/api/image', base);
    image.searchParams.set('url', data.thumbnailUrl);
    const response = await fetch(image, { signal: AbortSignal.timeout(10000), redirect: 'manual' });
    expect(response.status).toBe(200);
    const bytes = new Uint8Array(await response.arrayBuffer());
    expect(bytes.length).toBeLessThanOrEqual(IMAGE_LIMIT);
    const type = response.headers.get('Content-Type')?.split(';')[0] ?? '';
    expect(imageExtension(type, bytes)).toBeTruthy();
  },
  22000,
);
