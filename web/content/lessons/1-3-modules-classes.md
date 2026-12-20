---
title: モジュール（import/export）とクラス
chapter: 1
order: 3
minutes: 5
summary: ファイル間の import/export、ESM と CommonJS の見分け方、クラスと this の基本
quiz:
  - question: "require('express') と import express from 'express' の違いとして正しいものは？"
    choices:
      - 同じ意味で、どちらを使っても挙動は変わらない
      - require は CommonJS、import は ES Modules（ESM）の書き方
      - require は TypeScript 専用の書き方
      - import は Node.js では使えない
    answer: 1
    explanation: 古い Node.js コードは CommonJS（require / module.exports）、新しいコードは ESM（import / export）が主流です。package.json の "type" が "module" なら .js は ESM として扱われます。既存案件ではどちらか確認しましょう。
  - question: 次のうち、named export を import する正しい書き方は？
    code: |
      // user-service.ts
      export function findUser(id: string) { /* ... */ }
    choices:
      - "import findUser from './user-service';"
      - "import { findUser } from './user-service';"
      - "import * from './user-service';"
      - "const findUser = import('./user-service');"
    answer: 1
    explanation: export function で公開したもの（named export）は { } で名前を指定して import します。{ } なしは export default 用です。
  - question: クラスのメソッド内で this が undefined になってしまう典型的な原因は？
    choices:
      - メソッドを変数に取り出して（コールバックとして渡して）呼んだ
      - private を付けた
      - constructor を書かなかった
      - async を付けた
    answer: 0
    explanation: "app.get('/', controller.list) のようにメソッドだけを渡すと this が失われます。アロー関数で包む（(req, res) => controller.list(req, res)）か、クラスフィールドをアロー関数で定義して回避します。"
---

## ファイルを分けて使う：export / import

```ts
// lib/price.ts
export const TAX = 0.1;
export function withTax(price: number) {
  return Math.round(price * (1 + TAX));
}
export default class Cart { /* ... */ }
```

```ts
// main.ts
import Cart, { withTax, TAX } from "./lib/price.js";
```

- `export` を付けたもの = **named export** → `{ }` で名前を指定
- `export default` = ファイルに1つだけ → 好きな名前で受け取る

Python の `from lib.price import with_tax` と同じ発想です。

## 2種類のモジュール方式

| | CommonJS（古い） | ES Modules（新しい） |
|---|---|---|
| 読み込み | `const x = require("x")` | `import x from "x"` |
| 公開 | `module.exports = ...` | `export ...` |
| 見分け方 | `.cjs` / "type" 指定なし | `.mjs` / `"type": "module"` |

既存の Lambda コードで `exports.handler = async (event) => {}` を見たら CommonJS、`export const handler = ...` なら ESM です。

## クラス

```ts
class UserService {
  constructor(private readonly repo: UserRepository) {} // 引数をそのままフィールドにする TS の省略記法

  async find(id: string) {
    return this.repo.get(id);
  }
}

const service = new UserService(new DynamoUserRepository());
```

Java のクラスとほぼ同じです。`constructor(private readonly repo: ...)` は「フィールド宣言＋代入」を1行で書く TypeScript 独自の書き方で、実務でよく見ます。

## this の落とし穴

```ts
const controller = new UserController();
app.get("/users", controller.list);                    // ❌ list の中で this が undefined
app.get("/users", (req, res) => controller.list(req, res)); // ✅
```

JavaScript の `this` は「どう呼ばれたか」で決まります。メソッドを単体で渡すと持ち主の情報が失われます。
