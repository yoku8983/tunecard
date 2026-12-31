import { isAllowedImageUrl } from './validation.ts';
export type Kind = 'track' | 'album' | 'playlist';
export interface Info {
  cacheable?: boolean;
  title: string;
  artist: string | null;
  thumbnailUrl: string | null;
}
export interface Result extends Info {
  source: 'web-api' | 'embed' | 'html' | 'oembed';
}
export function text(value: unknown) {
  return typeof value === 'string' && value.trim() && value.length <= 1024 ? value.trim() : null;
}
export function object(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}
export function names(value: unknown) {
  if (!Array.isArray(value)) return null;
  return text(
    value
      .map((item) => text(object(item).name) ?? text(item))
      .filter(Boolean)
      .join(', '),
  );
}
export function largest(...lists: unknown[]) {
  let width = -1;
  let url: string | null = null;
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      const img = object(item);
      const size = img.maxWidth ?? img.width ?? 0;
      if (
        typeof size === 'number' &&
        size > width &&
        typeof img.url === 'string' &&
        isAllowedImageUrl(img.url)
      ) {
        url = img.url;
        width = size;
      }
    }
  }
  return url;
}
