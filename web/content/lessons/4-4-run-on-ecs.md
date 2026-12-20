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

## 詳しく解説

### コードの処理を追う：マルチステージビルド

```dockerfile
FROM node:22-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
USER node
CMD ["node", "dist/server.js"]
```

| 行 | 処理 | ねらい |
|---|---|---|
| 1 | ビルド用のイメージを `build` という名前で始める | |
| 3〜4 | **package.json だけ先に** コピーして依存をインストール | ソースだけ変えたときは、このレイヤーのキャッシュが再利用され速い |
| 5〜6 | ソースをコピーして TypeScript を JS に変換し、開発用依存を削除 | |
| 8 | 新しいまっさらなイメージを始める | ビルド用の道具やソースは持ち込まない |
| 11〜12 | 実行に必要な node_modules と dist **だけ** をコピー | イメージが小さく、攻撃面も減る |
| 13 | root ではなく node ユーザーで動かす | 乗っ取られたときの被害を抑える |
| 14 | コンテナ起動時のコマンド | `npm start` ではなく node を直接起動（後述） |

### 要点：なぜ `CMD ["node", ...]` で直接起動するのか

ECS がタスクを止めるとき、コンテナの **PID 1 のプロセス** に SIGTERM を送ります。`npm start` 経由だと PID 1 は npm になり、SIGTERM が Node.js に正しく伝わらないことがあります。その結果、graceful shutdown が動かず、stopTimeout（既定 30 秒）後に強制終了（SIGKILL）されます。

### コードの処理を追う：graceful shutdown の時間の流れ

```ts
const server = app.listen(3000);

process.on("SIGTERM", () => {
  server.close(() => {
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 25_000).unref();
});
```

| 時刻 | 起きること | 対応する行 |
|---|---|---|
| 0秒 | デプロイで ECS が古いタスクに SIGTERM を送る。ALB も登録解除を始める | 3 |
| 0秒 | 新しい接続の受付をやめる。処理中のリクエストはそのまま続行 | 4 |
| 数秒 | 処理中のリクエストがすべて返し終わる | 4 のコールバック |
| 数秒 | 正常終了（終了コード 0） | 5 |
| 25秒 | 終わらない処理があっても自分から終了する保険 | 7 |
| 30秒 | （ここまで来たら）ECS が SIGKILL で強制終了 | |

7行目の `.unref()` は「このタイマーだけが残っているならプロセスを終わらせてよい」という指定で、正常終了の邪魔をしないためのものです。

### 要点：1プロセスで多数のリクエストを処理するということ

Lambda は1つの実行環境が同時に1件のリクエストしか処理しませんが、ECS の Node.js は **1プロセスで同時に何十件も** 処理します。

```ts
let currentUser: string; // NG: 全リクエストで共有される
app.use((req, res, next) => {
  currentUser = req.get("X-User-Id")!;
  next();
});
```

リクエストAが DB を待っている間にリクエストBが来ると、`currentUser` がBの値に上書きされ、Aの処理がBのユーザーで動いてしまいます。リクエストごとの値は `req` や関数の引数で受け渡すのが原則です。
