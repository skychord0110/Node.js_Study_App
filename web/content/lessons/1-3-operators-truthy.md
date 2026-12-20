---
title: 演算子と比較、truthy / falsy
chapter: 1
order: 3
minutes: 6
summary: 算術・比較・論理演算子、=== と == の違い、条件で「真」とみなされる値のルール
goals:
  - 比較には === を使う理由を説明できる
  - "&&・||・! と ?? の意味がわかる"
  - falsy な値（0、空文字、null、undefined など）を言える
keyPoints:
  - 比較は === と !==。== は型を勝手に変換するので使わない
  - "falsy は false・0・空文字・null・undefined・NaN。それ以外は truthy"
  - "a || b は a が falsy なら b、a ?? b は a が null / undefined のときだけ b"
  - "&& は「両方」、|| は「どちらか」、! は「反対」"
quiz:
  - question: "\"1\" === 1 の結果は？"
    choices: ["true", "false", "エラー", "undefined"]
    answer: 1
    explanation: === は型も含めて比べます。文字列の "1" と数値の 1 は別物なので false です。== だと型変換されて true になってしまうため、実務では === を使います。
  - question: "const port = process.env.PORT || 3000; で PORT が未設定のとき port は？"
    choices: ["undefined", "3000", "\"\"", "エラー"]
    answer: 1
    explanation: 未設定の環境変数は undefined（falsy）なので、|| の右側 3000 が使われます。デフォルト値を決める定番の書き方です。
  - question: "const limit = input.limit ?? 20; で input.limit が 0 のとき limit は？"
    choices: ["20", "0", "undefined", "null"]
    answer: 1
    explanation: ?? は左が null か undefined のときだけ右を使います。0 は有効な値として残ります。|| を使うと 0 が falsy なので 20 になってしまいます。
---

## 背景

条件分岐（次のレッスン）は「条件が真か偽か」で動きます。その条件を作るのが演算子です。JavaScript は **型を自動変換する** 性質があり、Java とは違う落とし穴があります。

## 算術演算子

```js
10 + 3   // 13
10 - 3   // 7
10 * 3   // 30
10 / 3   // 3.333...
10 % 3   // 1（余り）
2 ** 3   // 8（べき乗）
"10" + 3 // "103"（文字列があると + は連結になる！）
```

## 比較演算子：=== を使う

```js
5 === 5       // true
5 === "5"     // false（型が違う）
5 == "5"      // true（型を変換してから比べる → 予想外の結果の元）
5 !== 6       // true
3 < 5, 3 >= 3 // true, true
```

**ルール：比較は必ず `===` と `!==`**。`==` は読めれば十分です。

## 論理演算子

```js
const isAdmin = true;
const isActive = false;

isAdmin && isActive  // false（両方 true のときだけ true）
isAdmin || isActive  // true （どちらかが true なら true）
!isActive            // true （反転）
```

## truthy と falsy

if などの条件で `false` 扱いになる値（**falsy**）は次の6つだけです。

```
false   0   ""（空文字）   null   undefined   NaN
```

それ以外（`"0"`、`[]`、`{}` も含む）はすべて **truthy** です。

```js
if (user) { ... }       // user が null / undefined でなければ実行
if (items.length) { ... } // 0 件でなければ実行
```

## || と ?? でデフォルト値

```js
const timeout = config.timeout || 30;  // falsy（0 も含む）なら 30
const timeout2 = config.timeout ?? 30; // null / undefined のときだけ 30
```

「0 や空文字を有効な値として扱いたい」なら `??` を使います。この違いはバグの原因になりやすいので要注意です（7-3 で再登場します）。
