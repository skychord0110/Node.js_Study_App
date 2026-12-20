---
title: エラー処理の基本
chapter: 2
order: 5
minutes: 5
summary: try/catch/finally、Error オブジェクト、独自エラークラス、エラーを握りつぶさない書き方
goals:
  - try / catch / finally の流れを説明できる
  - 独自エラークラスでエラーの種類を分けられる
  - エラーを握りつぶすコードの問題点を指摘できる
keyPoints:
  - 想定外のエラーは throw し直して上位で記録する
  - "\"catch (err) の err は unknown。instanceof Error で絞ってから使う\""
  - 独自エラー（extends Error）で 400 / 404 / 500 などを分ける
  - finally は成功・失敗に関係なく実行される後片付け
  - 失敗したのに成功を返す・ログに残さない、は最悪のパターン
quiz:
  - question: 次のコードの問題点は？
    code: |
      try {
        await saveOrder(order);
      } catch (e) {
        console.log("error");
      }
      return { statusCode: 200 };
    choices:
      - 問題ない
      - エラー内容を記録せず握りつぶし、失敗しても成功(200)を返してしまう
      - try の中で await は使えない
      - catch の変数名は err でなければならない
    answer: 1
    explanation: 「エラーの握りつぶし」は運用で最も困るパターンです。原因が追えず、呼び出し側は成功したと思い込みます。最低限エラー内容をログに出し、処理できないなら throw し直すか、失敗を返します。
  - question: 独自エラークラス（class NotFoundError extends Error）を作る主な目的は？
    choices:
      - 処理を速くするため
      - エラーの種類で処理を分けやすくするため（例：404 を返す）
      - スタックトレースを消すため
      - TypeScript の必須ルールだから
    answer: 1
    explanation: "catch で err instanceof NotFoundError と判定して 404、ValidationError なら 400、それ以外は 500、のように分けられます。"
  - question: finally ブロックが実行されるのはいつ？
    choices:
      - エラーが起きたときだけ
      - 成功したときだけ
      - 成功・失敗に関わらず必ず
      - return した場合は実行されない
    answer: 2
    explanation: finally は後片付け（接続のクローズ、一時ファイル削除など）に使います。try や catch で return しても実行されます。
---

## 基本形

```ts
try {
  const user = await getUser(id);
  return user;
} catch (err) {
  console.error("getUser failed", err);
  throw err; // 自分で対処できないなら呼び出し元に任せる
} finally {
  // 成功・失敗に関わらず必ず実行（後片付け）
}
```

Java / Python とほぼ同じです。違いは **何でも throw できる** こと（文字列も投げられる）。そのため `catch (err)` の `err` は `unknown` 型です。

## Error オブジェクト

```ts
throw new Error("user not found");
// err.name    → "Error"
// err.message → "user not found"
// err.stack   → どこで発生したか（ログで重要）
```

## 独自エラーで種類を分ける

```ts
export class NotFoundError extends Error {
  name = "NotFoundError";
}
export class ValidationError extends Error {
  name = "ValidationError";
}

// 呼び出し側
try {
  await service.updateUser(id, input);
} catch (err) {
  if (err instanceof ValidationError) return res.status(400).json({ message: err.message });
  if (err instanceof NotFoundError) return res.status(404).end();
  throw err; // 想定外は上位（共通エラーハンドラ）へ
}
```

## やってはいけないこと

- `catch (e) {}` で何もしない（握りつぶし）
- エラーメッセージだけ出してスタックを捨てる → 原因箇所がわからない
- 失敗したのに成功レスポンスを返す

**「想定内のエラーはその場で処理、想定外は投げ直して共通の場所で記録」** が実務の基本方針です。

## 詳しく解説

### コードの処理を追う：例外はどこまで飛ぶか

```ts
function parse(text: string) {
  return JSON.parse(text);
}

function load(text: string) {
  const data = parse(text);
  console.log("読み込み完了");
  return data;
}

try {
  load("{broken");
  console.log("ここは実行されない");
} catch (err) {
  console.error("失敗:", (err as Error).message);
} finally {
  console.log("後片付け");
}
```

| 順番 | 行 | 処理 |
|---|---|---|
| 1 | 12 | load を呼ぶ |
| 2 | 6 | parse を呼ぶ |
| 3 | 2 | JSON.parse が SyntaxError を投げる |
| 4 | - | parse にも load にも catch が無いので、**呼び出し元へ次々に飛ぶ**（7・8・13行目は実行されない） |
| 5 | 15 | try を囲んでいた catch で受け止め、エラーを表示 |
| 6 | 17 | finally を実行 |

> 例外は「catch してくれる場所」まで、呼び出しの階段を逆向きに飛び上がります。どこにも catch が無ければプロセス（Lambda の実行）がエラーで終わります。

### 要点：スタックトレースの読み方

```
SyntaxError: Expected property name or '}' in JSON at position 1
    at JSON.parse (<anonymous>)
    at parse (/var/task/index.mjs:2:15)
    at load (/var/task/index.mjs:6:16)
    at file:///var/task/index.mjs:12:3
```

- 1行目：**エラーの種類とメッセージ**
- 2行目以降：上が「発生した場所」、下に行くほど「呼び出し元」
- `index.mjs:2:15` は「2行目の15文字目」

CloudWatch Logs でエラーを見つけたら、**自分たちのコードのファイル名が出てくる一番上の行** から読むと原因に近づけます。ソースマップを有効にしておくと、TypeScript の元の行番号で表示されます。

### 要点：catch で「何をするか」の3択

```ts
try {
  await sendMail(user);
} catch (err) {
  // ① 対処できる → 代わりの処理をして続行
  // ② 記録だけして続行してよい → ログを出して続行
  // ③ 対処できない → throw err で上に任せる
}
```

**どれにも当てはまらないなら catch を書かない** のが正解です。何もしない catch は、エラーの痕跡を消してしまいます。
