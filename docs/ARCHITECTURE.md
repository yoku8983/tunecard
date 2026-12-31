# TuneCard — Architecture Document

> PRD v2.0 (Web App + PWA) に基づく詳細設計

## 1. データフロー

```
User pastes Spotify URL
  │
  ▼
parseSpotifyUrl(input)  ──→  null (invalid) ──→ Error UI
  │
  ▼ SpotifyUrl
track / album / playlist → WebApiProvider → 同一オリジン /api/{type}?id=...
  │                          └─ Pages Functions → キャッシュ → Web API → 必要時に副系
  └─ artist / 短縮URL → OEmbedProvider（ブラウザ）
  │
  ▼ TrackInfo
formatShareText(trackInfo, template, comment?)
  │
  ▼ string
UI表示: プレビュー → シェア
  │
  ├─ 「🖼 画像付きで共有」(canShareFiles対応環境のみ)
  │     /api/image → Blob → File → navigator.share({ files, text })
  ├─ 「𝕏 で投稿」→ X Web Intent (テキストのみ)
  ├─ 「🦋 Bluesky」→ Bluesky Intent (テキストのみ)
  └─ 「📋 投稿文をコピー」→ clipboard
```

## 2. 型定義

```typescript
// --- URL ---
type SpotifyContentType = 'track' | 'album' | 'playlist' | 'artist' | 'unknown';

interface SpotifyUrl {
  readonly originalUrl: string;
  readonly contentType: SpotifyContentType;
  readonly spotifyId: string;
}

// --- 楽曲情報 ---
interface TrackInfo {
  readonly title: string;
  readonly artist: string | null; // 公式 oEmbed や所有者名欠損時は null
  readonly spotifyUrl: string;
  readonly thumbnailUrl?: string;
}

// --- Provider ---
interface TrackInfoProvider {
  readonly name: string;
  fetchTrackInfo(url: SpotifyUrl): Promise<TrackInfo>;
}

// --- シェア設定 ---
interface ShareSettings {
  readonly includeNowPlaying: boolean;
  readonly customHashtag: string;
}

// --- oEmbed APIレスポンス ---
interface OEmbedResponse {
  title: string;           // 曲名のみ（アーティスト名を含まない）
  thumbnail_url: string;
  thumbnail_width: number;
  thumbnail_height: number;
  html: string;
  type: string;            // "rich"
  version: string;         // "1.0"
  provider_name: string;   // "Spotify"
  provider_url: string;
}
```

## 3. モジュール責務

| モジュール | 関数/クラス | 入力 | 出力 | エラー時 |
|-----------|-----------|------|------|---------|
| `spotify-url-parser` | `parseSpotifyUrl(input: string)` | 任意の文字列 | `SpotifyUrl \| null` | null を返す |
| `oembed-title-parser` | `parseSpotifyTitle(rawTitle: string)` | oEmbed title or HTMLタイトル | `{ title: string; artist: string \| null }` | rawTitleをそのままtitleに、artist=null |
| `share-text-formatter` | `formatShareText(info: TrackInfo, template: string, comment?: string)` | TrackInfo + テンプレート + コメント | 整形済みテキスト | — |
| `web-api-provider` | `WebApiProvider.fetchTrackInfo(url)` | SpotifyUrl | `Promise<TrackInfo>` | Error throw |
| `oembed-provider` | `OEmbedProvider.fetchTrackInfo(url)` | SpotifyUrl | `Promise<TrackInfo>` | Error throw |
| `fallback-provider` | `FallbackTrackInfoProvider.fetchTrackInfo(url)` | SpotifyUrl | `Promise<TrackInfo>` | 最後のエラーをthrow |
| `canShareFiles` | `canShareFiles()` | なし | `boolean` | — |

## 4. エラーハンドリング戦略

