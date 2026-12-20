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

## 詳しく解説

### コードの処理を追う：1ファイルが届いてから終わるまで

`uploads/products.csv` に次の内容がアップロードされたとします。

```text
id,name,price
A-001,ペン,120
A-002,ノート,250
```

| 段階 | 行 | 処理 | その時点の値 |
|---|---|---|---|
| 起動時 | 6〜8 | クライアント2つとテーブル名を用意（コールドスタート時のみ） | `TABLE = "Products"` |
| 1 | 11 | イベント内のレコード（通知1件＝ファイル1つ）を順に処理 | |
| 2 | 12〜13 | バケット名とキーを取り出し、URL エンコードを戻す | `key = "uploads/products.csv"` |
| 3 | 15〜16 | S3 からファイルを読み、本文を文字列にする | `csv = "id,name,price\nA-001,..."` |
| 4 | 18 | 前後の空白を除き、改行で分割。先頭を header、残りを lines に | `header = "id,name,price"`、`lines` は2行 |
| 5 | 19 | 見出しをカンマで分割 | `cols = ["id","name","price"]` |
| 6 | 22〜23 | 1行を分割し、見出しと組み合わせてオブジェクトに | `{ id: "A-001", name: "ペン", price: "120" }` |
| 7 | 24 | DynamoDB に1件書く（行の数だけ繰り返す） | |
| 8 | 26 | 件数をログに出す | `{"msg":"imported","count":2}` |

### 要点：23行目の書き方を分解する

```ts
const item = Object.fromEntries(cols.map((c, i) => [c, values[i]]));
```

| 段階 | 式 | 結果 |
|---|---|---|
| 1 | `cols.map((c, i) => [c, values[i]])` | `[["id","A-001"], ["name","ペン"], ["price","120"]]` |
| 2 | `Object.fromEntries(...)` | `{ id: "A-001", name: "ペン", price: "120" }` |

`map` の2つ目の引数 `i` は **何番目か** を表します。見出しの i 番目と値の i 番目を組にして、`[キー, 値]` の配列を作り、それをオブジェクトに変換しています。実務のコードでは、このように数行の処理が1行に詰め込まれていることがよくあります。内側から順に、値を書き出しながら読むのがコツです。

### 要点：読みながら気づきたい問題点

| 問題 | 該当行 | 何が起きるか |
|---|---|---|
| 値がすべて文字列 | 23 | price が `"120"`（文字列）で保存され、数値の比較や集計ができない |
| 1件ずつ直列に Put | 21〜25 | 5万行なら5万回の往復で遅い。BatchWrite（25件ずつ）が向いている |
| 途中で失敗すると | 24 | それまでの行は書き込み済み。再実行で前半が再度書かれる（同じキーなら上書きで済む） |
| Windows の改行 `\r\n` | 18 | 各行の末尾に `\r` が残り、`price` が `"120\r"` になる |
| 空のファイル | 19 | `header` が `""` のまま進み、意味のないデータになる |

「動くかどうか」だけでなく、**データ量が増えたら・入力が想定と違ったら・途中で失敗したら** の3つを考えながら読むと、レビューで指摘できる点が見つかるようになります。
