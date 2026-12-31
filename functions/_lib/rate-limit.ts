// 固定窓。挿入順に期限が来るため、先頭から期限切れを削除できる。
export function createLimiter(capacity = 10000) {
  const counters = new Map<string, { expires: number; count: number }>();
  return (headers: Pick<Headers, 'get'>, now = Date.now()): number => {
    try {
      const ip = headers.get('CF-Connecting-IP') || 'unknown';
      for (const [key, entry] of counters) {
        if (entry.expires > now) break;
        counters.delete(key);
      }
      const entry = counters.get(ip);
      if (entry) {
        if (entry.count >= 30) return Math.ceil((entry.expires - now) / 1000);
        entry.count++;
      } else {
        if (counters.size >= capacity) counters.delete(counters.keys().next().value!);
        counters.set(ip, { expires: now + 60000, count: 1 });
      }
    } catch {
      // 制限処理の障害時は通す
    }
    return 0;
  };
}
