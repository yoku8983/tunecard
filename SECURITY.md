# Security Policy

## Reporting Vulnerabilities

セキュリティに関する問題を見つけた場合は、GitHub Issues ではなく [Private vulnerability reporting](https://docs.github.com/en/code-security/security-advisories/guidance-on-reporting-and-writing-information-about-vulnerabilities/privately-reporting-a-security-vulnerability) を使用してください。

リポジトリの「Security」タブ → 「Report a vulnerability」から非公開で報告できます。

## セキュリティ上の考慮事項

### APIキー・シークレット

- Spotify Client ID / Client Secret はCloudflare Pages の環境別 Secretsに格納し、フロントエンドに露出させない
- `.env` ファイルはリポジトリにコミットしない（`.gitignore` に含まれている）
- GitHub Actions のシークレット（`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`）はリポジトリ設定で管理

### 同一オリジン保護

- Pages Functions は Origin 不一致、Sec-Fetch-Site の cross-site / same-site を拒否し、CORS 許可ヘッダーを付けない。IP ごとに30回/60秒の簡易制限を適用する。
- 画像は許可 CDN、HTTPS、リダイレクト禁止、上流200、MIME と署名一致、5 MiB以内を要求する。詳細は [ADR-0008](docs/adr/0008-pages-functions-and-fallback-resilience.md) を参照。

### 入力バリデーション

- ユーザー入力（URL）は `parseSpotifyUrl()` で厳密にバリデーション。Spotify URLのみ受け付ける
- コメント入力はテキストとしてのみ使用し、HTMLとしてレンダリングしない（XSS防止）

### 依存関係

- `npm audit` で定期的に脆弱性チェック
- Dependabotによる自動更新の検討
