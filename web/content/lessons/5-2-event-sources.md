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
