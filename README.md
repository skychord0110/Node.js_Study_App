# Node.js 通勤ラーニング

Lambda / ECS で動く Node.js アプリを「読める・設計できる・書ける」ようになるための、スマホ向け学習アプリ（PWA）です。
**運用費ゼロ**（GitHub Pages + GitHub Actions のみ。AWS は使いません）。

## 機能

- 全8章・38レッスン（1レッスン約5〜8分）。プログラミングの文法から順に、実務レベルまで進める
  - STEP1 読める：1章 JavaScript の文法 → 2章 TypeScript とモジュール → 3章 Node.js と非同期処理
  - STEP2 書ける：4章 Web API（Express / ECS）→ 5章 Lambda → 6章 データ（DynamoDB / RDB・冪等性）
  - STEP3 作れる・直せる：7章 実務コードを読む → 8章 設計・テスト・改修
- 各レッスンに「身につくこと」「背景」「文法の解説」「覚えておくこと」「確認クイズ」
- 定着のしくみ：順番どおりの解放、習得度（✅ / 🟡）、間違えた問題の間隔反復、章末テスト（80%で 🏅）
- 間違えた問題の復習（間隔反復：翌日 → 3日後 → 7日後 → 14日後）
- 連続学習日数・進捗表示（端末内の localStorage に保存）
- オフライン対応（一度開けば電車の圏外でも読める）
- 毎日 **8:10 / 18:10（JST）** の学習リマインダー通知（Web Push）

## 構成（すべて無料）

```
スマホ（PWA） ◀── GitHub Pages（Next.js の静的出力）
     ▲
     │ Web Push（Apple / Google のプッシュサービス経由）
     │
GitHub Actions（cron: 8:10 / 18:10 JST）── notify/send-reminder.ts（Node.js）
                    └ Secrets: VAPID 秘密鍵・購読情報
```

サーバーもデータベースも持ちません。通知の購読情報は、アプリの設定画面に表示される JSON を GitHub の Secret に貼り付けて保存します（個人利用向けの割り切り）。

```
web/                         フロント（Next.js 16 / React 19 / 静的エクスポート）
  content/chapters.yml       章の定義（タイトル・到達目標）
  content/lessons/*.md       教材（<章>-<番号>-<名前>.md、frontmatter にクイズ）← レッスン追加はここ
  lib/progress.ts            進捗・連続日数・間隔反復のロジック（テストあり）
  lib/push.ts                Web Push 購読（ブラウザ側）
  scripts/generate-sw.mjs    ビルド後に Service Worker を生成（オフライン + 通知受信）
notify/                      通知送信スクリプト（GitHub Actions から実行）
.github/workflows/           deploy（Pages 公開）/ reminder（通知）/ ci（PR のテスト）
examples/aws-lambda/         参考：AWS（Lambda + CDK）で同じ通知を作る場合の実装。デプロイ不要
```

## セットアップ（初回のみ・約10分）

### 1. リポジトリを GitHub に置く

GitHub Pages を無料で使うには **公開（public）リポジトリ** にします。コードは公開されますが、鍵や購読情報は Secret に入るので公開されません。

### 2. VAPID 鍵を作る（手元の PC で1回だけ）

```bash
cd notify && npm install
npx web-push generate-vapid-keys
```

GitHub のリポジトリ → Settings → Secrets and variables → Actions に登録します。

| 種類 | 名前 | 値 |
|---|---|---|
| Variables | `VAPID_PUBLIC_KEY` | Public Key |
| Secrets | `VAPID_PRIVATE_KEY` | Private Key |
| Secrets | `VAPID_SUBJECT` | `mailto:自分のメールアドレス`（プッシュサービスからの連絡先） |

### 3. GitHub Pages を有効にする

Settings → Pages → Source を **GitHub Actions** にします。main に push すると自動で公開されます（`https://<ユーザー名>.github.io/<リポジトリ名>/`）。

### 4. スマホで通知をオンにする

- **iPhone**：Safari で開く → 共有 →「ホーム画面に追加」→ **ホーム画面のアイコンから開いて** 設定タブで通知をオン（iOS 16.4 以降。Safari のタブのままでは通知を有効にできません）
- **Android**：Chrome で開く →「アプリをインストール」→ 設定タブで通知をオン

オンにすると購読情報（JSON）が表示されるので、コピーして Secret **`PUSH_SUBSCRIPTIONS`** に貼り付けます。複数端末なら `[ {...}, {...} ]` の配列にします。

### 5. テスト送信

Actions → Study reminder → Run workflow で、すぐに通知を送れます。

## 無料構成の注意点

- **通知が数分〜数十分遅れることがある**：GitHub Actions の定期実行は混雑時に遅れます。時刻ぴったりは保証されません
- **60日間リポジトリに更新がないと定期実行が自動停止**します（公開リポジトリの仕様）。止まったら Actions 画面から再開できます
- 通知を解除・再登録したり、アプリを削除したりすると購読情報が変わるので、Secret を貼り直す必要があります（無効になったらジョブが失敗し、GitHub からメールが届きます）
- 進捗は端末内保存なので、機種変更や端末間では引き継がれません

## ローカルで動かす

```bash
cd web && npm install
npm run dev        # http://localhost:3000
npm test
```

## このコードで学べること

| 学ぶこと | 見るファイル |
|---|---|
| 外部入力のバリデーション、Promise.allSettled、エラー処理 | `notify/reminder.ts` |
| Node.js で TypeScript を直接実行（型の除去）、環境変数 | `notify/send-reminder.ts` |
| モックを使ったユニットテスト | `notify/reminder.test.ts`, `web/lib/*.test.ts` |
| 純粋関数に分けたロジック | `web/lib/progress.ts` |
| Lambda ハンドラ、SDK v3、DynamoDB、CDK（参考実装） | `examples/aws-lambda/` |

## レッスンの追加

`web/content/lessons/` に `<章>-<番号>-<名前>.md`（例 `3-5-auth.md`）を追加し、frontmatter の `chapter` / `order` をファイル名と合わせます。frontmatter の書式は既存ファイルを参照してください（`npm test` で書式チェックされます）。
