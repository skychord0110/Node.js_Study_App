---
title: async / await ― Promise を読みやすく書く
chapter: 3
order: 5
minutes: 6
summary: 非同期処理の書き方、並列化（Promise.all）、await忘れなどの典型的なバグを押さえる
goals:
  - async 関数と await の意味を説明できる
  - 直列実行と Promise.all による並列実行を使い分けられる
  - await 忘れ・forEach と await の組み合わせなどのバグを見抜ける
keyPoints:
  - async を付けた関数は必ず Promise を返す
  - await は Promise の結果が出るまでその関数の続きを待つ（スレッドは止めない）
  - async 関数のエラーは await して try / catch で捕まえる
  - 独立した処理は Promise.all で並列にすると速い
  - forEach の中の await は待たない。for...of か Promise.all を使う
quiz:
  - question: 2つの独立した API 呼び出しを最速で両方待つ書き方は？
    choices:
      - "const a = await getA(); const b = await getB();"
      - "const [a, b] = await Promise.all([getA(), getB()]);"
      - "const a = getA(); const b = getB();"
      - "await getA().then(getB);"
    answer: 1
    explanation: await を順番に書くと直列実行になり、合計時間がかかります。Promise.all に渡すと同時に開始し、両方の完了を待ちます。
  - question: 次の Lambda で起きる問題は？
    code: |
      export const handler = async (event) => {
        saveToDynamo(event); // async 関数
        return { statusCode: 200 };
      };
    choices:
      - 問題ない
      - await が無いので保存の完了を待たずに終了し、保存されないことがある
      - 構文エラーになる
      - DynamoDB に2回保存される
    answer: 1
    explanation: await 忘れは実務で最もよくあるバグの一つです。Lambda は handler が return した時点で実行環境を凍結するため、途中の処理が終わらないことがあります。エラーも握りつぶされます。
  - question: async 関数の中で throw されたエラーを呼び出し側で捕まえる方法は？
    choices:
      - await して try/catch で囲む
      - await せずに try/catch で囲む
      - process.on("error") を使う
      - 捕まえられない
    answer: 0
    explanation: async 関数は「失敗した Promise」を返します。await すると例外として投げ直されるので、普通の try/catch で扱えます。await しないと catch に届きません。
---

## 背景

3-4 の Promise を、then のチェーンではなく **上から順に読める形** で書くための文法が async / await です。実務の Node.js コードはほぼすべてこの書き方です。

## async / await

```ts
async function getUser(id: string) {
  const res = await fetch(`https://api.example.com/users/${id}`);
  if (!res.ok) throw new Error(`status ${res.status}`);
  return res.json();
}
```

- `async` を付けた関数は必ず Promise を返す
- `await` は「結果が出るまでこの関数の続きを止める」。その間スレッドは他の処理を進める
- エラーは `try/catch` で扱える

## 直列と並列

```ts
// 直列：合計 = A + B の時間
const a = await getA();
const b = await getB();

// 並列：合計 ≒ 長い方の時間
const [a2, b2] = await Promise.all([getA(), getB()]);
```

1つでも失敗したら全体を失敗にしたくない場合は `Promise.allSettled` を使います。

## よくあるバグ

1. **await 忘れ**：処理が終わる前に先へ進む。Lambda では処理が途中で止まる
2. **forEach の中で await**：`arr.forEach(async x => await f(x))` は待ってくれない。`for...of` か `Promise.all(arr.map(...))` を使う
3. **ループ内で直列 await**：100件を1件ずつ待つと遅い。並列にするか、同時実行数を制限する

## 詳しく解説

### コードの処理を追う：async 関数の中断と再開

```ts
async function getOrderSummary(userId: string) {
  console.log("1: 開始");
  const user = await getUser(userId);
  console.log("3: user 取得");
  const orders = await getOrders(user.id);
  return { name: user.name, count: orders.length };
}

const p = getOrderSummary("u1");
console.log("2: 呼び出し直後");
const summary = await p;
```

| 順番 | 行 | 処理 |
|---|---|---|
| 1 | 9 → 2 | 関数を呼び、「1: 開始」を表示 |
| 2 | 3 | getUser を開始し、**関数を中断**。この時点で p（Promise）が呼び出し元に返る |
| 3 | 10 | 「2: 呼び出し直後」を表示 |
| 4 | 11 | p の完了を待つ |
| 5 | 3 → 4 | getUser が完了すると再開。「3: user 取得」 |
| 6 | 5 | getOrders を開始して再び中断、完了したら再開 |
| 7 | 6 | オブジェクトを return → p が完了し、summary に入る |

> `await` は **スレッドを止めるのではなく、関数を中断して呼び出し元に処理を返します。** その間、Node.js は他の仕事を進められます。

### 要点：try/catch でエラーを受け取る流れ

```ts
async function handler() {
  try {
    const order = await getOrder("o1");
    return { statusCode: 200, body: JSON.stringify(order) };
  } catch (err) {
    console.error(err);
    return { statusCode: 500, body: "error" };
  }
}
```

getOrder が失敗（reject）すると、3行目の `await` の位置で **例外として投げ直され**、catch に移ります。Promise の `.catch()` と同じことを、同期処理と同じ書き方で書けるのが async/await の利点です。

### 要点：for...of と Promise.all の使い分け

```ts
for (const id of ids) {
  await deleteItem(id);
}

await Promise.all(ids.map((id) => deleteItem(id)));
```

| | 1〜3行目（直列） | 5行目（並列） |
|---|---|---|
| 実行 | 1件ずつ順番に | 全件を同時に開始 |
| 時間 | 件数 × 1件の時間 | ほぼ1件分 |
| 向いている場面 | 順番が大事、相手に負荷をかけたくない | 独立した少数の処理 |

1000件を `Promise.all` で同時に投げると、DB や外部 API が受けきれずにエラーになることがあります。その場合は「10件ずつ」のように区切って並列化します。
