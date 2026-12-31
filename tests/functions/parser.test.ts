import { it, expect } from 'vitest';
import { parseEmbed } from '../../functions/_lib/embed-parser.ts';
import { parseOgp } from '../../functions/_lib/ogp-parser.ts';
const id = '6E4vhLRYh1pBK9woMCPHTj';
const image = 'https://image-cdn-fa.spotifycdn.com/image/a';
function html(entity: unknown) {
  return (
    '<script type="application/json" id="__NEXT_DATA__">' +
    JSON.stringify({ props: { pageProps: { state: { data: { entity } } } } }) +
    '</script>'
  );
}
it.each([
  ['track', { artists: [{ name: '甲' }, { name: '乙' }] }, '甲, 乙'],
  ['album', { subtitle: '乙' }, '乙'],
  ['playlist', { authors: null, subtitle: 'Spotify' }, 'Spotify'],
] as const)('Embed %s', (type, fields, artist) => {
  expect(
    parseEmbed(
      html({
        id,
        type,
        title: '曲',
        ...fields,
        visualIdentity: {
          image: [
            { maxWidth: 64, url: image + 'b' },
            { maxWidth: 640, url: image },
          ],
        },
      }),
      type,
      id,
    ),
  ).toEqual({ title: '曲', artist, thumbnailUrl: image });
});
it.each([
  '',
  html(null),
  html({ title: 'a', subtitle: 'b' }),
  html({ id: 'wrong', title: 'a', subtitle: 'b' }),
  html({ title: 'a' }),
  html({ title: ' ', subtitle: 'b' }),
  'x'.repeat(2000000) + html({ title: '曲', subtitle: 'b' }),
])('Embed不正 #%#', (s) => expect(parseEmbed(s, 'track', id)).toBeNull());
it.each([
  ['track', '曲 &amp; B', '<meta content="甲" name="music:musician_description">', '曲 & B', '甲'],
  ['album', 'Listen to 曲 - Album by 乙 | Spotify', '', '曲', '乙'],
  ['playlist', '曲', '<title>曲 - playlist by A&#x27;s | Spotify</title>', '曲', "A's"],
] as const)('OGP %s', (type, raw, extra, title, artist) => {
  expect(
    parseOgp('<meta property="og:title" content="' + raw + '">' + extra, type, id),
  ).toMatchObject({ title, artist });
});
it('プレイリストのauthorsと寸法欠損', () => {
  expect(
    parseEmbed(
      html({
        uri: 'spotify:playlist:' + id,
        title: '曲集',
        authors: [{ name: '甲' }],
        coverArt: { sources: [{ width: null, url: image }] },
      }),
      'playlist',
      id,
    ),
  ).toEqual({ title: '曲集', artist: '甲', thumbnailUrl: image });
});
it('楽曲の説明文をプレイリスト作成者として扱わない', () => {
  expect(
    parseOgp(
      '<meta property="og:title" content="一覧"><meta property="og:description" content="Cover: X">',
      'playlist',
      id,
    ),
  ).toBeNull();
});
it('OGP別ID・欠損・巨大HTML', () => {
  const title = '<title>曲 - song by A | Spotify</title>';
  for (const s of [
    '',
    'x'.repeat(2000000) + title,
    '<meta property="og:url" content="https://open.spotify.com/track/other">' + title,
  ])
    expect(parseOgp(s, 'track', id)).toBeNull();
});
