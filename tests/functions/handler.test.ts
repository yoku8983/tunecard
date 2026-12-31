// @vitest-environment node
import { it, expect, vi, beforeEach, afterEach } from 'vitest';

const id = '6E4vhLRYh1pBK9woMCPHTj';
const url = 'https://tunecard.pages.dev/api/';
const env = {
  SPOTIFY_CLIENT_ID: 'test',
  SPOTIFY_CLIENT_SECRET: 'test',
  ENABLE_EMBED_FALLBACK: 'true',
};
const upstream = vi.fn();
const put = vi.fn();
const match = vi.fn();
const token = () => Response.json({ access_token: 'test', expires_in: 3600 });
const success = () =>
  Response.json({ id, type: 'track', name: '曲', artists: [{ name: '日本語' }, { name: 'B' }] });
const error = (status: number) => new Response('private', { status });
const oe = () => Response.json({ title: '曲' });
async function call(vars = {}, headers = {}, path = 'track?id=' + id, method = 'GET') {
  const { onRequest } = path.startsWith('playlist')
    ? await import('../../functions/api/playlist.ts')
    : path.startsWith('image')
      ? await import('../../functions/api/image.ts')
      : await import('../../functions/api/track.ts');
  return onRequest({
    request: new Request(url + path, { headers, method }),
    env: vars,
    waitUntil: vi.fn(),
  });
}
beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal('fetch', upstream.mockReset());
  vi.stubGlobal('caches', {
    default: { match: match.mockReset(), put: put.mockReset().mockResolvedValue(undefined) },
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
it.each([
  ['track?id=x', {}, 400],
  ['track?id=' + id + '&id=' + id, {}, 400],
  ['track?id=' + id, { Origin: 'null' }, 403],
  ['track?id=' + id, { Origin: 'https://a.example' }, 403],
  ['track?id=' + id, { 'Sec-Fetch-Site': 'same-site' }, 403],
  ['track?id=' + id, { 'Sec-Fetch-Site': 'cross-site' }, 403],
])('拒否 %s %o', async (path, h, status) => {
  expect((await call({}, h, path)).status).toBe(status);
  expect(match).not.toHaveBeenCalled();
  expect(upstream).not.toHaveBeenCalled();
});
it('メソッド・経路を先に判定', async () => {
  expect((await call({}, { Origin: 'null' }, undefined, 'POST')).status).toBe(405);
  expect((await call({}, {}, 'other')).status).toBe(404);
  expect(upstream).not.toHaveBeenCalled();
});
it('キャッシュより先にIP制限', async () => {
  match.mockImplementation(() => Response.json({}));
  for (let i = 0; i < 30; i++)
    expect((await call({}, { 'CF-Connecting-IP': 'test' })).status).toBe(200);
  const res = await call({}, { 'CF-Connecting-IP': 'test' });
  expect(res.status).toBe(429);
  expect(res.headers.get('Retry-After')).toBeTruthy();
  expect(match).toHaveBeenCalledTimes(30);
  expect(upstream).not.toHaveBeenCalled();
});
it('401で1回再認証、正規化キーでHIT', async () => {
  upstream
    .mockResolvedValueOnce(token())
    .mockResolvedValueOnce(error(401))
    .mockResolvedValueOnce(token())
    .mockResolvedValueOnce(success());
  const res = await call(
    env,
    { Origin: new URL(url).origin, 'Sec-Fetch-Site': 'same-origin' },
    'track?id=' + id + '&extra=1',
  );
  expect(await res.json()).toMatchObject({ title: '曲', artist: '日本語, B' });
  expect(res.headers.get('X-TuneCard-Source')).toBe('web-api');
  expect(res.headers.get('Cache-Control')).toContain('3600');
  expect(res.headers.has('Access-Control-Allow-Origin')).toBe(false);
  expect(upstream).toHaveBeenCalledTimes(4);
  expect(put).toHaveBeenCalledOnce();
  match.mockResolvedValue(put.mock.calls[0][1]);
  await call(env, { 'Sec-Fetch-Site': 'none' });
  expect(match.mock.calls[1][0]).toEqual(match.mock.calls[0][0]);
  expect(upstream).toHaveBeenCalledTimes(4);
});
it.each([400, 404])('主系%sで終了', async (status) => {
  upstream.mockResolvedValueOnce(token()).mockResolvedValueOnce(error(status));
  const res = await call(env);
  expect(res.status).toBe(404);
  expect(await res.text()).not.toContain('private');
  expect(upstream).toHaveBeenCalledTimes(2);
  expect(put).not.toHaveBeenCalled();
});
it.each([403, 429, 500])('制限時またはOFF時%sはoEmbedのみ', async (status) => {
  upstream
    .mockResolvedValueOnce(token())
    .mockResolvedValueOnce(error(status))
    .mockResolvedValueOnce(oe());
  const res = await call({ ...env, ENABLE_EMBED_FALLBACK: status === 500 ? 'TRUE' : 'true' });
  expect(res.headers.get('X-TuneCard-Source')).toBe('oembed');
  expect(await res.json()).toEqual({ title: '曲', artist: null, thumbnailUrl: null });
  expect(res.headers.get('Cache-Control')).toBe('no-store');
  expect(upstream.mock.calls[2][0]).toContain('/oembed?');
  expect(put).not.toHaveBeenCalled();
});
it('契約枠超過では固定分類のみをログに出す', async () => {
  const log = vi.spyOn(console, 'warn').mockImplementation(() => {});
  try {
    upstream
      .mockResolvedValueOnce(token())
      .mockResolvedValueOnce(
        Response.json({ error: { reason: 'QUOTA_EXCEEDED', message: 'private' } }, { status: 429 }),
      )
      .mockResolvedValueOnce(oe());
    await call(env);
    await vi.waitFor(() => expect(log.mock.calls).toHaveLength(1));
    expect(log.mock.calls).toEqual([['QUOTA_EXCEEDED']]);
    expect(upstream).toHaveBeenCalledTimes(3);
  } finally {
    log.mockRestore();
  }
});
it('429で停止して期限後に再開', async () => {
  vi.useFakeTimers();
  upstream
    .mockResolvedValueOnce(token())
    .mockResolvedValueOnce(
      Response.json(
        { error: { reason: 'QUOTA_EXCEEDED' } },
        { status: 429, headers: { 'Retry-After': '120' } },
      ),
    )
    .mockResolvedValueOnce(oe())
    .mockResolvedValueOnce(oe())
    .mockResolvedValueOnce(success());
  await call(env);
  vi.advanceTimersByTime(119000);
  await call(env);
  expect(upstream.mock.calls[3][0]).toContain('/oembed?');
  vi.advanceTimersByTime(1000);
  expect((await call(env)).headers.get('X-TuneCard-Source')).toBe('web-api');
});
it('401再発で副系へ', async () => {
  for (const r of [token(), error(401), token(), error(401), oe()])
    upstream.mockResolvedValueOnce(r);
  expect((await call({ ...env, ENABLE_EMBED_FALLBACK: 'false' })).status).toBe(200);
  expect(upstream).toHaveBeenCalledTimes(5);
});
it('ONで5xx後にEmbed→OGP→oEmbed', async () => {
  for (const r of [token(), error(500), error(500), error(500), oe()])
    upstream.mockResolvedValueOnce(r);
  expect((await call(env)).status).toBe(200);
  expect(upstream.mock.calls.slice(2).map(([u]) => new URL(u).pathname)).toEqual([
    '/embed/track/' + id,
    '/track/' + id,
    '/oembed',
  ]);
});
it('未設定でoEmbedだけを呼び失敗詳細を隠す', async () => {
  upstream.mockResolvedValueOnce(error(500));
  const res = await call();
  expect(res.status).toBe(502);
  expect(await res.text()).not.toContain('private');
  expect(upstream).toHaveBeenCalledOnce();
  expect(upstream.mock.calls[0][0]).toContain('/oembed?');
});
it('キャッシュ障害時も成功', async () => {
  match.mockRejectedValue(Error());
  put.mockRejectedValue(Error());
  upstream.mockResolvedValueOnce(token()).mockResolvedValueOnce(success());
  expect((await call(env)).status).toBe(200);
});
it.each(['embed', 'html'])('副系取得元 %s', async (source) => {
  const html = '<title>曲 - song by A | Spotify</title>';
  const embed =
    '<script id="__NEXT_DATA__">' +
    JSON.stringify({
      props: { pageProps: { state: { data: { entity: { id, title: '曲', subtitle: 'A' } } } } },
    }) +
    '</script>';
  upstream
    .mockResolvedValueOnce(new Response(source === 'embed' ? embed : ''))
    .mockResolvedValueOnce(new Response(html));
  expect((await call({ ENABLE_EMBED_FALLBACK: 'true' })).headers.get('X-TuneCard-Source')).toBe(
    source,
  );
});
it('タイムアウトでoEmbedへ', async () => {
  upstream
    .mockRejectedValueOnce(new DOMException('private', 'TimeoutError'))
    .mockResolvedValueOnce(oe());
  expect((await call({ ...env, ENABLE_EMBED_FALLBACK: 'false' })).status).toBe(200);
  expect(upstream.mock.calls[1][0]).toContain('/oembed?');
});
it('同時要求でトークン取得を共有', async () => {
  upstream.mockImplementation(async (u: string) => (u.includes('accounts.') ? token() : success()));
  await Promise.all([call(env), call(env)]);
  expect(upstream).toHaveBeenCalledTimes(3);
});
it('トークン取得失敗時は公式APIへ縮退', async () => {
  upstream.mockResolvedValueOnce(error(400)).mockResolvedValueOnce(oe());
  expect(
    (await call({ ...env, ENABLE_EMBED_FALLBACK: 'false' })).headers.get('X-TuneCard-Source'),
  ).toBe('oembed');
  expect(upstream).toHaveBeenCalledTimes(2);
});
it('429にRetry-Afterがない場合は60秒停止', async () => {
  vi.useFakeTimers();
  upstream
    .mockResolvedValueOnce(token())
    .mockResolvedValueOnce(error(429))
    .mockResolvedValueOnce(oe())
    .mockResolvedValueOnce(oe())
    .mockResolvedValueOnce(success());
  await call(env);
  await call(env);
  expect(upstream.mock.calls[3][0]).toContain('/oembed?');
  vi.advanceTimersByTime(60000);
  expect((await call(env)).status).toBe(200);
});
it('クライアント由来のIPを採用しない', async () => {
  match.mockImplementation(() => Response.json({}));
  for (let i = 0; i < 30; i++) await call({}, { 'X-Forwarded-For': String(i) });
  expect((await call({}, { 'X-Forwarded-For': 'other' })).status).toBe(429);
  expect(upstream).not.toHaveBeenCalled();
});
it('トークンの60秒マージンで更新', async () => {
  vi.useFakeTimers();
  for (const res of [token(), success(), success(), token(), success()])
    upstream.mockResolvedValueOnce(res);
  await call(env);
  vi.advanceTimersByTime(3539000);
  await call(env);
  expect(upstream).toHaveBeenCalledTimes(3);
  vi.advanceTimersByTime(1000);
  await call(env);
  expect(upstream).toHaveBeenCalledTimes(5);
});
it('artist欠損のWeb API結果も保存しない', async () => {
  upstream
    .mockResolvedValueOnce(token())
    .mockResolvedValueOnce(Response.json({ id, type: 'track', name: '曲', artists: [] }));
  const res = await call(env);
  expect(res.headers.get('Cache-Control')).toBe('no-store');
  expect(put).not.toHaveBeenCalled();
});
it('経路・大文字小文字とホストを保持したキー', async () => {
  upstream.mockResolvedValueOnce(oe());
  await call();
  expect(match.mock.calls[0][0]).toBe(url + 'cache/v1/track/' + id);
});
it('同時401の遅い応答は新しい世代を破棄しない', async () => {
  let resolve!: (res: Response) => void;
  const late = new Promise<Response>((r) => {
    resolve = r;
  });
  upstream
    .mockResolvedValueOnce(token())
    .mockResolvedValueOnce(late)
    .mockResolvedValueOnce(error(401))
    .mockResolvedValueOnce(token())
    .mockResolvedValueOnce(success())
    .mockResolvedValueOnce(success());
  const first = call(env);
  await vi.waitFor(() => expect(upstream).toHaveBeenCalledTimes(2));
  await call(env);
  resolve(error(401));
  expect((await first).status).toBe(200);
  expect(upstream).toHaveBeenCalledTimes(6);
});
it('壊れたJSON・シークレット不足時には既定で公式oEmbedのみ', async () => {
  upstream
    .mockResolvedValueOnce(token())
    .mockResolvedValueOnce(new Response('{'))
    .mockResolvedValueOnce(oe());
  await call({ SPOTIFY_CLIENT_ID: 'test', SPOTIFY_CLIENT_SECRET: 'test' });
  expect(upstream.mock.calls[2][0]).toContain('/oembed?');
  expect(upstream).toHaveBeenCalledTimes(3);
});
const path = 'image?url=https://i.scdn.co/image/a';
it.each([
  path + '&url=x',
  'image?url=https://i.scdn.co/image/a%23x',
  'image?url=https://example.com',
])('不正な画像入力 %s', async (input) => {
  expect((await call({}, {}, input)).status).toBe(400);
  expect(upstream).not.toHaveBeenCalled();
});
it.each([
  [200, 'image/jpeg', [255, 216, 255, 224], 200],
  [200, 'image/png', [137, 80, 78, 71, 13, 10, 26, 10], 200],
  [200, 'text/html', [60], 502],
  [200, 'image/svg+xml', [60], 502],
  [200, 'image/jpeg', [60], 502],
  [200, 'image/png', [], 502],
  [206, 'image/jpeg', [255, 216, 255], 502],
  [302, 'image/jpeg', [], 502],
  [200, 'image/jpeg', new Uint8Array(5242881), 502],
] as const)('画像 %s %s', async (status, type, bytes, expected) => {
  upstream.mockResolvedValueOnce(
    new Response(new Uint8Array(bytes), { status, headers: { 'Content-Type': type } }),
  );
  const res = await call({}, {}, path);
  expect(res.status).toBe(expected);
  expect(upstream).toHaveBeenCalledWith(
    expect.anything(),
    expect.objectContaining({ redirect: 'manual' }),
  );
  expect(res.headers.get('Cache-Control')).toBe(
    expected === 200 ? 'public, max-age=86400' : 'no-store',
  );
  if (expected === 200) {
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(res.headers.get('Content-Security-Policy')).toBe("default-src 'none'; sandbox");
    expect(res.headers.get('Cross-Origin-Resource-Policy')).toBe('same-origin');
  }
});

it.each(['Web API', 'Embed'])('%s待機中に別要求が429なら次のHTML取得を禁止', async (stage) => {
  let resume!: (response: Response) => void;
  const pending = new Promise<Response>((resolve) => {
    resume = resolve;
  });
  upstream.mockResolvedValueOnce(token());
  if (stage === 'Embed') upstream.mockResolvedValueOnce(error(500));
  upstream
    .mockResolvedValueOnce(pending)
    .mockResolvedValueOnce(error(429))
    .mockResolvedValueOnce(oe())
    .mockResolvedValueOnce(oe());
  const first = call(env);
  await vi.waitFor(() => expect(upstream).toHaveBeenCalledTimes(stage === 'Embed' ? 3 : 2));
  await call(env);
  resume(stage === 'Embed' ? error(500) : Response.json({ id, type: 'track' }));
  expect((await first).headers.get('X-TuneCard-Source')).toBe('oembed');
  expect(upstream.mock.calls.slice(-2).map(([u]) => new URL(u).pathname)).toEqual([
    '/oembed',
    '/oembed',
  ]);
});
it.each([403, 429])('Embed %sでOGPを省略', async (status) => {
  upstream.mockResolvedValueOnce(error(status)).mockResolvedValueOnce(oe());
  await call({ ENABLE_EMBED_FALLBACK: 'true' });
  expect(upstream.mock.calls[1][0]).toContain('/oembed?');
});
it.each([{ id: 'other', type: 'track' }, { id, type: 'album' }, { id }, { type: 'track' }])(
  '主系識別情報不正 %o は保存せず縮退',
  async (identity) => {
    upstream
      .mockResolvedValueOnce(token())
      .mockResolvedValueOnce(Response.json({ ...identity, name: '別曲', artists: ['A'] }))
      .mockResolvedValueOnce(oe());
    const res = await call({ ...env, ENABLE_EMBED_FALLBACK: 'false' });
    expect(put).not.toHaveBeenCalled();
    expect(res.headers.get('X-TuneCard-Source')).toBe('oembed');
  },
);
it('識別情報のないEmbedは保存せず次の取得元へ進む', async () => {
  const entity = { title: '別曲', subtitle: 'A' };
  const data = { props: { pageProps: { state: { data: { entity } } } } };
  const html = '<script id="__NEXT_DATA__">' + JSON.stringify(data) + '</script>';
  upstream
    .mockResolvedValueOnce(new Response(html))
    .mockResolvedValueOnce(error(500))
    .mockResolvedValueOnce(oe());
  const res = await call({ ENABLE_EMBED_FALLBACK: 'true' });
  expect(res.headers.get('X-TuneCard-Source')).toBe('oembed');
  expect(put).not.toHaveBeenCalled();
});
it.each([false, true])('OGPの対象確認による保存判定 %s', async (verified) => {
  const meta = verified
    ? '<meta property="og:url" content="https://open.spotify.com/track/' + id + '">'
    : '';
  upstream
    .mockResolvedValueOnce(error(500))
    .mockResolvedValueOnce(new Response(meta + '<title>曲 - song by A | Spotify</title>'));
  const res = await call({ ENABLE_EMBED_FALLBACK: 'true' });
  expect(res.headers.get('X-TuneCard-Source')).toBe('html');
  expect(res.headers.get('Cache-Control')).toBe(verified ? 'public, max-age=3600' : 'no-store');
  expect(put).toHaveBeenCalledTimes(verified ? 1 : 0);
});
it('playlistは必要な項目だけを要求', async () => {
  upstream
    .mockResolvedValueOnce(token())
    .mockResolvedValueOnce(
      Response.json({
        id,
        type: 'playlist',
        name: '一覧',
        owner: { display_name: 'A' },
        images: [],
      }),
    );
  const res = await call(env, {}, 'playlist?id=' + id);
  expect(await res.json()).toMatchObject({ artist: 'A' });
  expect(new URL(upstream.mock.calls[1][0]).searchParams.get('fields')).toBe(
    'id,type,name,owner(display_name),images',
  );
});
it('キャッシュ照合が300msで終わらなければ主系へ進む', async () => {
  vi.useFakeTimers();
  match.mockReturnValue(new Promise(() => {}));
  upstream.mockResolvedValueOnce(token()).mockResolvedValueOnce(success());
  const result = call(env);
  await vi.waitFor(() => expect(match).toHaveBeenCalledOnce());
  await vi.advanceTimersByTimeAsync(300);
  expect(upstream).toHaveBeenCalled();
  expect((await result).status).toBe(200);
});
