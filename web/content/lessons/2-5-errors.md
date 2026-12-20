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
