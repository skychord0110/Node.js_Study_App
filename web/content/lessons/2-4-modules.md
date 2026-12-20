---
title: モジュール：ファイルを分けて import / export
chapter: 2
order: 4
minutes: 5
summary: named export と default export、ESM と CommonJS の見分け方、npm パッケージの読み込み
goals:
  - export / import でファイル間の値をやり取りできる
  - named export と default export の違いがわかる
  - require を使う CommonJS と import を使う ESM を見分けられる
keyPoints:
  - "export した名前は import { 名前 } from \"./file.js\" で読み込む（named export）"
  - default export は1ファイル1つ。好きな名前で import できる
  - "相対パス（./ ../）は自分のファイル、パスなしは npm パッケージ、node: は標準モジュール"
  - "CommonJS は require / module.exports、ESM は import / export"
  - "package.json の \"type\": \"module\" なら ESM"
quiz:
  - question: "export function findUser() {} を別ファイルから読み込む正しい書き方は？"
    choices:
      - "import findUser from \"./user.js\";"
      - "import { findUser } from \"./user.js\";"
      - "import * from \"./user.js\";"
      - "require { findUser } from \"./user.js\";"
    answer: 1
    explanation: named export は { } で名前を指定して import します。{ } なしは default export を読み込む書き方です。
  - question: "exports.handler = async (event) => {...} というコードはどの方式？"
    choices: ["ES Modules", "CommonJS", "TypeScript 専用", "Python"]
    answer: 1
    explanation: exports / module.exports / require は CommonJS（古くからの Node.js の方式）です。Lambda の古いサンプルや既存コードでよく見ます。
  - question: "import { DynamoDBClient } from \"@aws-sdk/client-dynamodb\"; の @aws-sdk/client-dynamodb はどこから読み込まれる？"
    choices:
      - 同じフォルダのファイル
      - node_modules にインストールされた npm パッケージ
      - インターネットから毎回ダウンロード
      - Node.js の標準モジュール
    answer: 1
    explanation: ./ や ../ で始まらない名前は npm パッケージで、node_modules から探されます。Lambda の Node.js ランタイムには AWS SDK v3 が同梱されています。
---

## 背景

1つのファイルに全部書くと読めなくなるので、実務のプロジェクトは数十〜数百のファイルに分かれています。ファイル同士をつなぐのが import / export です。

## named export と default export

```ts
// src/lib/price.ts
export const TAX_RATE = 0.1;                        // named export
export function withTax(price: number) {            // named export
  return Math.round(price * (1 + TAX_RATE));
}
export default function formatYen(n: number) {      // default export（1つだけ）
  return `${n.toLocaleString()}円`;
}
```

```ts
// src/main.ts
import formatYen, { withTax, TAX_RATE } from "./lib/price.js";
import * as price from "./lib/price.js";  // まとめて price.withTax(...) として使う
```

Python の `from lib.price import with_tax` と同じ発想です。

## import 先の3種類

```ts
import { readFile } from "node:fs/promises";          // Node.js 標準モジュール
import express from "express";                         // npm パッケージ（node_modules）
import { orderService } from "../services/order.js";  // 自分のファイル（相対パス）
```

ESM では相対パスに拡張子 `.js` を付けるのが正式です（TypeScript のファイルでも `.js` と書くのが一般的で、最初は戸惑うポイントです）。

## CommonJS と ES Modules

| | CommonJS（従来） | ES Modules（現在の標準） |
|---|---|---|
| 読み込み | `const x = require("x")` | `import x from "x"` |
| 公開 | `module.exports = ...` / `exports.a = ...` | `export ...` |
| 判別 | `.cjs`、"type" 指定なし | `.mjs`、`"type": "module"` |

```js
// CommonJS の Lambda
exports.handler = async (event) => { ... };

// ESM の Lambda
export const handler = async (event) => { ... };
```

既存案件を読むときは、まず **package.json の "type"** と、ファイル冒頭が `require` か `import` かを確認しましょう。混ぜると `require is not defined` や `Cannot use import statement outside a module` のエラーになります。

## re-export（まとめ役のファイル）

```ts
// src/services/index.ts
export * from "./order-service.js";
export * from "./user-service.js";
```

`index.ts` は「フォルダの窓口」になっていることが多いです。中身を探すときはその先のファイルを開きます。

## 詳しく解説

### コードの処理を追う：import の解決と実行順

```ts
// config.ts
console.log("config 読み込み");
export const TABLE = process.env.TABLE_NAME ?? "Orders";

// repo.ts
import { TABLE } from "./config.js";
console.log("repo 読み込み");
export const findOrder = (id: string) => `${TABLE}/${id}`;

// handler.ts
import { findOrder } from "./repo.js";
console.log("handler 読み込み");
export const handler = async () => findOrder("o1");
```

handler.ts を読み込んだときの出力順は `config 読み込み` → `repo 読み込み` → `handler 読み込み` です。

1. handler.ts は先頭の import で repo.js を必要とする → repo.js を先に読み込む
2. repo.js は config.js を必要とする → config.js を先に読み込み、**トップレベルのコードを実行**
3. repo.js のトップレベルを実行 → handler.ts のトップレベルを実行

> **モジュールのトップレベルのコードは、最初に import されたときに1回だけ実行されます。** Lambda で「ハンドラの外のコードはコールドスタート時に1回だけ」動くのは、この仕組みによるものです。2回目以降の import は、最初に作られたものを使い回します。

### 要点：export の種類と import の対応表

| export 側 | import 側 |
|---|---|
| `export const a = 1` | `import { a } from "./x.js"` |
| `export function f() {}` | `import { f } from "./x.js"` |
| `export default class C {}` | `import C from "./x.js"`（名前は自由） |
| `export { a as b }` | `import { b } from "./x.js"` |
| `export * from "./y.js"` | y の named export を x 経由で import できる |

### 要点：エラーメッセージから方式の混在を見抜く

| エラー | 原因 |
|---|---|
| `require is not defined in ES module scope` | ESM のファイルで require を使った |
| `Cannot use import statement outside a module` | CommonJS として扱われるファイルで import を使った |
| `ERR_MODULE_NOT_FOUND`（相対パス） | ESM で拡張子 `.js` を付け忘れた |

Lambda のデプロイ後にこれらが出たら、package.json の `"type"`、ハンドラファイルの拡張子（.mjs / .cjs / .js）、ビルド設定の出力形式を確認します。
