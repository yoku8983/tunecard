import { useState, useMemo, useRef, useCallback } from 'react';
import type { TrackInfo } from '../core/types.ts';
import { DEFAULT_TEMPLATE } from '../core/types.ts';
import { parseSpotifyUrl } from '../core/spotify-url-parser.ts';
import { formatShareText } from '../core/share-text-formatter.ts';
import { OEmbedProvider } from '../core/providers/oembed-provider.ts';
import { WebApiProvider } from '../core/providers/web-api-provider.ts';

export interface UseTrackInfoReturn {
  trackInfo: TrackInfo | null;
  isLoading: boolean;
  error: string | null;
  comment: string;
  shareText: string;
  setComment: (comment: string) => void;
  fetchTrack: (url: string) => void;
  reset: () => void;
}

export function useTrackInfo(template: string = DEFAULT_TEMPLATE): UseTrackInfoReturn {
  const [trackInfo, setTrackInfo] = useState<TrackInfo | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [comment, setComment] = useState('');

  const api = useRef(new WebApiProvider());
  const oembed = useRef(new OEmbedProvider());
  const generation = useRef(0);

  const shareText = useMemo(() => {
    if (!trackInfo) return '';
    return formatShareText(trackInfo, template, comment || undefined);
  }, [trackInfo, comment, template]);

  const reset = useCallback(() => {
    generation.current++;
    setTrackInfo(null);
    setIsLoading(false);
    setError(null);
    setComment('');
  }, []);

  const fetchTrack = useCallback((url: string) => {
    const version = ++generation.current;
    const parsed = parseSpotifyUrl(url);
    if (!parsed) {
      setIsLoading(false);
      setError('有効なSpotify URLを入力してください');
      setTrackInfo(null);
      return;
    }

    setIsLoading(true);
    setError(null);
    setTrackInfo(null);

    const provider =
      parsed.contentType === 'artist' || parsed.contentType === 'unknown'
        ? oembed.current
        : api.current;
    provider
      .fetchTrackInfo(parsed)
      .then((info) => {
        if (version !== generation.current) return;
        setTrackInfo(info);
        setIsLoading(false);
      })
      .catch(() => {
        if (version !== generation.current) return;
        setError('楽曲情報を取得できませんでした。URLを確認してください。');
        setIsLoading(false);
      });
  }, []);

  return {
    trackInfo,
    isLoading,
    error,
    comment,
    shareText,
    setComment,
    fetchTrack,
    reset,
  };
}
