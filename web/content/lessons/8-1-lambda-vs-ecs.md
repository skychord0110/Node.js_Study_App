---
title: 設計演習：Lambda と ECS どちらにする？
chapter: 8
order: 1
minutes: 6
summary: 要件から実行基盤を選び、Node.jsのコード構成をどう変えるかを考える
goals:
  - 要件から Lambda と ECS を選ぶ判断軸を説明できる
  - Lambda と ECS でコードの書き方がどう変わるかわかる
  - 業務ロジックを実行基盤から切り離す設計がわかる
keyPoints:
  - 15分を超える処理は Lambda に載らない
  - 散発的・急増するアクセスは Lambda、常時一定以上は ECS が得意
  - ECS は1プロセスで多数のリクエストを処理する
  - 業務ロジックはハンドラ / Express から切り離すと両方で使える
  - 判断は 実行時間・アクセスパターン・コスト・接続形態 で考える
quiz:
  - question: 「毎朝1回、外部APIから1万件を取得して集計（所要20〜40分）」に適した基盤は？
    choices:
      - Lambda（タイムアウトを最大にする）
      - ECS（Fargate）タスクを EventBridge Scheduler で起動
      - API Gateway + Lambda
      - CloudFront Functions
    answer: 1
    explanation: Lambda の最大実行時間は15分です。長時間のバッチは Fargate のタスクとしてスケジュール起動するのが定石です。Step Functions で処理を分割して Lambda に載せる設計もあります。
  - question: 「平常時はほぼアクセスなし、キャンペーン時に急増する問い合わせAPI」に適した基盤は？
    choices:
      - 常時2タスクの ECS サービス
      - API Gateway + Lambda
      - EC2 1台
      - ECS タスクを手動起動
    answer: 1
    explanation: リクエスト課金で待機コストがほぼゼロ、急増時も自動でスケールする Lambda が合います。ただし同時実行数の上限と、DB 接続数（RDS なら RDS Proxy）には注意します。
  - question: Express アプリを ECS で動かすとき、Lambda との違いとして正しいものは？
    choices:
      - リクエストごとにプロセスが起動する
      - 1つのプロセスが多数のリクエストを同時に処理するため、グローバル変数にリクエスト固有の値を入れると混ざる
      - コールドスタートが毎回発生する
      - async/await が使えない
    answer: 1
    explanation: ECS 上の Node.js プロセスはイベントループで多数のリクエストを並行して処理します。リクエスト固有の値は引数や req オブジェクトで受け渡します。SIGTERM を受けたら処理中のリクエストを終えてから止める graceful shutdown も必要です。
---

## 判断の軸

| 観点 | Lambda | ECS (Fargate) |
|---|---|---|
| 実行時間 | 最大15分 | 制限なし |
| アクセスパターン | 散発的・急増 | 常時一定以上 |
| 課金 | リクエスト数 × 実行時間 | 起動時間（待機中も） |
| 同時処理 | 1環境1リクエスト | 1プロセスで多数 |
| 起動 | コールドスタートあり | 常駐 |
| WebSocket・常時接続 | 不向き | 得意 |

## コードの書き方も変わる

**Lambda**

```ts
export const handler = async (event) => { /* 1リクエスト分の処理 */ };
```

**ECS（Express）**

```ts
import express from "express";
const app = express();
app.use(express.json());

app.get("/health", (_req, res) => res.send("ok")); // ALB のヘルスチェック用

app.post("/orders", async (req, res, next) => {
  try {
    const order = await createOrder(req.body);
    res.status(201).json(order);
  } catch (e) {
    next(e);
  }
});

const server = app.listen(3000);
process.on("SIGTERM", () => server.close(() => process.exit(0))); // タスク停止時
```

## 共通化のコツ

業務ロジック（`createOrder`）をハンドラや Express から切り離しておくと、Lambda でも ECS でも同じコードを使え、テストもしやすくなります。

```
src/
  domain/createOrder.ts   ← 業務ロジック（AWS も HTTP も知らない）
  lambda/handler.ts       ← event を受けて domain を呼ぶだけ
  ecs/server.ts           ← req を受けて domain を呼ぶだけ
```

## 演習

あなたの案件のアプリはどちらで動いていますか？ その理由を、上の表の観点で説明できるか考えてみてください。

## 詳しく解説

### 要点：コストの考え方を数字で見る

課金の仕組みが違うため、**アクセスの多さ** によって有利な方が入れ替わります。

| アクセスの状況 | Lambda | ECS (Fargate) |
|---|---|---|
| 1日数百件、夜間ゼロ | 実行した分だけ。ほぼ無料枠に収まる | 最低1タスクが24時間動き続けるので、その時間分かかる |
| 1秒に数百件が常に来る | 実行回数 × 時間が積み上がり割高になりやすい | 数タスクで捌けるなら定額に近く割安 |

正確な金額は料金表とリクエストの処理時間で計算しますが、「待機時間にもお金がかかるのは ECS」「呼ばれた分だけかかるのは Lambda」という性質が判断の出発点です。

### 要点：同時処理の違いがコードに与える影響

| | Lambda | ECS |
|---|---|---|
| 1つの実行環境が同時に処理する数 | 1件 | 多数 |
| ハンドラ外の変数 | 同じ環境の **次の** 呼び出しに引き継がれる | **同時に動く** 他のリクエストと共有される |
| DB 接続のプール | 1〜2本で十分 | 同時処理数に合わせて10本程度 |
| CPU を長く使う処理 | その呼び出しだけが遅くなる | 同じプロセスの **全リクエスト** が待たされる |

最後の行は Node.js がシングルスレッドで動くことによるものです（3-3 イベントループ）。ECS で重い計算（大きな JSON の加工、画像処理など）をすると、その間は他のリクエストに応答できず、ヘルスチェックまで失敗することがあります。

### コードの処理を追う：同じ業務ロジックを2つの入口から使う

```ts
// domain/createOrder.ts
export async function createOrder(input: { itemId: string; quantity: number }) {
  return { id: crypto.randomUUID(), ...input };
}

// lambda/handler.ts
export const handler = async (event: APIGatewayProxyEventV2) => {
  const order = await createOrder(JSON.parse(event.body ?? "{}"));
  return { statusCode: 201, body: JSON.stringify(order) };
};

// ecs/server.ts
app.post("/orders", async (req, res) => {
  const order = await createOrder(req.body);
  res.status(201).json(order);
});
```

| 部分 | Lambda | ECS | 共通 |
|---|---|---|---|
| 入力の取り出し | `event.body` を parse（8行目） | `req.body`（express.json が parse 済み、14行目） | |
| 処理本体 | | | `createOrder`（2〜4行目） |
| 応答の形 | `{ statusCode, body }` を return | `res.status().json()` を呼ぶ | |

入口が **変換だけ** を担当していれば、Lambda から ECS への移行（あるいはその逆）は入口ファイルを書き換えるだけで済み、業務ロジックのテストも1回書けば両方に効きます。

### 要点：迷ったときの目安

| 状況 | まず検討するもの |
|---|---|
| イベント駆動（S3 / SQS / スケジュール）、処理が短い | Lambda |
| 一般的な Web API でアクセスが少ない・波がある | Lambda + API Gateway |
| 15分を超える処理、常時接続、常に高負荷 | ECS |
| 既存のコンテナ化されたアプリ、特定のミドルウェアが必要 | ECS |
