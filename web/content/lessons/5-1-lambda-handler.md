---
title: Lambda ハンドラの構造とコールドスタート
chapter: 5
order: 1
minutes: 6
summary: ハンドラの外と中で何を書くべきか、API Gateway イベントの扱い方を理解する
goals:
  - Lambda ハンドラの基本形を書ける
  - ハンドラの外と中に書くべきものを区別できる
  - API Gateway イベントから値を取り出しレスポンスを返せる
keyPoints:
  - "export const handler = async (event) => { ... } が基本形"
  - クライアント生成・設定読み込みはハンドラの外（コールドスタート時に1回）
  - リクエストごとの状態をハンドラの外に置かない
  - event.body は文字列。JSON.parse は失敗に備える
  - 返り値は statusCode と文字列の body
quiz:
  - question: DynamoDB クライアントの生成はどこに書くべき？
    choices:
      - handler 関数の中（毎回生成）
      - handler 関数の外（モジュールのトップレベル）
      - どちらでも性能は同じ
      - 環境変数に入れる
    answer: 1
    explanation: handler の外のコードはコールドスタート時に1回だけ実行され、同じ実行環境の後続リクエストで再利用されます。接続の再利用で速くなります。
  - question: API Gateway（HTTP API）経由の Lambda で、POST されたJSONを取り出す正しい方法は？
    choices:
      - "event.body.name"
      - "JSON.parse(event.body ?? \"{}\").name"
      - "event.json().name"
      - "event.params.name"
    answer: 1
    explanation: event.body は文字列です。JSON.parse が必要です。body が無いことや、不正な JSON の場合もあるので、実務では try/catch や入力チェックも書きます。
  - question: handler の外に let count = 0 を置き、handler 内で count++ して返した。連続で呼ぶと？
    choices:
      - 必ず毎回 1
      - 同じ実行環境が再利用されると 2, 3... と増えることがある
      - 必ず 1, 2, 3... と増える
      - エラーになる
    answer: 1
    explanation: 実行環境は再利用されることもあれば、新しく作られることもあります。グローバル変数にリクエストごとの状態を入れると予測できない挙動になります。キャッシュ用途以外では使わないのが原則です。
---

## 最小のハンドラ

```ts
import type { APIGatewayProxyHandlerV2 } from "aws-lambda";

export const handler: APIGatewayProxyHandlerV2 = async (event) => {
  return { statusCode: 200, body: JSON.stringify({ ok: true }) };
};
```

ランタイムは `index.handler` のように「ファイル名.エクスポート名」を見て呼び出します。

## ハンドラの外と中

```ts
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";

// ① 外：コールドスタート時に1回だけ実行。クライアントや設定値の読み込み
const ddb = new DynamoDBClient({});
const TABLE = process.env.TABLE_NAME!;

export const handler = async (event) => {
  // ② 中：リクエストごとに実行
};
```

インフラ視点で言うと、**①の処理時間がコールドスタートの時間に加算されます**。重いライブラリの import や Secrets Manager からの取得もここで起こります。

## API Gateway イベントの読み方

```ts
export const handler: APIGatewayProxyHandlerV2 = async (event) => {
  const method = event.requestContext.http.method;   // "POST"
  const id = event.pathParameters?.id;              // /items/{id}
  const q = event.queryStringParameters?.q;         // ?q=...
  let body: unknown;
  try {
    body = JSON.parse(event.body ?? "{}");
  } catch {
    return { statusCode: 400, body: "invalid json" };
  }
  // ...
};
```

## 返り値

`statusCode`、`headers`、`body`（文字列）を返します。オブジェクトをそのまま `body` にせず、`JSON.stringify` します。

## このアプリでも使っています

このリポジトリの `examples/aws-lambda/lambda/api.ts`（AWS で動かす場合の参考実装）が、まさにこの形です。ぜひ読んでみてください。
