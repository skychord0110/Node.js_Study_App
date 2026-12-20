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

## 詳しく解説

### コードの処理を追う：Lambda で JSON を受け取って返す

```js
export const handler = async (event) => {
  const body = JSON.parse(event.body ?? "{}");
  const { itemId, quantity = 1, ...rest } = body;
  const order = { ...rest, itemId, quantity, status: "pending" };
  return { statusCode: 201, body: JSON.stringify(order) };
};
```

`event.body` が `'{"itemId":"A-1","note":"急ぎ"}'`（文字列）のとき：

| 行 | 処理 | 結果 |
|---|---|---|
| 2 | 文字列を JSON として読み、オブジェクトに変換 | `{ itemId: "A-1", note: "急ぎ" }` |
| 3 | itemId を取り出す。quantity は無いのでデフォルト 1。残りは rest に | itemId="A-1", quantity=1, rest={ note: "急ぎ" } |
| 4 | rest の中身を展開し、itemId・quantity・status を加えた新しいオブジェクト | `{ note: "急ぎ", itemId: "A-1", quantity: 1, status: "pending" }` |
| 5 | オブジェクトを JSON 文字列に戻して返す | `'{"note":"急ぎ","itemId":"A-1",...}'` |

> HTTP で送れるのは文字列だけなので、**受け取ったら parse、返すときは stringify** がセットです。

### 要点：スプレッドは「後に書いたものが勝つ」

```js
const defaults = { region: "ap-northeast-1", timeout: 3000 };
const a = { ...defaults, timeout: 10000 };
const b = { timeout: 10000, ...defaults };
```

- a：defaults を展開した後に timeout を上書き → `timeout: 10000`
- b：timeout を書いた後に defaults で上書き → `timeout: 3000`

設定値のマージ（デフォルト値＋個別指定）でよく使うので、順番が意味を持つことを覚えておきましょう。

### 要点：スプレッドのコピーは「浅い」

```js
const original = { name: "Sato", address: { pref: "Tokyo" } };
const copy = { ...original };
copy.name = "Suzuki";
copy.address.pref = "Osaka";
```

- 3行目：original.name は "Sato" のまま（1段目はコピーされている）
- 4行目：**original.address.pref も "Osaka" になる**（2段目は同じものを指している）

入れ子のオブジェクトまで完全に複製したいときは `structuredClone(original)` を使います。
