import type { Result } from './metadata.ts';
export async function lookup(key: string) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<undefined>((resolve) => {
      timer = setTimeout(() => resolve(undefined), 300);
    });
    return await Promise.race([caches.default.match(key), timeout]);
  } catch {
    return undefined;
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
export function respond(
  result: Result,
  key: string,
  context: Pick<EventContext<unknown, string, unknown>, 'waitUntil'>,
) {
  const { source, cacheable = true, ...body } = result;
  const complete = cacheable && body.title.trim() && body.artist?.trim();
  const response = Response.json(body, {
    headers: {
      'X-TuneCard-Source': source,
      'Cache-Control': complete ? 'public, max-age=3600' : 'no-store',
    },
  });
  if (complete) {
    try {
      context.waitUntil(caches.default.put(key, response.clone()).catch(() => {}));
    } catch {
      // Cache API が利用できない場合も取得結果を返す
    }
  }
  return response;
}
