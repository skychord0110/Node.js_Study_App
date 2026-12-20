---
title: Promise ― 「あとで届く結果」の箱
chapter: 3
order: 4
minutes: 6
summary: Promise の3つの状態、then / catch による結果の受け取り、Promise.all での並行実行
goals:
  - Promise の3つの状態（待機中・成功・失敗）を説明できる
  - then / catch / finally のつながりを読める
  - Promise.all と Promise.allSettled の違いがわかる
keyPoints:
  - Promise は「まだ無いけど、あとで結果（か失敗）が入る箱」
  - "状態は pending（待機中）→ fulfilled（成功）か rejected（失敗）のどちらか一度だけ"
  - then で成功時の値、catch で失敗時のエラーを受け取る
  - then の中で return した値は、次の then に渡る（チェーン）
  - Promise.all は全部成功を待つ（1つでも失敗したら失敗）。allSettled は全部の結果を待つ
quiz:
  - question: 次のコードの出力は？
    code: |
      Promise.resolve(2)
        .then((n) => n * 10)
        .then((n) => console.log(n));
    choices: ["2", "10", "20", "undefined"]
    answer: 2
    explanation: 最初の then で 2 × 10 = 20 を return し、それが次の then の n に渡ります。
  - question: "Promise.all([a(), b(), c()]) で b() だけが失敗した。結果は？"
    choices:
      - a と c の結果だけが返る
      - 全体が失敗（reject）し、catch で b のエラーを受け取る
      - b の結果が undefined になる
      - b が成功するまで待つ
    answer: 1
    explanation: Promise.all は1つでも失敗すると全体が失敗します。それぞれの成否を知りたい場合は Promise.allSettled を使います。
  - question: "const p = fetchUser(); console.log(p); の出力として正しいのは？（fetchUser は Promise を返す）"
    choices:
      - ユーザー情報
      - "Promise { <pending> }（まだ結果が入っていない箱）"
      - undefined
      - エラー
    answer: 1
    explanation: Promise を返す関数を呼んでも、すぐに中身が手に入るわけではありません。then か await で結果を取り出す必要があります。await 忘れのバグはこの形で現れます。
---

## 背景

前のレッスンのコールバック地獄を解決するのが Promise です。AWS SDK も fetch も DB ドライバも、今は **すべて Promise を返します**。

## Promise のイメージ

Promise は **番号札** です。注文した瞬間にもらえて、あとで「料理（成功）」か「品切れのお知らせ（失敗）」と引き換えになります。

```
pending（待機中） ──成功──▶ fulfilled（値が入る）
                 └─失敗──▶ rejected（エラーが入る）
```

一度決まった状態は変わりません。

## then / catch / finally

```js
fetch("https://api.example.com/items")
  .then((res) => res.json())          // 成功したら次へ。return した値が次の then に渡る
  .then((items) => console.log(items))
  .catch((err) => console.error(err)) // 途中のどこかで失敗したらここへ
  .finally(() => console.log("完了")); // 成功・失敗どちらでも
```

コールバック地獄と比べて、**処理が縦に並び、エラー処理も1か所** にまとまりました。

## Promise を作る（読めれば OK）

```js
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

sleep(1000).then(() => console.log("1秒たった"));
```

`resolve(値)` で成功、`reject(エラー)` で失敗にします。古いコールバック API を Promise に変換するときに使われます。

## 複数の Promise をまとめる

```js
// 全部の成功を待つ（同時に開始するので速い）
Promise.all([getUser(id), getOrders(id)])
  .then(([user, orders]) => { ... });

// 全部の結果を待つ（失敗が混ざっても止まらない）
Promise.allSettled([send(a), send(b)])
  .then((results) => results.forEach((r) => console.log(r.status))); // "fulfilled" / "rejected"
```

このアプリの通知送信（`notify/reminder.ts`）は、1台への送信失敗で他の端末への送信が止まらないよう `Promise.allSettled` を使っています。

## 次のレッスンへ

then のチェーンも、長くなると読みにくくなります。そこで、Promise を **同期処理のように書ける** 文法が async / await です。

## 詳しく解説

### コードの処理を追う：then チェーンの値の受け渡し

```js
getUser("u1")
  .then((user) => {
    console.log(user.name);
    return getOrders(user.id);
  })
  .then((orders) => orders.length)
  .then((count) => console.log(`${count}件`))
  .catch((err) => console.error("失敗", err.message));
```

| 段 | 受け取る値 | return した値 | 次の段に渡るもの |
|---|---|---|---|
| 2行目 | getUser の結果（user） | getOrders(...) の **Promise** | Promise の **中身**（orders） |
| 6行目 | orders | orders.length（数値） | その数値 |
| 7行目 | count | なし | undefined |
| 8行目 | どこかで失敗したときのエラー | | |

> **then の中で Promise を return すると、その完了を待ってから中身を次に渡します。** これにより「ユーザー取得 → 注文取得」という順番が守られます。

途中のどこかで失敗（reject）すると、残りの then は飛ばされて catch に直行します。

### 要点：return を忘れるとどうなるか

```js
getUser("u1")
  .then((user) => {
    getOrders(user.id);
  })
  .then((orders) => console.log(orders));
```

3行目で return していないので、次の then には `undefined` が渡ります。さらに getOrders の完了を待たないので、getOrders が失敗しても catch で捕まえられません。**then の中では return を忘れない**、が鉄則です。

### 要点：Promise.all の並行実行を時間で見る

```js
const [user, orders] = await Promise.all([getUser(id), getOrders(id)]);
```

| 方法 | getUser 300ms・getOrders 500ms のとき |
|---|---|
| 1つずつ待つ | 300 + 500 = 800ms |
| Promise.all | 長い方の 500ms |

`Promise.all` に渡した時点で **両方の処理が同時に始まります**。お互いの結果を必要としない処理なら、並行にするだけで速くなります。
