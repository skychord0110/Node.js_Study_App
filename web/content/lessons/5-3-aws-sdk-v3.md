---
title: AWS SDK for JavaScript v3 の読み方
chapter: 5
order: 3
minutes: 5
summary: Client + Command + send のパターンと、DynamoDB DocumentClient、エラー処理を押さえる
goals:
  - SDK v3 の Client + Command + send のパターンを読める
  - DynamoDB DocumentClient を使った読み書きがわかる
  - SDK のエラーを種類で判定できる
keyPoints:
  - await client.send(new XxxCommand(params)) が基本
  - クライアントはハンドラの外で1回だけ作る
  - 認証情報は実行ロール（タスクロール）から自動取得。キーは書かない
  - DynamoDB は DocumentClient で普通のオブジェクトとして扱う
  - err.name で想定内エラーを判定し、それ以外は throw し直す
quiz:
  - question: SDK v3 で API を呼ぶ基本パターンは？
    choices:
      - "s3.getObject(params).promise()"
      - "await client.send(new GetObjectCommand(params))"
      - "aws s3 get-object を child_process で実行"
      - "await S3.call(\"GetObject\", params)"
    answer: 1
    explanation: v3 は「Client を作り、Command を send する」形です。.promise() は古い v2 の書き方なので、既存コードで見かけたら v2 だと判断できます。
  - question: DynamoDBDocumentClient を使う主なメリットは？
    choices:
      - 書き込みが速くなる
      - "{ S: \"abc\" } のような型付き表現を書かず、普通の JS オブジェクトで読み書きできる"
      - 料金が安くなる
      - トランザクションが使える
    answer: 1
    explanation: 素の DynamoDBClient は属性値を S や N という型付きの形で書く必要があります。DocumentClient が自動で変換してくれます。
  - question: 条件付き書き込みが失敗したことを判定するには？
    choices:
      - "err.name === \"ConditionalCheckFailedException\""
      - "err.statusCode === 500"
      - 戻り値が null かどうか
      - 判定できない
    answer: 0
    explanation: v3 の例外は name プロパティで種類を判定できます（instanceof でも可）。想定内のエラーとそれ以外を分けて処理するのが実務の定石です。
---

## 基本パターン：Client + Command

```ts
import { S3Client, GetObjectCommand } from "@aws-sdk/client-s3";

const s3 = new S3Client({}); // リージョン等は環境変数・実行ロールから自動取得

const res = await s3.send(new GetObjectCommand({ Bucket: "my-bucket", Key: "a.json" }));
const text = await res.Body?.transformToString();
```

- サービスごとにパッケージが分かれている（`@aws-sdk/client-s3` など）。必要なものだけ入れられるので Lambda のサイズが小さくなる
- 認証情報は Lambda/ECS の **実行ロール（タスクロール）** から自動で取得される。コードにキーは書かない

## DynamoDB は DocumentClient が便利

```ts
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, PutCommand, GetCommand } from "@aws-sdk/lib-dynamodb";

const doc = DynamoDBDocumentClient.from(new DynamoDBClient({}));

await doc.send(new PutCommand({
  TableName: "Users",
  Item: { pk: "u1", name: "Sato", age: 28 },
  ConditionExpression: "attribute_not_exists(pk)", // 既存なら失敗させる
}));

const { Item } = await doc.send(new GetCommand({ TableName: "Users", Key: { pk: "u1" } }));
```

## エラー処理

```ts
try {
  await doc.send(new PutCommand({ /* ... */ }));
} catch (err) {
  if (err instanceof Error && err.name === "ConditionalCheckFailedException") {
    return { statusCode: 409, body: "already exists" };
  }
  throw err; // 想定外は投げ直して Lambda のエラーとして記録させる
}
```

## インフラ担当として見るべき点

- IAM ポリシーに、使っている Command に対応するアクション（`dynamodb:PutItem` など）があるか
- SDK のリトライ設定（デフォルト最大3回）とタイムアウトの関係
- `v2`（`aws-sdk`）と `v3`（`@aws-sdk/*`）が混在していないか
