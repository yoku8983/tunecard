import type { TrackInfo } from './types.ts';

export function formatShareText(info: TrackInfo, template: string, comment?: string): string {
  let text = template;

  // When artist is null, remove {artist} and surrounding connector text
  if (info.artist === null) {
    text = text.replace(/\s*[/-]\s*\{artist\}/g, '');
    text = text.replace(/\{artist\}\s*[/-]\s*/g, '');
    text = text.replace(/\{artist\}/g, '');
  }

  const values = { artist: info.artist ?? '', title: info.title, url: info.spotifyUrl };
  text = text.replace(/\{(artist|title|url)\}/g, (_, key: keyof typeof values) => values[key]);

  if (comment && comment.trim()) {
    text = `${comment}\n${text}`;
  }

  return text;
}
