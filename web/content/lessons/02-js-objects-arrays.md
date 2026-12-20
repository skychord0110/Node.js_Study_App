---
title: オブジェクト・配列・分割代入
track: js-basics
order: 2
minutes: 5
summary: 実務コードで頻出の分割代入、スプレッド構文、map/filter、?. と ?? を読めるようにする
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

## オブジェクトと配列

```ts
const user = { id: "u1", name: "Sato", tags: ["infra", "aws"] };
```

JSON とほぼ同じ見た目です。Python の dict / list に相当します。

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

## map / filter / find

```ts
const active = users.filter((u) => u.active);
const names = active.map((u) => u.name);
const admin = users.find((u) => u.role === "admin"); // 無ければ undefined
```

## `?.` と `??`

```ts
const ip = event.requestContext?.http?.sourceIp ?? "unknown";
```

- `?.`：途中が `null`/`undefined` ならそこで止まって `undefined`
- `??`：左が `null`/`undefined` のときだけ右を使う（`0` や `""` は有効値として残る）

`||` との違いは、`0 || 10` は `10` ですが `0 ?? 10` は `0` になる点です。
