# TuneCard

Spotifyで聴いている曲をX（旧Twitter）にシェアするためのWebアプリ（PWA）。

曲名・アーティスト名を含む整形テキストを生成し、ワンタップでコピーまたはXの投稿画面に遷移できます。

## 機能

- Spotify URLを貼り付けるだけで楽曲情報を取得
- 整形テキストの自動生成（`曲名 / アーティスト名 #NowPlaying`）
- クリップボードへのコピー
- Xの投稿画面への直接遷移
- コメントの追加（任意）
- PWA対応（ホーム画面に追加可能）

## 開発

### セットアップ

```bash
npm install
```

### 開発サーバー

```bash
npm run dev         # Vite 単体（UI開発）
npm run dev:pages   # ビルドして同一オリジンのAPI込みで起動
```

### テスト

```bash
npm run test          # 単発実行
npm run test:watch    # ウォッチモード
```

### ビルド

```bash
npm run build
npx vite preview       # ビルド結果のプレビュー
```

### コード品質

```bash
npm run lint          # ESLint
npm run typecheck     # TypeScript型チェック
npm run format        # Prettier
```

## 技術スタック

- TypeScript + React + Vite
- Tailwind CSS v4
- Vitest
- vite-plugin-pwa
- Cloudflare Pages + Pages Functions

## デプロイ

main への push で GitHub Actions が画面と API をまとめて配信する。GitHub Secrets に Pages デプロイ用の `CLOUDFLARE_API_TOKEN` と `CLOUDFLARE_ACCOUNT_ID` を設定する。

### Spotify Web API の設定

Cloudflare の Workers & Pages で tunecard の Settings → Variables and Secrets を開き、Production と信頼できる Preview に `SPOTIFY_CLIENT_ID` と `SPOTIFY_CLIENT_SECRET` を Secret として登録する。ローカルでは同じ名前をルートの `.dev.vars` に設定して `npm run dev:pages` を実行する。設定がない場合は公式 oEmbed が曲名を返し、共有文のアーティスト名は省略される。

`VITE_API_BASE_URL` の既定値は `/api`。末尾のスラッシュは取り除く。公開 HTML を取得する `ENABLE_EMBED_FALLBACK` は規約上の許諾確認まで未設定のまま運用する。詳細は [ADR-0008](docs/adr/0008-pages-functions-and-fallback-resilience.md) を参照。

### 手動デプロイ

```bash
npm run build
npx wrangler pages deploy dist --project-name=tunecard
```

### CI と動作確認

- CI は lint、フロントと Functions の型検査、単体テスト、ビルドを実行する。
- Pages の `/api/track?id=6E4vhLRYh1pBK9woMCPHTj` で HTTP 200、非空の artist、`X-TuneCard-Source: web-api` を確認する。スマホで画像付き共有を試す。
- Contract Tests は毎週月曜 9:00 UTC と手動起動で本番3経路と Spotify oEmbed を確認し、失敗時に Issue を作る。ローカルでは `npm run test:contract` で実行する。Preview を調べるときは `TUNECARD_API_BASE_URL` にそのオリジンを指定する。

## アーキテクチャ

詳細は [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) を参照。

- **Provider抽象化パターン**: WebApiProvider 経由の取得と Functions 内での縮退
- **Contract Tests**: 週次CIでSpotify APIの変更を早期検知
- **設計判断記録**: [docs/adr/](docs/adr/) にADR（Architecture Decision Records）として記録

## ドキュメント

| ドキュメント | 内容 |
|------------|------|
| [docs/PRD.md](docs/PRD.md) | プロダクト要件定義 |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | 技術アーキテクチャ |
| [docs/ROADMAP.md](docs/ROADMAP.md) | 開発ロードマップ |
| [docs/adr/](docs/adr/) | 設計判断記録（ADR） |
| [CHANGELOG.md](CHANGELOG.md) | 変更履歴 |
| [SECURITY.md](SECURITY.md) | セキュリティポリシー |

## ライセンス

MIT
