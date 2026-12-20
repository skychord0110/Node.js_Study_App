---
title: 繰り返し（for / for...of / while）
chapter: 1
order: 5
minutes: 5
summary: 同じ処理を繰り返す書き方。実務でよく使う for...of と、break / continue
goals:
  - for...of で配列の要素を1つずつ処理できる
  - 古典的な for 文と while 文を読める
  - break と continue の違いがわかる
keyPoints:
  - 配列の要素を順に処理するなら for (const x of 配列)
  - "for (let i = 0; i < n; i++) は回数を数えるループ"
  - break はループを抜ける、continue はその回だけ飛ばして次へ
  - for...in はオブジェクトのキー用。配列には for...of を使う
quiz:
  - question: 次のコードの出力は？
    code: |
      const ids = ["a", "b", "c"];
      for (const id of ids) {
        if (id === "b") continue;
        console.log(id);
      }
    choices: ["a b c", "a c", "a", "b"]
    answer: 1
    explanation: continue はその回の残りを飛ばして次の要素に進みます。"b" のときだけ console.log されず、a と c が表示されます。
  - question: "for (let i = 0; i < 3; i++) { console.log(i); } の出力は？"
    choices: ["1 2 3", "0 1 2", "0 1 2 3", "3"]
    answer: 1
    explanation: i は 0 から始まり、i < 3 の間だけ繰り返すので 0, 1, 2 です。配列の添字（インデックス）が 0 から始まるのと合わせた書き方です。
  - question: リトライ処理で「成功したらループを終わる」ときに使うのは？
    choices: ["continue", "break", "return false", "skip"]
    answer: 1
    explanation: break でループ全体を抜けます。関数の中なら return で関数ごと終えることもできます。
---

## 背景

「SQS から届いた10件のメッセージを1件ずつ処理する」「DynamoDB の結果を全部読むまで続ける」——繰り返しは実務コードの中心です。

## for...of：配列の要素を順に（一番よく使う）

```js
const records = ["msg1", "msg2", "msg3"];

for (const record of records) {
  console.log(record);
}
```

Python の `for record in records:`、Java の拡張 for 文 `for (String r : records)` と同じです。

```js
// Lambda（SQS トリガー）でよく見る形
for (const record of event.Records) {
  const body = JSON.parse(record.body);
  // ...
}
```

## 古典的な for：回数を数える

```js
for (let i = 0; i < 3; i++) {
  console.log(`${i + 1}回目`);
}
// i = 0 から始めて、i < 3 の間、1ずつ増やしながら繰り返す
```

`i++` は `i = i + 1` の省略形です。

## while：条件が成り立つ間

```js
let attempt = 0;
while (attempt < 3) {
  attempt++;
  const ok = tryConnect();
  if (ok) break;      // 成功したら抜ける
}
```

```js
// do...while：最低1回は実行（DynamoDB のページングで見る形）
let nextKey;
do {
  const page = await query(nextKey);
  nextKey = page.LastEvaluatedKey;
} while (nextKey);
```

## break と continue

```js
for (const order of orders) {
  if (order.status === "canceled") continue; // この1件は飛ばす
  if (order.amount > 1_000_000) break;       // ループを終了
  process(order);
}
```

## 注意：for...in は配列に使わない

```js
const user = { id: "u1", name: "Sato" };
for (const key in user) {
  console.log(key, user[key]); // オブジェクトのキーを列挙
}
```

`for...in` はオブジェクトのキー用です。配列には `for...of` を使います。次のレッスンでは、ループを書かずに配列を処理する `map` / `filter` も登場します。
