# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/).

## [Unreleased]

### Fixed

- #29 独立 API のドメイン変更でアーティスト名と画像共有が失われる問題を、同一オリジンの Pages Functions へ移行して修正。

### Added

- Web API の再認証と429停止、公式 oEmbed 縮退、既定無効の Embed / OGP、完全な取得結果のエッジキャッシュ。
- 画像形式・容量の検証、同一オリジン防御、IP 制限、本番3経路の週次 Contract Tests。

### Changed

- CI の型検査と Pages デプロイを統合し、監視用の収集設定と Issue 起票権限を修正。PWA のナビゲーションから API を除外。

### Removed

- 独立 Worker のコードと VITE_WORKER_URL のビルド時注入。

## [1.1.0] - 2026-06-26

### Added

- Spotify Web APIによるアーティスト名取得（Cloudflare Workers + Client Credentials Flow）
- Provider抽象化パターンにWebApiProviderを追加（Worker未設定時はoEmbedにフォールバック）
- Cloudflare Workers デプロイの自動化（GitHub Actions）

### Changed

- CI に Worker 側の typecheck を追加
- デプロイワークフローにフロントビルド時の `VITE_WORKER_URL` 注入を追加

## [1.0.0] - 2026-06-25

### Added

- Spotify URL貼り付けで楽曲情報を取得し、整形テキストを生成
- クリップボードへのコピー機能
- Xの投稿画面への直接遷移（Web Intent）
- コメント入力機能（任意）
- PWA対応（ホーム画面追加、Service Worker）
- Provider抽象化パターン（フォールバックチェーン）
- Contract Tests（週次CIでSpotify API仕様変更を検知）
- CI/CD（GitHub Actions → Cloudflare Pages）

### Known Issues

- ~~アーティスト名が取得できない（oEmbed API制約）~~ → v1.1.0 で解決
