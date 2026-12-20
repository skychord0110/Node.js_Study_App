---
title: オブジェクトと JSON、分割代入
chapter: 1
order: 8
minutes: 7
summary: キーと値の組を扱うオブジェクト、JSON との変換、分割代入・スプレッド構文・?. を読めるようにする
goals:
  - オブジェクトのプロパティを読み書きできる
  - JSON.parse と JSON.stringify の役割がわかる
  - 分割代入・スプレッド構文・?. を見て意味がわかる
keyPoints:
  - "オブジェクトは { キー: 値 }。obj.key または obj[\"key\"] で読む"
  - JSON.parse は文字列→オブジェクト、JSON.stringify はオブジェクト→文字列
  - "const { a, b } = obj は obj.a と obj.b を取り出す（分割代入）"
  - "{ ...obj, x: 1 } はコピーして上書き（元は変えない）"
  - "a?.b は a が null / undefined なら undefined を返して止まる"
quiz:
  - question: 次のコードで status に入る値は？
    code: |
      const event = { body: "{}", headers: {} };
      const { statusCode: status = 200 } = event;
    choices: ["undefined", "200", "\"{}\"", "エラーになる"]
    answer: 1
    explanation: event に statusCode は無いので、デフォルト値 200 が status に入ります。「statusCode を取り出して status という名前にする、無ければ 200」という意味です。
  - question: "const ids = items.filter(i => i.active).map(i => i.id); は何をしている？"
    choices:
      - 全要素の id を取り出してから active なものを絞る
      - active が真の要素だけ残し、その id の配列を作る
      - items 自体を書き換えて id だけにする
      - 最初に見つかった active な要素の id を返す
    answer: 1
    explanation: filter で絞り込み、map で変換します。どちらも新しい配列を返し、元の items は変更しません。Python の内包表記 [i.id for i in items if i.active] と同じです。
  - question: "const name = user?.profile?.name ?? \"guest\"; で user が undefined のとき name は？"
    choices: ["undefined", "TypeError", "\"guest\"", "null"]
    answer: 2
    explanation: ?. は途中が null/undefined なら undefined を返して止まり、?? は左が null/undefined なら右の値を使います。組み合わせると「安全に取り出して、無ければデフォルト」になります。
---

## 背景

API のリクエストもレスポンスも、DynamoDB のアイテムも、Lambda の `event` も、すべてオブジェクトです。Python の dict、Java の Map や POJO に相当します。

## オブジェクトの基本

```ts
const user = {
  id: "u1",
  name: "Sato",
  tags: ["infra", "aws"],              // 値には配列も入る
  address: { pref: "Tokyo" },          // オブジェクトの入れ子
};

user.name;             // "Sato"
user["name"];          // 同じ（キーを変数で指定したいときに使う）
user.address.pref;     // "Tokyo"
user.age;              // undefined（無いキーは undefined）
user.age = 28;         // 追加・変更
Object.keys(user);     // ["id", "name", "tags", "address", "age"]
```

## JSON との変換

JSON は「オブジェクトを文字列で表したもの」です。HTTP や SQS では文字列しか送れないので、送る前と受け取った後に変換します。

```ts
const text = JSON.stringify({ id: "u1", count: 2 }); // '{"id":"u1","count":2}'
const obj = JSON.parse(text);                        // オブジェクトに戻る
JSON.parse("{broken");                               // SyntaxError（入力が壊れていると例外）
```

Lambda の `event.body` が文字列なのはこのためです（5-1 で再登場）。

## 分割代入（destructuring）

Lambda ハンドラで毎回のように見ます。

```ts
const { body, headers } = event;          // event.body, event.headers を取り出す
const { id, ...rest } = user;             // id 以外を rest にまとめる
const [first, second] = ["a", "b", "c"];  // 配列も同様
```

## スプレッド構文 `...`

```ts
const base = { region: "ap-northeast-1" };
const config = { ...base, timeout: 30 };   // コピーして追加
const all = [...listA, ...listB];          // 配列の結合
```

元のオブジェクトを書き換えずに新しいものを作るのが JS の流儀です。

## `?.` と `??`

```ts
const ip = event.requestContext?.http?.sourceIp ?? "unknown";
```

- `?.`：途中が `null`/`undefined` ならそこで止まって `undefined`
- `??`：左が `null`/`undefined` のときだけ右を使う（`0` や `""` は有効値として残る）

`||` との違いは、`0 || 10` は `10` ですが `0 ?? 10` は `0` になる点です。
