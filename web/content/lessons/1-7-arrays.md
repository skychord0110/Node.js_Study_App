---
title: 配列と map / filter / find / reduce
chapter: 1
order: 7
minutes: 7
summary: 複数の値をまとめる配列の操作と、実務コードで多用される配列メソッドの読み方
goals:
  - 配列の作成・要素の取得・追加・長さの確認ができる
  - map / filter / find / some / reduce が何を返すか言える
  - メソッドをつなげた処理（チェーン）を読める
keyPoints:
  - 添字（インデックス）は 0 から。最後の要素は arr[arr.length - 1] または arr.at(-1)
  - map は「変換した新しい配列」、filter は「条件に合う要素だけの新しい配列」
  - find は「最初に条件に合う1件（無ければ undefined）」、some は「1件でもあれば true」
  - reduce は配列を1つの値（合計など）にまとめる
  - map / filter は元の配列を変更しない
quiz:
  - question: "[1, 2, 3].map((n) => n * 10) の結果は？"
    choices: ["[10, 20, 30]", "60", "[1, 2, 3]", "10"]
    answer: 0
    explanation: map は各要素に関数を適用した結果で新しい配列を作ります。要素数は変わりません。
  - question: "users.find((u) => u.id === \"x\") で該当ユーザーがいないときの結果は？"
    choices: ["空配列 []", "null", "undefined", "エラー"]
    answer: 2
    explanation: find は見つからなければ undefined を返します。そのため後続のコードで user.name を使う前に存在チェックが必要です。filter なら空配列 [] が返ります。
  - question: 次のコードの total は？
    code: |
      const items = [{ price: 100, qty: 2 }, { price: 50, qty: 4 }];
      const total = items.reduce((sum, i) => sum + i.price * i.qty, 0);
    choices: ["150", "400", "6", "[200, 200]"]
    answer: 1
    explanation: reduce は初期値 0 から始めて、各要素の price × qty を足していきます。200 + 200 = 400 です。
---

## 背景

API が返す一覧、SQS のメッセージ、DynamoDB の Items——実務のデータは配列で届きます。Java の `List`、Python の `list` に当たります。

## 基本操作

```js
const regions = ["tokyo", "osaka"];

regions[0];            // "tokyo"（添字は 0 から）
regions.length;        // 2
regions.at(-1);        // "osaka"（最後の要素）
regions.push("fukuoka"); // 末尾に追加（const でも中身の変更は可）
regions.includes("osaka"); // true
```

## 配列メソッド：ループを書かずに処理する

```js
const orders = [
  { id: "o1", amount: 3000, status: "paid" },
  { id: "o2", amount: 500,  status: "canceled" },
  { id: "o3", amount: 1200, status: "paid" },
];
```

| メソッド | 返すもの | 例 |
|---|---|---|
| `map` | 変換した新しい配列 | `orders.map(o => o.id)` → `["o1","o2","o3"]` |
| `filter` | 条件に合うものだけの新しい配列 | `orders.filter(o => o.status === "paid")` → 2件 |
| `find` | 最初の1件（無ければ undefined） | `orders.find(o => o.id === "o2")` |
| `some` | 1件でも合えば true | `orders.some(o => o.amount > 2000)` → true |
| `every` | 全部合えば true | `orders.every(o => o.amount > 0)` → true |
| `reduce` | 1つの値にまとめる | 合計金額など |

```js
const paidTotal = orders
  .filter((o) => o.status === "paid")       // 支払い済みだけ
  .map((o) => o.amount)                     // 金額だけ取り出す → [3000, 1200]
  .reduce((sum, n) => sum + n, 0);          // 合計 → 4200
```

**チェーンは上から1段ずつ「何が返るか」を書き出す** と読めるようになります。

## for...of との使い分け

- 変換・絞り込み・集計 → `map` / `filter` / `reduce`
- 1件ずつ `await` しながら処理する、途中で `break` したい → `for...of`

```js
// NG: forEach の中の await は待ってくれない（7-3 で詳しく）
orders.forEach(async (o) => await save(o));
// OK
for (const o of orders) await save(o);
```

## その他よく見るもの

```js
[...a, ...b]                 // 配列の結合（スプレッド構文）
arr.slice(0, 10)             // 先頭10件（元は変えない）
arr.sort((a, b) => a - b)    // 並べ替え（元の配列を変更する点に注意）
arr.join(",")                // "a,b,c"
"a,b,c".split(",")           // ["a","b","c"]
Array.from({ length: 3 }, (_, i) => i) // [0,1,2]
```

## 詳しく解説

### コードの処理を追う：メソッドチェーンを1段ずつ

```js
const orders = [
  { id: "o1", amount: 3000, status: "paid" },
  { id: "o2", amount: 500, status: "canceled" },
  { id: "o3", amount: 1200, status: "paid" },
];

const result = orders
  .filter((o) => o.status === "paid")
  .map((o) => o.amount)
  .reduce((sum, n) => sum + n, 0);
```

| 段階 | 処理 | その時点の値 |
|---|---|---|
| 開始 | orders | 3件のオブジェクト |
| 9行目 filter | status が "paid" のものだけ残す | o1, o3 の2件 |
| 10行目 map | 各要素を amount に変換 | [3000, 1200] |
| 11行目 reduce | 合計にまとめる | 4200 |

### 要点：reduce の動きを1回ずつ

```js
[3000, 1200].reduce((sum, n) => sum + n, 0);
```

| 回 | sum（それまでの結果） | n（今の要素） | 返す値 → 次の sum |
|---|---|---|---|
| 1 | 0（初期値） | 3000 | 3000 |
| 2 | 3000 | 1200 | 4200 |

最後に返した 4200 が reduce 全体の結果です。**reduce は「前回の結果」と「今の要素」から次の結果を作る** 処理です。初期値（第2引数）を忘れると、空配列のときにエラーになります。

### 要点：map / filter は元の配列を変えない

```js
const nums = [3, 1, 2];
const doubled = nums.map((n) => n * 2);
nums.sort((a, b) => a - b);
```

- 2行目の後：`nums` は `[3, 1, 2]` のまま、`doubled` は `[6, 2, 4]`（新しい配列）
- 3行目の後：`nums` が `[1, 2, 3]` に **書き換わる**（sort は元を変更する）

「元を変えない」メソッドは安心して使えますが、`sort`・`push`・`splice` などは元を変えます。関数の引数で受け取った配列を sort すると、呼び出し元のデータまで並び替わるので注意が必要です。
