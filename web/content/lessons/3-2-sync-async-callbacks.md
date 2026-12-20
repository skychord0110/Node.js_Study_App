---
title: 同期と非同期、コールバック
chapter: 3
order: 2
minutes: 6
summary: なぜ Node.js は「待たない」のか。同期・非同期の違いと、非同期処理の原点であるコールバック
goals:
  - 同期処理と非同期処理の違いを、実行順で説明できる
  - setTimeout や I/O がなぜ「後で」実行されるのかイメージできる
  - コールバック方式とその問題点（ネストの深さ・エラー処理）がわかる
keyPoints:
  - 同期処理は終わるまで次に進まない。非同期処理は「頼んでおいて先に進む」
  - ネットワーク・ファイル・タイマーなどの待ち時間がある処理は非同期
  - 非同期の結果は後で呼ばれるコールバック関数で受け取る（古い方式）
  - "コールバックが入れ子になると読みにくい（コールバック地獄）→ Promise が生まれた"
  - "Node.js 流のコールバックは (err, result) の順で、err を先に確認する"
quiz:
  - question: 次のコードの出力順は？
    code: |
      console.log("1");
      setTimeout(() => console.log("2"), 0);
      console.log("3");
    choices: ["1 2 3", "1 3 2", "2 1 3", "3 2 1"]
    answer: 1
    explanation: setTimeout は待ち時間 0 でも「後で呼んでね」と頼むだけで、すぐ次の行に進みます。今の処理が全部終わってから 2 が表示されます。
  - question: Node.js が I/O（DB や API 呼び出し）を非同期で行う主な理由は？
    choices:
      - コードを短くするため
      - 待っている間に他のリクエストの処理を進め、1つのスレッドで多くの処理をさばくため
      - 同期処理が書けないから
      - セキュリティのため
    answer: 1
    explanation: ネットワークの応答待ちの間 CPU は暇です。その間に別の仕事を進めることで、スレッドが1本でも大量のリクエストを処理できます。詳しくは次のレッスン（イベントループ）で学びます。
  - question: "fs.readFile(path, (err, data) => {...}) のコールバックで最初にすべきことは？"
    choices:
      - data を表示する
      - err があるか確認し、あればエラー処理をする
      - もう一度 readFile を呼ぶ
      - 何もしない
    answer: 1
    explanation: Node.js の伝統的なコールバックは「エラーが第1引数」です。err を確認せずに data を使うと、失敗時に undefined を扱うことになります。
---

## 背景：レストランの注文で考える

- **同期**：注文したら、料理ができるまでカウンターの前で待つ。次の客は注文できない
- **非同期**：注文したら番号札をもらって席に戻る。できたら呼ばれる。その間に次の客が注文できる

Node.js は後者です。サーバーの仕事の大半は「DB や外部 API の応答待ち」なので、待っている間に他の仕事を進めるほうが効率的なのです。

## 同期処理

```js
console.log("A");
const total = calc(1, 2); // 終わるまで次に進まない
console.log("B");
```

上から順に、1つ終わってから次へ。今まで学んだコードはすべて同期です。

## 非同期処理

```js
console.log("注文");
setTimeout(() => {
  console.log("料理ができました");   // 1秒後に呼ばれる（コールバック）
}, 1000);
console.log("席に戻る");
// 出力: 注文 → 席に戻る → 料理ができました
```

`setTimeout` は「1秒後にこの関数を呼んで」と **頼むだけ** で、すぐに次の行へ進みます。

非同期になる処理の例：

- タイマー（setTimeout）
- ファイルの読み書き
- HTTP リクエスト、DB・AWS への問い合わせ

## コールバック方式（古い書き方）

```js
import fs from "node:fs";

fs.readFile("/tmp/config.json", "utf8", (err, data) => {
  if (err) {
    console.error("読み込み失敗", err);
    return;
  }
  console.log("読み込めた", data);
});
console.log("readFile を頼んだ"); // こちらが先に表示される
```

## コールバック地獄

処理を順番につなげようとすると、ネストがどんどん深くなります。

```js
getUser(id, (err, user) => {
  if (err) return done(err);
  getOrders(user.id, (err, orders) => {
    if (err) return done(err);
    getItems(orders[0].id, (err, items) => {
      if (err) return done(err);
      done(null, items);
    });
  });
});
```

読みにくく、エラー処理も漏れやすい。これを解決するために生まれたのが **Promise** と **async/await** です（3-4、3-5）。古い Lambda コードで `callback(null, response)` という形を見たら、この時代の書き方だと判断できます。

## 詳しく解説

### コードの処理を追う：非同期処理の実行順

```js
console.log("1: 開始");

setTimeout(() => {
  console.log("4: タイマー完了");
}, 100);

fs.readFile("/tmp/a.txt", "utf8", (err, data) => {
  console.log("3: ファイル読み込み完了");
});

console.log("2: 終了");
```

| 時刻 | 何が起きているか | 表示 |
|---|---|---|
| 0ms | 1行目を実行 | 1: 開始 |
| 0ms | 3行目：「100ms 後にこの関数を呼んで」とタイマーを登録して **すぐ次へ** | |
| 0ms | 7行目：「ファイルを読んだらこの関数を呼んで」と OS に依頼して **すぐ次へ** | |
| 0ms | 11行目を実行。ここで今の処理（同期処理）がすべて終わる | 2: 終了 |
| 数ms | ファイル読み込みが完了 → 登録しておいた関数が呼ばれる | 3: ファイル読み込み完了 |
| 100ms | タイマーが満了 → 登録しておいた関数が呼ばれる | 4: タイマー完了 |

> **非同期関数は「依頼を出すだけ」ですぐ戻ってきます。** 結果を使う処理は、すべてコールバックの中に書く必要があります。

### 要点：結果を外で使おうとする典型的な間違い

```js
let content;
fs.readFile("/tmp/a.txt", "utf8", (err, data) => {
  content = data;
});
console.log(content);
```

5行目の時点では、まだファイルは読み終わっていません（依頼を出しただけ）。そのため `undefined` が表示されます。「結果は後で届く」という感覚がつかめると、次の Promise / async/await が理解しやすくなります。

### 要点：Lambda の古い書き方との対応

```js
exports.handler = (event, context, callback) => {
  db.get(event.id, (err, item) => {
    if (err) return callback(err);
    callback(null, { statusCode: 200, body: JSON.stringify(item) });
  });
};
```

`callback(エラー, 結果)` を呼ぶと Lambda の実行が完了します。現在は `async` 関数で `return` するのが標準で、Node.js 24 以降のランタイムではこのコールバック形式のハンドラはサポートされなくなっています。古いコードの移行時に書き換えが必要になるポイントです。
