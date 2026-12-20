---
title: 値と型、変数（const と let）
chapter: 1
order: 2
minutes: 6
summary: 数値・文字列・真偽値・null・undefined の基本と、変数宣言 const / let の使い分け
goals:
  - JavaScript の基本の型（number / string / boolean / null / undefined）を区別できる
  - const と let を使い分けられる
  - テンプレート文字列で値を文字列に埋め込める
keyPoints:
  - 数値は整数も小数も number 型。文字列は "..." か '...' か `...`
  - "値がまだ無いことを表すのが undefined（自動）と null（意図して空）"
  - 基本は const、再代入するときだけ let。var は使わない
  - "`こんにちは ${name}` のようにバッククォートで値を埋め込める"
  - typeof で型を調べられる
quiz:
  - question: 次のコードの結果は？
    code: |
      let count = 1;
      count = count + 1;
      const name = "Sato";
      name = "Suzuki";
    choices:
      - count は 2、name は Suzuki になる
      - 4行目でエラーになる（const は再代入できない）
      - 2行目でエラーになる
      - 何も起きない
    answer: 1
    explanation: const で宣言した変数には再代入できず、TypeError になります。値を変える必要がある変数だけ let を使います。
  - question: "const region = \"tokyo\"; のとき、`リージョン: ${region}` の結果は？"
    choices: ["リージョン: ${region}", "リージョン: tokyo", "リージョン: region", "エラー"]
    answer: 1
    explanation: バッククォート（`）で囲んだテンプレート文字列の中では ${...} に式を書くと値が埋め込まれます。Python の f-string と同じです。
  - question: 宣言しただけで値を入れていない変数（let x;）の値は？
    choices: ["0", "null", "undefined", "空文字"]
    answer: 2
    explanation: 値が入っていない状態は undefined です。存在しないプロパティを読んだときも undefined になります。null は「空であること」を人が意図して入れる値です。
---

## 背景：なぜ「型」を知る必要があるのか

プログラムは **値** を受け取り、加工して、返します。API で受け取る JSON、DynamoDB のデータ、環境変数…すべて値です。値の種類（型）を間違えると、`"3000" + 1` が `"30001"` になるような不具合が起きます。

## 基本の型

| 型 | 例 | Java / Python との違い |
|---|---|---|
| number | `42`, `3.14`, `-1` | int と double の区別がない |
| string | `"abc"`, `'abc'`, `` `abc` `` | 3種類の書き方がある |
| boolean | `true`, `false` | 小文字（Python は True） |
| undefined | `undefined` | 値がまだ無い（自動で入る） |
| null | `null` | 意図的に「空」を入れる（Python の None） |

```js
console.log(typeof 42);        // "number"
console.log(typeof "hello");   // "string"
console.log(typeof true);      // "boolean"
console.log(typeof undefined); // "undefined"
```

## 変数：値に名前を付ける

```js
const tableName = "Orders";  // 再代入しない → const
let retryCount = 0;          // 再代入する → let
retryCount = retryCount + 1;
```

- **基本は `const`**。「この値は変わらない」と読み手に伝わる
- 古いコードの `var` は、スコープの扱いが特殊で事故の元。読めれば十分です

## 文字列の組み立て

```js
const user = "Sato";
const count = 3;

const a = "こんにちは、" + user + "さん";       // + で連結
const b = `こんにちは、${user}さん（${count}件）`; // テンプレート文字列（おすすめ）
```

テンプレート文字列は改行もそのまま書けます。ログメッセージや SQL・URL の組み立てでよく使われます。

## 数値の注意点

```js
console.log(0.1 + 0.2);       // 0.30000000000000004（小数の誤差）
console.log(10 / 3);          // 3.3333333333333335（整数の割り算にならない）
console.log(Math.floor(10 / 3)); // 3
console.log(Number("42"));    // 42（文字列 → 数値）
console.log(Number("abc"));   // NaN（数値にできない）
```

金額は円単位の整数で持つ、など小数の誤差を避ける工夫が実務では必要です。

## やってみよう

`const price = 1200; const qty = 3;` から「合計: 3600円」と表示するコードを、テンプレート文字列で書いてみましょう。