- **URLバリデーション**: `parseSpotifyUrl` がnullを返した時点で即座にエラーUI表示
- WebApiProvider と画像取得は8秒。古い要求の結果は破棄する。取得失敗時は固定の日本語メッセージを表示する。
- Functions は経路・メソッド、Origin / Sec-Fetch-Site、IP 制限、入力検証、キャッシュ、上流取得の順に処理する。
- `functions/_lib/` の handler が共通処理、validation と rate-limit が入力とアクセス制御、spotify-api が認証と再試行、cache が完全な結果の保存を担当する。
- 401 は一度再認証、403・429 は公式 oEmbed 限定、400・404 は終了。詳細は [ADR-0008](adr/0008-pages-functions-and-fallback-resilience.md) を参照。

## 5. テンプレート仕様

- デフォルト: `{title} / {artist} #NowPlaying\n{url}`
- プレースホルダー: `{title}`, `{artist}`, `{url}`
- **artist が null の場合**: `{artist}` とその前後の接続テキスト（` / `）を省略
  - 例: `{title} / {artist} #NowPlaying` → `{title} #NowPlaying`
- **コメントがある場合**: テキスト先頭に `{comment}\n` を追加
  - 例: `いい曲!\n曲名 / アーティスト #NowPlaying\nhttps://...`

## 6. oEmbed API に関する重要な注意

Spotify oEmbed API (`https://open.spotify.com/oembed?url={url}`) のレスポンスでは、`title` フィールドに **曲名のみ** が含まれる（例: "Shape of You"）。アーティスト名は含まれない。

一方、SpotifyのHTMLページの `<title>` タグには以下の形式で曲名とアーティスト名が含まれる:
- Track: `"Shape of You - song and lyrics by Ed Sheeran | Spotify"`
- Album: `"Discovery - Album by Daft Punk | Spotify"`

Pages Functions は Spotify Web API を優先し、縮退時は公式 oEmbed を呼ぶ。許可された場合のみ embed-parser と ogp-parser を先に試す。oEmbed モジュールがこの順序を管理する。API は `{ title: string, artist: string | null, thumbnailUrl: string | null }` を返し、フロントが元の URL を補う。

## 7. デザインシステム — Spotify Midnight

> ADR-0006 参照

### カラーパレット

| 用途 | ライトモード | ダークモード |
|---|---|---|
| 背景 | `gray-50` | `gray-950` |
| カード | `bg-white/80 backdrop-blur-xl` | `bg-white/5 backdrop-blur-xl` |
| ボーダー | `border-gray-200/50` | `border-white/10` |
| テキスト（主） | `gray-900` | `white` |
| テキスト（副） | `gray-500` | `white/60` |
| アクセント | `#1DB954`（spotify） | `#1DB954`（spotify） |

### コンポーネントスタイル規則

- **カード**: `rounded-2xl` + グラスモーフィズム + `shadow-lg` / `shadow-[0_8px_32px_rgba(0,0,0,0.3)]`
- **入力フィールド**: `rounded-xl` + `focus:ring-2 focus:ring-spotify/50 focus:border-spotify`
- **ボタン**: `rounded-full` + `active:scale-95` + `transition-all duration-200`
- **アイコン**: Lucide React（`size={16}`〜`size={20}`）

### アニメーション

- **カード出現**: `animate-slide-up`（slideUp 0.4s ease-out）
- **ローディング**: スケルトンUI（`animate-pulse`）
- **背景装飾**: グラデーションブロブ（Spotifyグリーンの半透明円 + `blur-3xl`）

## 8. インフラ構成

main への push で deploy.yml が dist と functions を Cloudflare Pages に一括配信する。public/_routes.json は /api/* に限定し、Service Worker も同経路をナビゲーション対象から除外する。ci.yml は lint、フロントと Functions の型検査、単体テスト、ビルドを実行する。contract-test.yml は毎週と手動で本番3種と oEmbed を検査し、失敗を Issue に記録する。

### 環境変数

- Pages Secrets に SPOTIFY_CLIENT_ID と SPOTIFY_CLIENT_SECRET を登録する。ENABLE_EMBED_FALLBACK は既定 OFF。
- フロントの VITE_API_BASE_URL は既定 /api。Contract Test の TUNECARD_API_BASE_URL は既定 https://tunecard.pages.dev。
- GitHub Secrets の CLOUDFLARE_API_TOKEN と CLOUDFLARE_ACCOUNT_ID を Pages デプロイに使用する。
