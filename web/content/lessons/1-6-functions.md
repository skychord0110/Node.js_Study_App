---
title: 関数（引数・戻り値・アロー関数・スコープ）
chapter: 1
order: 6
minutes: 7
summary: 処理に名前を付けて再利用する関数の書き方。アロー関数とスコープ、関数を値として渡す考え方
goals:
  - 関数を定義して、引数を渡し戻り値を受け取れる
  - function と アロー関数（=>）の両方を読める
  - 関数を引数として渡す（コールバック）という考え方がわかる
keyPoints:
  - "function 名前(引数) { return 値; } が基本形"
  - "(引数) => 式 はアロー関数。{ } が無ければ式の値がそのまま戻り値"
  - return が無い関数の戻り値は undefined
  - "引数にデフォルト値を付けられる：function f(x = 10)"
  - 関数は値なので、変数に入れたり他の関数に渡したりできる（コールバック）
  - "{ } の中で宣言した変数はその中でしか使えない（ブロックスコープ）"
quiz:
  - question: 次の2つの関数について正しいものは？
    code: |
      function double(x) { return x * 2; }
      const double2 = (x) => x * 2;
    choices:
      - 両方とも引数を2倍した値を返す
      - double2 は undefined を返す
      - double2 は文法エラー
      - double は値を返さない
    answer: 0
    explanation: アロー関数で => の右が { } で囲まれていない場合、その式の値が自動で返されます。{ } で囲んだ場合は return が必要です。
  - question: "function greet(name = \"ゲスト\") { return `こんにちは${name}`; } で greet() の結果は？"
    choices: ["こんにちはundefined", "こんにちはゲスト", "エラー", "こんにちは"]
    answer: 1
    explanation: 引数が渡されない（undefined の）ときはデフォルト値が使われます。
  - question: "[3, 1, 2].sort((a, b) => a - b) の (a, b) => a - b の役割は？"
    choices:
      - sort が並べ替えに使う比較のルールを、関数として渡している
      - 配列の合計を計算している
      - 文法エラー
      - a と b という変数を宣言している
    answer: 0
    explanation: 関数を他の関数に渡す「コールバック」です。sort は2つの要素を比べるときにこの関数を呼び、結果が負なら a を前にします。map・filter・Express のハンドラも同じ仕組みです。
---

## 背景

同じ処理を何度も書かずに済むよう、処理に名前を付けたものが関数です。Lambda の `handler` も、Express の `(req, res) => {...}` も関数です。**JavaScript を読めるかどうかは、関数を読めるかどうか** と言っても過言ではありません。

## 基本形

```js
function calcTotal(price, quantity) {
  const total = price * quantity;
  return total; // 呼び出し元に値を返す
}

const result = calcTotal(1200, 3); // 3600
```

- `price, quantity` は **引数**（受け取る値）
- `return` で **戻り値** を返す。`return` が無いと `undefined` が返る
- `return` した時点で関数は終わる

## デフォルト引数

```js
function createClient(region = "ap-northeast-1") {
  return `client for ${region}`;
}
createClient();          // "client for ap-northeast-1"
createClient("us-east-1");
```

## アロー関数

```js
// 同じ意味の3つの書き方
function add(a, b) { return a + b; }
const add2 = (a, b) => { return a + b; };
const add3 = (a, b) => a + b;     // { } を省略すると式の値がそのまま戻り値
const square = x => x * x;        // 引数が1つならかっこも省略可
const makeUser = (name) => ({ name }); // オブジェクトを返すときは ( ) で囲む
```

実務コードの大半はアロー関数です。`=>` を見たら「関数だ」と読みましょう。

## 関数は値：コールバック

```js
function repeat(times, fn) {
  for (let i = 0; i < times; i++) fn(i); // 受け取った関数を呼ぶ
}

repeat(3, (i) => console.log(`${i}回目`));
```

関数を引数として渡し、相手に呼んでもらう仕組みを **コールバック** と呼びます。

```js
app.get("/health", (req, res) => res.send("ok")); // Express：リクエストが来たら呼んでもらう
setTimeout(() => console.log("1秒後"), 1000);       // 1秒後に呼んでもらう
```

## スコープ：変数が見える範囲

```js
const TABLE = "Orders"; // ファイル全体から見える

function handler() {
  const id = "123";     // この関数の中だけ
  if (true) {
    const temp = 1;     // この { } の中だけ
  }
  console.log(TABLE, id); // OK
  // console.log(temp);   // エラー：temp は見えない
}
```

`let` / `const` は `{ }`（ブロック）ごとにスコープが区切られます。Lambda で「ハンドラの外」に書いた変数が全リクエストで共有されるのも、このスコープの性質によるものです（5-1 で詳しく）。

## 詳しく解説

### コードの処理を追う：関数呼び出しで何が起きるか

```js
function calcTotal(price, quantity, taxRate = 0.1) {
  const subtotal = price * quantity;
  const tax = Math.round(subtotal * taxRate);
  return subtotal + tax;
}

const total = calcTotal(1200, 3);
console.log(total);
```

7行目の `calcTotal(1200, 3)` で起きること：

1. 引数が順番に割り当てられる：`price = 1200`、`quantity = 3`
2. `taxRate` は渡されていない（undefined）ので、デフォルト値 `0.1` が使われる
3. 2行目：`subtotal = 3600`
4. 3行目：`tax = Math.round(360) = 360`
5. 4行目：`3960` を返して関数終了。関数内の変数（subtotal, tax）は役目を終える
6. 7行目に戻り、返ってきた `3960` が `total` に入る

> **関数は「入力（引数）→ 処理 → 出力（戻り値）」の箱** です。読むときは「何を受け取って、何を返すか」を最初に確認し、中身はその後で読みます。

### 要点：アロー関数の { } あり・なし

```js
const a = (x) => x * 2;
const b = (x) => { x * 2 };
const c = (x) => { return x * 2; };
```

| 関数 | `f(5)` の結果 | 理由 |
|---|---|---|
| a | 10 | `{ }` 無し → 式の値が自動で戻り値 |
| b | **undefined** | `{ }` 有り → return が無いので何も返さない |
| c | 10 | `{ }` 有り＋return |

b はよくあるバグです。`{ }` を書いたら return が必要、と覚えましょう。

### 要点：コールバックは「後で呼んでもらう関数」

```js
function retry(times, task) {
  for (let i = 1; i <= times; i++) {
    const ok = task(i);
    if (ok) return true;
  }
  return false;
}

retry(3, (attempt) => {
  console.log(`${attempt}回目`);
  return attempt === 2;
});
```

1. 9行目で retry に「回数 3」と「関数（10〜13行目）」を渡す
2. retry の中（3行目）で、受け取った関数を `task(1)` として呼ぶ → 「1回目」表示、false が返る
3. 次の回で `task(2)` → 「2回目」表示、true が返る → 4行目で `return true`

`retry` は「何をするか」を知らず、「何回、いつ呼ぶか」だけを担当しています。Express の `app.get(path, handler)` も、「リクエストが来たら handler を呼ぶ」という同じ仕組みです。
