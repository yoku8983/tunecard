import type { SpotifyContentType, SpotifyUrl, TrackInfo, TrackInfoProvider } from '../types.ts';
export const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');

interface ApiTrackResponse {
  title: string;
  artist: string | null;
  thumbnailUrl: string | null;
}

const TIMEOUT_MS = 8000;

export class WebApiProvider implements TrackInfoProvider {
  readonly name = 'web-api';
  private readonly apiBase: string;

  constructor(apiBase = API_BASE) {
    this.apiBase = (apiBase || '/api').replace(/\/+$/, '');
  }

  private getEndpoint(contentType: SpotifyContentType): string {
    switch (contentType) {
      case 'track':
        return 'track';
      case 'album':
        return 'album';
      case 'playlist':
        return 'playlist';
      default:
        throw new Error(`Unsupported content type: ${contentType}`);
    }
  }

  async fetchTrackInfo(url: SpotifyUrl): Promise<TrackInfo> {
    if (!/^[a-zA-Z0-9]{22}$/.test(url.spotifyId)) throw new Error('Spotify IDが不正です');

    const endpoint = this.getEndpoint(url.contentType);
    const requestUrl = `${this.apiBase}/${endpoint}?id=${url.spotifyId}`;

    const response = await fetch(requestUrl, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (!response.ok) {
      throw new Error(`Pages API returned ${response.status}`);
    }

    const data = (await response.json()) as ApiTrackResponse;

    if (
      typeof data.title !== 'string' ||
      !data.title.trim() ||
      (data.artist != null && typeof data.artist !== 'string')
    ) {
      throw new Error('Pages response missing title field');
    }

    return {
      title: data.title,
      artist: data.artist ?? null,
      spotifyUrl: url.originalUrl,
      thumbnailUrl: data.thumbnailUrl ?? undefined,
    };
  }
}
