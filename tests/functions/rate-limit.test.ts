import { it, expect } from 'vitest';
import { createLimiter } from '../../functions/_lib/rate-limit.ts';
it('IP別上限と期限・最大件数・例外', () => {
  const limit = createLimiter(2);
  const ip = (key: string) => ({
    get: (name: string) => (name.toLowerCase() === 'cf-connecting-ip' ? key : null),
  });
  for (let n = 0; n < 30; n++) expect(limit(ip('a'), 0)).toBe(0);
  expect(limit(ip('a'), 1000)).toBe(59);
  expect(limit(ip('b'), 1000)).toBe(0);
  expect(limit(ip('c'), 1000)).toBe(0);
  expect(limit(ip('a'), 60000)).toBe(0);
  expect(
    limit(
      {
        get() {
          throw Error();
        },
      },
      60000,
    ),
  ).toBe(0);
});
