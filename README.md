# Node.js 通勤ラーニング

Lambda / ECS で動く Node.js アプリを「読める・設計できる・書ける」ようになるための、スマホ向け学習アプリ（PWA）です。
アプリ自体が Node.js / TypeScript + AWS（CDK）で作られているので、**このリポジトリのコードそのものが教材**になります。

## 機能

- 1レッスン約5分の短い単元（全8レッスン）＋確認クイズ
  - JS/TS基礎 → Node.jsの核心 → 実務パターン → コードを読む → 設計演習
- 間違えた問題の復習（間隔反復：翌日 → 3日後 → 7日後 → 14日後）
- 連続学習日数・進捗表示（端末内の localStorage に保存）
- オフライン対応（一度開けば電車の圏外でも読める）
- 毎日 **8:10 / 18:10（JST）** の学習リマインダー通知（Web Push）

## 構成

```
            ┌──────────── CloudFront ────────────┐
スマホ ───▶ │  /*      → S3（Next.js の静的出力） │
 (PWA)      │  /api/*  → API Gateway (HTTP API)  │──▶ Lambda (api.ts) ──▶ DynamoDB（購読情報）
            └────────────────────────────────────┘                        ▲
                                                                          │
EventBridge Scheduler（8:10 / 18:10 Asia/Tokyo）──▶ Lambda (send-reminder.ts) ──▶ Web Push ──▶ スマホ
                                                       VAPID 鍵は Secrets Manager
```

```
web/                         フロント（Next.js 16 / React 19 / 静的エクスポート）
  content/lessons/*.md       教材（Markdown + frontmatter にクイズ）← レッスン追加はここ
  lib/progress.ts            進捗・連続日数・間隔反復のロジック（テストあり）
  lib/push.ts                Web Push 購読（ブラウザ側）
  scripts/generate-sw.mjs    ビルド後に Service Worker を生成（オフライン + 通知受信）
infra/                       インフラ（AWS CDK v2 / TypeScript）
  lib/learning-app-stack.ts  スタック定義
  lambda/api.ts              購読 API の Lambda
  lambda/send-reminder.ts    通知送信 Lambda
  test/                      Lambda のユニットテスト・CDK のテスト
```

## ローカルで動かす

```bash
cd web
npm install
npm run dev        # http://localhost:3000 （通知以外の機能を確認できる）
npm test           # 進捗ロジックと教材ファイルのテスト
```

## AWS へのデプロイ

前提：Node.js 22 以上、AWS CLI の認証済みプロファイル、`cdk bootstrap` 済み（東京リージョン想定）。

```bash
# 1. VAPID 鍵（Web Push 用の鍵ペア）を作って Secrets Manager に保存（初回のみ）
cd infra && npm install
npx web-push generate-vapid-keys --json > /tmp/vapid.json
node -e 'const k=require("/tmp/vapid.json");console.log(JSON.stringify({...k,subject:"mailto:you@example.com"}))' > /tmp/vapid-secret.json
aws secretsmanager create-secret --name nodejs-learning-app/vapid \
  --secret-string file:///tmp/vapid-secret.json --region ap-northeast-1
rm /tmp/vapid.json /tmp/vapid-secret.json

# 2. フロントをビルド
cd ../web && npm install && npm run build

# 3. デプロイ（出力された SiteUrl をスマホで開く）
cd ../infra && npx cdk diff && npx cdk deploy
```

`subject` の mailto はプッシュサービス（Apple / Google）が問題時に連絡する先です。自分のアドレスにしてください。

通知のテスト送信：

```bash
aws lambda invoke --function-name <SendReminderFunctionName の出力値> \
  --payload '{"slot":"morning"}' --cli-binary-format raw-in-base64-out /dev/stdout
```

### 月額コストの目安（個人利用）

CloudFront・S3・Lambda・API Gateway・DynamoDB・Scheduler はほぼ無料枠内です。Secrets Manager が 1 シークレット $0.40/月かかります。

## スマホでの使い方

- **iPhone**：Safari で開く → 共有 →「ホーム画面に追加」→ **ホーム画面のアイコンから開いて** 設定タブで通知をオン（iOS 16.4 以降。Safari のタブのままでは通知を有効にできません）
- **Android**：Chrome で開く →「アプリをインストール」→ 設定タブで通知をオン

## このコードで学べること（教材との対応）

| 学ぶこと | 見るファイル |
|---|---|
| Lambda ハンドラ、入力バリデーション、エラー処理 | `infra/lambda/api.ts` |
| ハンドラ外での初期化・キャッシュ（コールドスタート対策） | `infra/lambda/shared/vapid.ts` |
| SDK v3 / DynamoDB DocumentClient / Scan のページング | `infra/lambda/send-reminder.ts` |
| async/await、同時実行数の制限、async generator | `infra/lambda/send-reminder.ts` |
| aws-sdk-client-mock を使った Lambda のテスト | `infra/test/*.test.ts` |
| CDK（NodejsFunction の esbuild バンドル、OAC、Scheduler） | `infra/lib/learning-app-stack.ts` |
| 純粋関数に分けたロジックとユニットテスト | `web/lib/progress.ts` |

## レッスンの追加

`web/content/lessons/` に `NN-slug.md` を追加します。frontmatter の書式は既存ファイルを参照してください（`npm test` で書式チェックされます）。

## 今後の拡張案

- Cognito + DynamoDB で進捗を端末間同期
- ECS（Fargate）+ Express の演習用サンプル API
- 未学習の日だけ夕方の通知を送る（進捗のサーバー同期後）
