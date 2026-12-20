---
title: TypeScript の型を読む
chapter: 2
order: 2
minutes: 6
summary: type / interface、ユニオン型、オプショナル、ジェネリクス、型ガードを実務コードで読めるようにする
goals:
  - interface / type でデータの形を定義できる
  - ユニオン型・オプショナル・ジェネリクスを読める
  - 型の絞り込み（型ガード）の書き方がわかる
keyPoints:
  - interface / type はオブジェクトの形に名前を付ける
  - "\"A | B\" はどちらか（ユニオン型）。文字列リテラルを並べると enum のように使える"
  - "\"項目名?: 型\" は省略可能。使う前に undefined チェックが必要"
  - "\"Promise<T> や Array<T> の <T> はジェネリクス（中身の型）\""
  - if や typeof / instanceof で型を絞り込むと、その後は安全に使える
quiz:
  - question: "type Status = 'pending' | 'done'; の意味は？"
    choices:
      - Status は文字列なら何でもよい
      - "Status は 'pending' か 'done' のどちらかの文字列だけ"
      - Status は配列
      - Status は 'pending' と 'done' の両方を持つオブジェクト
    answer: 1
    explanation: "| はユニオン型（どれか1つ）です。文字列リテラルを並べると、Java の enum のように使えます。'canceled' を代入するとコンパイルエラーになります。"
  - question: "Promise<User[]> という型が表すものは？"
    choices:
      - User の配列を返す同期関数
      - 結果として User の配列が得られる Promise
      - User 型の Promise の配列
      - 型エラー
    answer: 1
    explanation: "< > はジェネリクス（型引数）です。Java の List<User> と同じ読み方で、「await すると User[] が手に入る」と読みます。"
  - question: "function f(u?: User) の中で u.name を使う前に必要なことは？"
    choices:
      - 何もしなくてよい
      - u が undefined でないことを確認する（if (u) や u?.name）
      - u を any にキャストする
      - u を new User() で作り直す
    answer: 1
    explanation: "? はオプショナルで、型は User | undefined になります。undefined のチェック（型の絞り込み）をすると、その後は User として扱えます。"
---

## 型に名前を付ける：type と interface

```ts
interface User {
  id: string;
  name: string;
  email?: string;            // ? = 無くてもよい（string | undefined）
  readonly createdAt: string; // 書き換え不可
}

type OrderStatus = "pending" | "paid" | "shipped"; // ユニオン型
```

`interface` と `type` は、オブジェクトの形を表すならほぼ同じです。チームの書き方に合わせれば OK です。

## ジェネリクス `< >`

```ts
async function getItems(): Promise<Item[]> { ... }
const cache = new Map<string, User>();
```

Java の `List<User>` と同じ読み方です。`Promise<T>` は「await すると T が手に入る」。

## よく見る型の書き方

```ts
Record<string, number>        // キーが文字列、値が数値のオブジェクト（Map のような使い方）
Partial<User>                  // User の全項目を省略可能にした型（更新 API の入力など）
Pick<User, "id" | "name">      // 一部の項目だけ
unknown                        // 何かわからない値。使う前にチェックが必要（安全）
any                            // 型チェックを放棄（危険。実務では減らしたい）
```

## 型の絞り込み（型ガード）

```ts
function label(status: OrderStatus | undefined) {
  if (!status) return "不明";   // ここ以降 status は OrderStatus
  switch (status) {
    case "pending": return "支払い待ち";
    case "paid": return "支払い済み";
    case "shipped": return "発送済み";
  }
}

try { ... } catch (err) {
  if (err instanceof Error) console.error(err.message); // err は unknown なので絞り込む
}
```

## 型はビルド時だけ

型は実行時に消えます。API の入力や JSON.parse の結果は、型を付けても中身は保証されません。実行時チェックは第4章（4-3 zod）で扱います。

## 詳しく解説

### コードの処理を追う：ユニオン型と絞り込み

```ts
type Result =
  | { ok: true; data: Order }
  | { ok: false; error: string };

function show(result: Result) {
  if (result.ok) {
    console.log(result.data.id);
  } else {
    console.log(result.error);
  }
}
```

| 行 | TypeScript が認識している result の型 |
|---|---|
| 5 | `{ ok: true; data } または { ok: false; error }` のどちらか |
| 7（if の中） | `ok` が true の方だけ → `result.data` が使える |
| 9（else の中） | `ok` が false の方だけ → `result.error` が使える |

`ok` のような「種類を見分ける項目」を持つユニオン型を **判別可能なユニオン** と呼びます。if で調べると TypeScript が型を自動で絞り込み、存在しないプロパティへのアクセスをエラーにしてくれます。

### 要点：ジェネリクスは「型の引数」

```ts
async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  return (await res.json()) as T;
}

const user = await fetchJson<User>("/api/users/1");
```

- 1行目：`<T>` は「呼び出す人が後で決める型」の置き場所
- 6行目：`<User>` を渡すと、T が User になり、戻り値が `Promise<User>` になる

`Array<T>`、`Promise<T>`、`Map<K, V>` も同じ仕組みです。**`< >` の中は「中に入っているものの型」** と読めば OK です。

### 要点：よく見る便利型の中身

```ts
interface User { id: string; name: string; email: string }

type UpdateUser = Partial<Omit<User, "id">>;
```

| ステップ | 型 |
|---|---|
| `User` | `{ id; name; email }` すべて必須 |
| `Omit<User, "id">` | `{ name; email }`（id を除く） |
| `Partial<...>` | `{ name?; email? }`（すべて省略可） |

「更新 API では id 以外の項目を、送られてきたものだけ更新する」という仕様が型で表現されています。
