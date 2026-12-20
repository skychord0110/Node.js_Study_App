---
title: ECS で動かす：コンテナ化と運用の作法
chapter: 4
order: 4
minutes: 6
summary: Dockerfile、ヘルスチェック、graceful shutdown、ログ出力など ECS で Node.js を動かすときの実装ポイント
goals:
  - Node.js アプリの Dockerfile を読める
  - ヘルスチェックと graceful shutdown を実装できる
  - ECS でのログ・設定の渡し方がわかる
keyPoints:
  - マルチステージビルドで小さく安全なイメージにする
  - node を直接 CMD で起動し、SIGTERM を受け取れるようにする
  - SIGTERM で server.close し、処理中のリクエストを終えてから終了する
  - ログは標準出力に JSON で出す（転送はインフラ側）
  - 秘密情報はタスク定義の secrets から環境変数で受け取る
quiz:
  - question: ECS がタスクを停止するとき、コンテナ内の Node.js に最初に届くものは？
    choices: ["SIGKILL", "SIGTERM", "HTTP リクエスト", "何も届かない"]
    answer: 1
    explanation: まず SIGTERM が届き、stopTimeout（デフォルト30秒）経っても終わらなければ SIGKILL で強制終了されます。SIGTERM を受けたら新規受付を止め、処理中のリクエストを終えてから終了するのが graceful shutdown です。
  - question: Node.js アプリのログを CloudWatch Logs に送る一般的な方法は？
    choices:
      - アプリから CloudWatch API を直接呼ぶ
      - 標準出力（console.log）に出し、awslogs ログドライバーや FireLens で転送する
      - ファイルに書いて S3 に置く
      - ログは出さない
    answer: 1
    explanation: コンテナは標準出力にログを出すのが原則です。転送はインフラ側（ログドライバー）の役割にすると、アプリは環境に依存しません。
  - question: Dockerfile で CMD ["npm", "start"] より CMD ["node", "dist/server.js"] が推奨される主な理由は？
    choices:
      - 起動が速いだけ
      - npm を挟むと SIGTERM が Node.js プロセスに正しく届かないことがあるため
      - npm はコンテナで使えないため
      - 違いはない
    answer: 1
    explanation: npm がシグナルを中継しない場合があり、graceful shutdown が効かずに強制終了されることがあります。node を直接 PID 1 で動かすか、init（--init / tini）を使います。
---

## Dockerfile（マルチステージビルド）

```dockerfile
# ビルド用
FROM node:22-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev   # 開発用依存を削除

# 実行用（小さく・安全に）
FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
USER node                                    # root で動かさない
EXPOSE 3000
CMD ["node", "dist/server.js"]
```

## ヘルスチェック

```ts
app.get("/health", (_req, res) => res.send("ok"));
```

ALB のターゲットグループのヘルスチェックパスに指定します。DB 接続まで確認する「深い」チェックにすると、DB 障害時に全タスクが入れ替えられ続けることがあるので、まずは浅いチェックが無難です。

## graceful shutdown

```ts
const server = app.listen(Number(process.env.PORT ?? 3000));

process.on("SIGTERM", () => {
  console.log("SIGTERM received, shutting down");
  server.close(() => {          // 新規接続を止め、処理中のリクエストが終わるのを待つ
    // DB 接続などを閉じる
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 25_000).unref(); // stopTimeout より前に必ず終わる
});
```

デプロイ（ローリング更新）のたびにタスクは停止されます。これが無いと、デプロイ中にリクエストが 502 で失敗します。

## ログは標準出力に JSON で

```ts
console.log(JSON.stringify({ level: "info", msg: "order created", orderId, userId }));
```

CloudWatch Logs Insights で `filter level = "error"` のように検索できます（5-5 で詳しく）。

## 設定はタスク定義から

- 普通の設定：`environment`
- 秘密情報：`secrets`（Secrets Manager / SSM パラメータを参照。コンテナ起動時に環境変数として注入）
- 1プロセスで多数のリクエストを処理するので、**グローバル変数にリクエストごとの値を入れない**
