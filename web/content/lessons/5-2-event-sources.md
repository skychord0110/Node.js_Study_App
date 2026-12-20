---
title: Lambda のイベントソースを読み分ける
chapter: 5
order: 2
minutes: 6
summary: API Gateway・SQS・S3・EventBridge それぞれの event の形と、SQS の部分失敗レスポンス
goals:
  - トリガーごとの event の形を読み分けられる
  - 同期・非同期・ポーリングの呼び出し方式の違いがわかる
  - SQS の部分失敗レスポンスを実装できる
keyPoints:
  - event の型（@types/aws-lambda）を見ればトリガーがわかる
  - S3 / SQS / SNS は event.Records の配列で届く
  - 非同期呼び出しは失敗時に最大2回再試行される
  - SQS は batchItemFailures で失敗したものだけ再処理できる
  - 重複して届く前提で冪等に作る
quiz:
  - question: SQS トリガーの Lambda で、10件中1件だけ処理に失敗した。何も工夫しないと？
    choices:
      - 失敗した1件だけが再処理される
      - 例外を投げると10件すべてが再処理される（成功した9件も重複処理される）
      - 失敗した1件は自動で削除される
      - Lambda が停止する
    answer: 1
    explanation: バッチ全体が失敗扱いになり、全メッセージが再び見えるようになります。ReportBatchItemFailures を有効にして、失敗したメッセージ ID だけを batchItemFailures で返すと、その分だけ再処理されます。
  - question: S3 トリガーの event からバケット名を取り出すコードは？
    choices:
      - "event.bucket"
      - "event.Records[0].s3.bucket.name"
      - "event.detail.bucket"
      - "event.body.bucket"
    answer: 1
    explanation: S3・SQS・SNS などは event.Records の配列で届きます。EventBridge 経由の S3 イベントなら event.detail.bucket.name の形になるので、トリガーの種類を必ず確認します。
  - question: 非同期呼び出し（S3 通知・EventBridge など）で Lambda が失敗した場合の既定の動きは？
    choices:
      - 再試行しない
      - 最大2回まで自動で再試行される
      - 無限に再試行される
      - 呼び出し元にエラーが返る
    answer: 1
    explanation: 非同期呼び出しは既定で2回まで再試行されます。そのため同じイベントが複数回処理されうる前提で、冪等に作る必要があります。最終的な失敗は DLQ や失敗時の送信先で受け止めます。
---

## トリガーで event の形が変わる

ハンドラの書き方は同じでも、`event` の中身はトリガーごとに全く違います。**まず型（`@types/aws-lambda`）を見ればトリガーがわかります。**

| トリガー | 型 | 中身の取り出し方 |
|---|---|---|
| API Gateway (HTTP API) | `APIGatewayProxyEventV2` | `event.body`, `event.pathParameters` |
| SQS | `SQSEvent` | `event.Records[].body` |
| S3 | `S3Event` | `event.Records[].s3.object.key` |
| EventBridge / Scheduler | `EventBridgeEvent` | `event.detail` |
| DynamoDB Streams | `DynamoDBStreamEvent` | `event.Records[].dynamodb.NewImage` |

## 呼び出し方式の違い

| 方式 | 例 | 失敗したら |
|---|---|---|
| 同期 | API Gateway | 呼び出し元にエラーが返る（リトライは呼び出し元次第） |
| 非同期 | S3 通知、EventBridge | Lambda 側で最大2回再試行 → DLQ / 失敗時の送信先 |
| ポーリング | SQS、Kinesis、DynamoDB Streams | メッセージが残って再処理される |

## SQS：部分失敗を返す

```ts
import type { SQSBatchResponse, SQSEvent } from "aws-lambda";

export const handler = async (event: SQSEvent): Promise<SQSBatchResponse> => {
  const batchItemFailures: { itemIdentifier: string }[] = [];

  for (const record of event.Records) {
    try {
      const msg = JSON.parse(record.body);
      await processOrder(msg);
    } catch (err) {
      console.error(JSON.stringify({ msg: "failed", messageId: record.messageId, error: String(err) }));
      batchItemFailures.push({ itemIdentifier: record.messageId });
    }
  }
  return { batchItemFailures }; // 失敗したものだけ再処理される
};
```

イベントソースマッピングで `ReportBatchItemFailures` を有効にするのを忘れずに（インフラ側の設定）。

## インフラ設定との関係

- SQS の **可視性タイムアウト** は Lambda のタイムアウトより長く（目安6倍）
- 何度も失敗するメッセージは **DLQ（maxReceiveCount）** へ
- **同じイベントが2回来ても大丈夫か**（冪等性）は常に意識する → 6-3

## 詳しく解説

### 要点：同じハンドラでも「誰が呼ぶか」で責任が変わる

| 方式 | 呼び出し元の待ち方 | Lambda の結果の使われ方 |
|---|---|---|
| 同期（API Gateway） | 結果が返るまで待つ | 返り値がそのまま HTTP レスポンスになる |
| 非同期（S3, EventBridge） | 投げたらすぐ戻る | 返り値は捨てられる。失敗時だけ Lambda サービスが再試行 |
| ポーリング（SQS） | Lambda サービスがキューから取りに行く | 成功ならメッセージ削除、失敗なら残って再配信 |

非同期とポーリングでは、**エラーを投げることが「もう一度やって」という合図** になります。同期のときのように「エラーなら 500 を返して終わり」ではない点が大きな違いです。

### コードの処理を追う：SQS の部分失敗

```ts
export const handler = async (event: SQSEvent): Promise<SQSBatchResponse> => {
  const batchItemFailures: { itemIdentifier: string }[] = [];
  for (const record of event.Records) {
    try {
      await processOrder(JSON.parse(record.body));
    } catch (err) {
      batchItemFailures.push({ itemIdentifier: record.messageId });
    }
  }
  return { batchItemFailures };
};
```

メッセージ A・B・C の3件がまとめて届き、B だけ失敗したとき：

| 行 | 処理 | batchItemFailures |
|---|---|---|
| 2 | 失敗リストを空で用意 | `[]` |
| 3〜5 | A を処理して成功 | `[]` |
| 3〜7 | B で例外 → catch で B の ID を記録。ループは **止まらず** 続く | `[B]` |
| 3〜5 | C を処理して成功 | `[B]` |
| 10 | 失敗リストを返す | SQS は A と C を削除し、B だけ再配信 |

もし try/catch を書かずに B の例外がハンドラの外まで出ると、**バッチ全体が失敗扱い** になり、成功していた A と C も再配信されます。A の処理が「メール送信」なら同じメールが2通届きます。これが部分失敗を返す理由です。

### 要点：可視性タイムアウトとの関係

SQS はメッセージを Lambda に渡すと、可視性タイムアウトの間それを他から見えなくします。Lambda の処理がこの時間を超えると、まだ処理中なのに **同じメッセージが別の実行環境に再配信** されます。可視性タイムアウトを Lambda のタイムアウトより十分長くする（目安6倍）のはこのためです。

### 要点：S3 イベントのキーは URL エンコードされている

```ts
const rawKey = event.Records[0].s3.object.key;   // "reports/2026+12%E6%9C%88.csv"
const key = decodeURIComponent(rawKey.replace(/\+/g, " ")); // "reports/2026 12月.csv"
```

空白や日本語を含むファイル名は、イベント内でエンコードされた形で届きます。そのまま GetObject に渡すと NoSuchKey になるので、デコードしてから使います。
