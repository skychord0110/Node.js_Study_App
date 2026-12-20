---
title: 実務風Lambdaのコードを読む
chapter: 7
order: 1
minutes: 6
summary: S3イベントで動くLambdaを読み、処理の流れと潜在的な問題点を答える
goals:
  - 初見の Lambda コードの処理の流れを説明できる
  - コードから必要な IAM 権限を洗い出せる
  - 性能・冪等性・入力の観点で問題点を指摘できる
keyPoints:
  - 読む順番：トリガー → 外部とのやり取り → データの流れ → 失敗時
  - send(new XxxCommand) を探すと権限と依存先がわかる
  - S3 イベントのキーは URL エンコードされている
  - ループ内の直列 await は件数が増えると遅くなる
  - 再実行されたらどうなるかを必ず考える
quiz:
  - question: このLambdaは何をトリガーに、何をする？
    choices:
      - API リクエストで CSV を作成し S3 に置く
      - S3 に CSV が置かれたら、各行を DynamoDB に書き込む
      - DynamoDB の変更を S3 に CSV で出力する
      - S3 のファイルを削除する
    answer: 1
    explanation: event.Records の各要素は S3 の ObjectCreated イベントです。GetObject で CSV を読み、行ごとに PutCommand で DynamoDB に書き込んでいます。
  - question: このコードの性能上の問題として最も大きいものは？
    choices:
      - S3Client を handler の外で作っている
      - for...of の中で1行ずつ await しているため、行数が多いと遅くタイムアウトしやすい
      - JSON.stringify を使っていない
      - async を使っている
    answer: 1
    explanation: 1行ずつ直列に書き込むと、1万行なら1万回の往復を順に待ちます。BatchWriteCommand（25件ずつ）や、同時実行数を制限した並列化で改善できます。クライアントを外で作るのは正しい書き方です。
  - question: key に decodeURIComponent と replace(/\+/g, " ") をしている理由は？
    choices:
      - 不要な処理で、消してよい
      - S3 イベントのキーは URL エンコードされている（空白は +）ため、元のキー名に戻す必要がある
      - セキュリティ対策
      - 日本語を削除するため
    answer: 1
    explanation: S3 イベント通知のオブジェクトキーは URL エンコードされています。日本語や空白を含むファイル名で NoSuchKey になる、という実務でよくあるハマりどころです。
---

## 次のコードを読んでみよう

```ts
import { S3Client, GetObjectCommand } from "@aws-sdk/client-s3";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, PutCommand } from "@aws-sdk/lib-dynamodb";
import type { S3Handler } from "aws-lambda";

const s3 = new S3Client({});
const doc = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const TABLE = process.env.TABLE_NAME!;

export const handler: S3Handler = async (event) => {
  for (const record of event.Records) {
    const bucket = record.s3.bucket.name;
    const key = decodeURIComponent(record.s3.object.key.replace(/\+/g, " "));

    const obj = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
    const csv = (await obj.Body?.transformToString()) ?? "";

    const [header, ...lines] = csv.trim().split("\n");
    const cols = header.split(",");

    for (const line of lines) {
      const values = line.split(",");
      const item = Object.fromEntries(cols.map((c, i) => [c, values[i]]));
      await doc.send(new PutCommand({ TableName: TABLE, Item: item }));
    }
    console.log(JSON.stringify({ msg: "imported", key, count: lines.length }));
  }
};
```

## 読むときの手順

1. **トリガーは何か**：ハンドラの型（`S3Handler`）と `event.Records` の中身を見る
2. **外部とのやり取り**：`send(new XxxCommand)` を全部探すと、必要な IAM 権限もわかる
3. **データの流れ**：入力 → 変換 → 出力を追う
4. **失敗したらどうなるか**：途中で例外になったら、どこまで書き込まれているか

## 考えてみよう

- このLambdaに必要な IAM アクションは？（答え：`s3:GetObject` と `dynamodb:PutItem`）
- 途中で失敗して再実行されたら？（同じ行がもう一度書き込まれる。冪等性の問題）
- `split(",")` で困る CSV は？（値にカンマを含む場合。実務では CSV パーサーを使う）
