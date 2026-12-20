---
title: DynamoDB のテーブル設計とアクセスコード
chapter: 6
order: 1
minutes: 6
summary: パーティションキー / ソートキー、Query と Scan の違い、GSI、条件付き更新をコードで読む
goals:
  - パーティションキーとソートキーの役割を説明できる
  - Query と Scan を使い分けられる
  - 条件付き更新とページングを書ける
keyPoints:
  - キーは「どう読むか」から逆算して決める
  - Query はキーで絞って読む。Scan は全件読むので原則避ける
  - 別の条件で検索したいなら GSI
  - 競合を防ぐには ConditionExpression で条件付き更新
  - LastEvaluatedKey があれば続きを読む（ページング）
quiz:
  - question: "「あるユーザーの注文を新しい順に20件」取得したい。PK=userId, SK=createdAt のテーブルで適切な操作は？"
    choices:
      - Scan して JavaScript で絞り込む
      - "Query（KeyConditionExpression で userId を指定、ScanIndexForward: false, Limit: 20）"
      - GetItem を20回呼ぶ
      - 全件を取得してから sort する
    answer: 1
    explanation: Query はパーティションキーで対象を絞って読むので、件数が増えても速く安価です。Scan はテーブル全体を読むので、データが増えると遅く高くなります。
  - question: 次のうち、ページング処理が漏れている危険なコードはどれ？
    choices:
      - LastEvaluatedKey を見て ExclusiveStartKey に渡しながらループしている
      - 1回の Query の結果 Items だけを使い、LastEvaluatedKey を無視している
      - Limit を指定している
      - GetItem を使っている
    answer: 1
    explanation: Query / Scan は1回で最大1MBまでしか返しません。続きがあると LastEvaluatedKey が返るので、それを次の ExclusiveStartKey に渡して読み進めます。無視すると「データが増えたら一部しか返らない」不具合になります。
  - question: 在庫を減らす処理で、在庫が0未満にならないことを保証する方法は？
    choices:
      - 先に GetItem で在庫を読み、JavaScript で判定してから PutItem する
      - "UpdateItem に ConditionExpression: 'stock >= :q' を付けてアトミックに減らす"
      - Scan で確認する
      - 保証できない
    answer: 1
    explanation: 読んでから書く方式は、同時リクエストで両方が「在庫あり」と判断してしまいます（競合状態）。条件付き更新なら DynamoDB 側で判定と更新が同時に行われ、条件を満たさなければ ConditionalCheckFailedException になります。
---

## キーの考え方

```
Orders テーブル
PK (userId)   SK (createdAt)          amount  status
u-001         2026-12-01T10:00:00Z    3200    paid
u-001         2026-12-15T08:30:00Z    1500    pending
u-002         2026-12-10T12:00:00Z    9800    paid
```

- **パーティションキー（PK）**：データの置き場所を決める。取得時は必ず指定
- **ソートキー（SK）**：同じ PK の中での並び順。範囲指定できる

RDB と違い **「どう読むか」から逆算してキーを決める** のが DynamoDB 設計の基本です。

## Query（キーで読む）

```ts
import { QueryCommand } from "@aws-sdk/lib-dynamodb";

const res = await doc.send(new QueryCommand({
  TableName: "Orders",
  KeyConditionExpression: "userId = :u AND createdAt >= :from",
  ExpressionAttributeValues: { ":u": "u-001", ":from": "2026-12-01" },
  ScanIndexForward: false, // 新しい順
  Limit: 20,
}));
```

## Scan は最後の手段

テーブル全体を読みます。件数に比例して遅く・高くなるので、オンライン処理では原則使いません（バッチや少量のテーブルなら可）。

## GSI（グローバルセカンダリインデックス）

「status で検索したい」など、別のキーで読みたいときに作る **別の並び順のコピー** です。

```ts
new QueryCommand({ TableName: "Orders", IndexName: "status-index", KeyConditionExpression: "#s = :s",
  ExpressionAttributeNames: { "#s": "status" },  // status は予約語なので別名にする
  ExpressionAttributeValues: { ":s": "pending" } });
```

## 条件付き更新（アトミック）

```ts
await doc.send(new UpdateCommand({
  TableName: "Items",
  Key: { itemId: "A-001" },
  UpdateExpression: "SET stock = stock - :q",
  ConditionExpression: "stock >= :q",
  ExpressionAttributeValues: { ":q": 2 },
}));
```

## ページングを忘れない

```ts
let ExclusiveStartKey;
do {
  const page = await doc.send(new QueryCommand({ ..., ExclusiveStartKey }));
  items.push(...(page.Items ?? []));
  ExclusiveStartKey = page.LastEvaluatedKey;
} while (ExclusiveStartKey);
```
