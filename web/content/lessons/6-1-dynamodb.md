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

## 詳しく解説

### 要点：なぜ「読み方からキーを決める」のか

DynamoDB は、パーティションキーのハッシュ値でデータを複数の保存領域（パーティション）に振り分けます。

| 操作 | 何をするか | 速さとコスト |
|---|---|---|
| GetItem / Query | PK から保存場所を **直接** 計算して読む | データ量が増えても一定 |
| Scan | 全パーティションを端から全部読む | データ量に比例して遅く・高く |

RDB なら後から `WHERE` 句やインデックスを足せば大抵の検索ができますが、DynamoDB は **キーで引けない検索は基本的にできません**。だから「ユーザーごとの注文を新しい順に見たい」という読み方から、`PK = userId`、`SK = createdAt` と決めます。

### コードの処理を追う：Query の式

```ts
await doc.send(new QueryCommand({
  TableName: "Orders",
  KeyConditionExpression: "userId = :u AND createdAt >= :from",
  ExpressionAttributeValues: { ":u": "u-001", ":from": "2026-12-01" },
  ScanIndexForward: false,
  Limit: 20,
}));
```

| 行 | 意味 |
|---|---|
| 3 | 条件の「型紙」。`:u` や `:from` は後で値が入る **プレースホルダー** |
| 4 | プレースホルダーに入れる実際の値。SQL の `$1` と同じく、値を式に直接埋め込まない |
| 5 | SK の **降順**（新しい順）。true（既定）なら昇順 |
| 6 | 最大 20 件まで |

PK は必ず `=` で指定し、SK だけが `>=`・`BETWEEN`・`begins_with` などの範囲指定を使えます。日時を ISO 形式の文字列で入れておくと、文字列の大小比較がそのまま日時の前後になるので、範囲検索ができます。

### コードの処理を追う：在庫を減らす条件付き更新

```ts
await doc.send(new UpdateCommand({
  TableName: "Items",
  Key: { itemId: "A-001" },
  UpdateExpression: "SET stock = stock - :q",
  ConditionExpression: "stock >= :q",
  ExpressionAttributeValues: { ":q": 2 },
}));
```

在庫が 3 の商品に、2人が同時に「2個買う」を送ったとき：

| 順 | リクエスト | 条件 `stock >= 2` | 結果 |
|---|---|---|---|
| 1 | Aさん | 3 >= 2 で成立 | 在庫 1 に更新 |
| 2 | Bさん | 1 >= 2 で不成立 | `ConditionalCheckFailedException`。在庫は 1 のまま |

もし「Get で在庫を読む → JS で引き算 → Put で書く」と3ステップで書くと、2人とも在庫 3 を読んでしまい、在庫が 1 なのに4個売れる、という事故が起きます。条件チェックと更新を **1回のリクエストで** 行うことで、DynamoDB 側が順番を保証してくれます。

### 要点：ページングが必要な理由

1回の Query で返るのは **最大 1MB** までです。それを超えると `LastEvaluatedKey`（続きの目印）が付いて返ってきます。

| 周回 | 送る ExclusiveStartKey | 受け取る LastEvaluatedKey |
|---|---|---|
| 1 | なし | あり（まだ続きがある） |
| 2 | 1周目の LastEvaluatedKey | あり |
| 3 | 2周目の LastEvaluatedKey | なし → ループ終了 |

テスト環境の少ないデータでは1周で終わるため、ページングの書き忘れは **本番でデータが増えてから** 「一部しか取れない」バグとして発覚します。
