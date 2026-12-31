export class UpstreamError extends Error {
  readonly status: number;
  readonly retryAfter: string | null;
  constructor(response: Response) {
    super('Upstream failure');
    this.status = response.status;
    this.retryAfter = response.headers.get('Retry-After');
  }
}

export async function receive(
  url: string,
  deadline: number,
  timeout: number,
  limit: number,
  init: RequestInit = {},
  truncate = false,
) {
  const ms = Math.min(timeout, deadline - Date.now());
  if (ms <= 0) throw Error('Deadline');
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(ms), redirect: 'manual' });
  if (res.status !== 200 || !res.body) {
    // 停止判定を本文の到着待ちで遅らせない。ログは固定値のみ。
    if (res.status === 429 && res.body) {
      void reportQuota(res.body).catch(() => {});
    } else {
      void res.body?.cancel().catch(() => {});
    }
    throw new UpstreamError(res);
  }
  if (!truncate && Number(res.headers.get('Content-Length')) > limit) {
    void res.body.cancel().catch(() => {});
    throw Error('Size');
  }
  const bytes = await readBody(res.body, limit, truncate);
  return {
    bytes,
    type: res.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() || '',
  };
}

async function reportQuota(stream: ReadableStream<Uint8Array>) {
  const bytes = await readBody(stream, 8192, false);
  const body = JSON.parse(new TextDecoder().decode(bytes));
  if (body?.error?.reason === 'QUOTA_EXCEEDED') console.warn('QUOTA_EXCEEDED');
}

async function readBody(stream: ReadableStream<Uint8Array>, limit: number, truncate: boolean) {
  const reader = stream.getReader();
  let bytes = new Uint8Array(Math.min(limit, 16384));
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!truncate && size + value.length > limit) throw Error('Size');
      const chunk = value.subarray(0, limit - size);
      if (size + chunk.length > bytes.length) {
        const next = new Uint8Array(
          Math.min(limit, Math.max(bytes.length * 2, size + chunk.length)),
        );
        next.set(bytes);
        bytes = next;
      }
      bytes.set(chunk, size);
      size += chunk.length;
      if (truncate && size === limit) break;
    }
  } finally {
    void reader.cancel().catch(() => {});
  }
  if (!size) throw Error('Empty');
  return bytes.subarray(0, size);
}
export async function getJson(
  url: string,
  deadline: number,
  timeout: number,
  limit: number,
  init?: RequestInit,
) {
  const { bytes } = await receive(url, deadline, timeout, limit, init);
  return JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
}
