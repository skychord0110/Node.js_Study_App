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

## 詳しく解説

### 要点：Lambda の実行環境のライフサイクル

Lambda は呼ばれるたびにゼロから起動するわけではありません。一度作った **実行環境（小さなコンテナのようなもの）を使い回します**。

| 段階 | 起きること | 実行されるコード |
|---|---|---|
| INIT（初回だけ） | 実行環境を作り、Node.js を起動し、ファイルを読み込む | ハンドラの **外**（import、クライアント作成） |
| INVOKE（毎回） | イベントを渡してハンドラを呼ぶ | ハンドラの **中** |
| 待機 | 次の呼び出しが来るまで環境を凍結して保持 | なし |
| SHUTDOWN | しばらく呼ばれないと環境が破棄される | |

INIT が走る呼び出しを **コールドスタート**、既存の環境を使い回す呼び出しを **ウォームスタート** と呼びます。同時に2件来ると、実行環境は2つ作られます（1つの環境は同時に1件しか処理しません）。

### コードの処理を追う：外と中の実行回数

```ts
console.log("init");
const ddb = new DynamoDBClient({});
let count = 0;

export const handler = async () => {
  count++;
  console.log(`invoke ${count}`);
  return { statusCode: 200, body: String(count) };
};
```

同じ実行環境に3回続けて呼び出しが来たとき：

| 呼び出し | ログ | 返る body |
|---|---|---|
| 1回目（コールド） | `init` → `invoke 1` | `"1"` |
| 2回目（ウォーム） | `invoke 2` | `"2"` |
| 3回目（ウォーム） | `invoke 3` | `"3"` |

1〜3行目は最初の1回しか実行されず、`count` の値は呼び出しをまたいで残ります。これが「クライアントは外で作る」理由で、接続や認証の準備が2回目以降は不要になります。逆に、**リクエストごとの値を外の変数に入れると、次の呼び出しに混ざる** ので注意します。なお実行環境はいつ破棄されるかわからないので、外の変数を「保存場所」として当てにしてはいけません。

### コードの処理を追う：API Gateway のイベントから値を取り出す

`POST /items/42?q=red`、ボディ `{"name":"pen"}` のとき：

```ts
const method = event.requestContext.http.method;
const id = event.pathParameters?.id;
const q = event.queryStringParameters?.q;
const body = JSON.parse(event.body ?? "{}");
```

| 行 | 取り出すもの | 値 |
|---|---|---|
| 1 | HTTP メソッド | `"POST"` |
| 2 | パスの `{id}` | `"42"`（文字列） |
| 3 | クエリ | `"red"`。クエリが1つも無いと `queryStringParameters` 自体が undefined なので `?.` が必要 |
| 4 | ボディ | **文字列で届く** ので parse する。ボディ無しなら `"{}"` を使う |

Express の `req.params` / `req.query` / `req.body` と役割は同じで、置き場所の名前が違うだけです。

### 要点：返り値の形

```ts
return {
  statusCode: 201,
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ id: "o-1" }),
};
```

`body` は **文字列** でなければなりません。オブジェクトを直接入れると API Gateway がうまく返せず、500 になります。また、ハンドラ内で例外を投げて誰も catch しないと、API Gateway は 500（Internal Server Error）を返し、Lambda の `Errors` メトリクスが増えます。
