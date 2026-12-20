---
title: バグを探す：Node.js でよくある不具合パターン
chapter: 7
order: 3
minutes: 6
summary: レビューや障害調査で見つけたい典型的な不具合を、コードから見抜く練習
goals:
  - Node.js でよくある不具合パターンを列挙できる
  - コードを見て非同期・状態共有・値判定のバグを指摘できる
  - レビューで見るべき観点がわかる
keyPoints:
  - await 忘れ・forEach と async は定番のバグ
  - リクエスト固有の値をグローバルに置かない
  - falsy 判定で 0 や空文字を誤って弾かない
  - fetch にはタイムアウトを付け、res.ok を確認する
  - SQL やコマンドを文字列連結しない
quiz:
  - question: 次のコードの不具合は？
    code: |
      export const handler = async (event) => {
        const ids = JSON.parse(event.body).ids;
        ids.forEach(async (id) => {
          await deleteItem(id);
        });
        return { statusCode: 204 };
      };
    choices:
      - 問題ない
      - forEach は async 関数の完了を待たないので、削除が終わる前に 204 を返す（削除漏れ・エラーの握りつぶし）
      - forEach は配列で使えない
      - 204 は使えない
    answer: 1
    explanation: "forEach は戻り値の Promise を無視します。for (const id of ids) { await deleteItem(id); } か await Promise.all(ids.map(deleteItem)) にします。"
  - question: 次のキャッシュの不具合は？
    code: |
      const cache = {};
      app.get("/me", async (req, res) => {
        if (!cache.user) cache.user = await getUser(req.user.id);
        res.json(cache.user);
      });
    choices:
      - キャッシュが効かない
      - 最初にアクセスしたユーザーの情報が、他の全ユーザーに返ってしまう
      - メモリリークするだけ
      - 問題ない
    answer: 1
    explanation: ECS のプロセスは全リクエストで共有されます。リクエスト固有の値をグローバルに置くと、他人の情報が漏れる重大事故になります。キャッシュするならキーにユーザー ID を含め、有効期限も設けます。
  - question: "if (!quantity) return res.status(400)... で、quantity = 0 を許可したいのに 400 になる理由は？"
    choices:
      - 0 は数値ではないから
      - "!0 は true（0 は falsy）なので、未指定と同じ扱いになるから"
      - Express のバグ
      - quantity が文字列だから
    answer: 1
    explanation: "JavaScript では 0、''（空文字）、null、undefined、NaN、false が falsy です。「未指定か」を判定するなら quantity === undefined や quantity == null、あるいは zod などのスキーマで判定します。"
---

## よくある不具合チェックリスト

### 非同期
- `await` 忘れ（処理完了前に進む・エラーが消える）
- `forEach` + `async`（待たない）
- ループ内の直列 `await`（遅い）／無制限の `Promise.all`（外部 API や DB を圧迫）

### 状態の共有
- グローバル変数にリクエスト固有の値（ECS で他人のデータが混ざる）
- Lambda のハンドラ外にリクエストごとの状態（再利用時に前回の値が残る）

### 値の判定
- falsy 判定（`0` や `""` を「無し」扱い）
- 環境変数を数値として使う（`"3000" + 1`）
- `==` と `===`（実務では `===` を使う）

### エラー処理
- `catch {}` で握りつぶし
- 失敗しても 200 を返す
- 500 のレスポンスにスタックトレースや SQL を含める

### 外部呼び出し
- タイムアウト未設定（fetch は既定でタイムアウトなし → `AbortSignal.timeout(5000)`）
- ページング漏れ（DynamoDB の `LastEvaluatedKey`、外部 API の next トークン）
- リトライして良くない処理（POST）を無条件にリトライ

### セキュリティ
- SQL・コマンドの文字列連結
- ログへの秘密情報の出力
- 入力のサイズ上限なし

## 練習：このコードの問題を3つ挙げてください

```ts
let lastResult;
export const handler = async (event) => {
  const limit = process.env.LIMIT || 10;
  const res = await fetch(`https://api.example.com/items?limit=${limit + 1}`);
  lastResult = await res.json();
  return { statusCode: 200, body: lastResult };
};
```

<details>
<summary>答え</summary>

1. `limit + 1` が文字列結合になる（`LIMIT=10` なら `"101"`）
2. `fetch` にタイムアウトがなく、`res.ok` も確認していない
3. `body` に文字列でなくオブジェクトを返している（`JSON.stringify` が必要）。`lastResult` をハンドラ外に置く理由もない

</details>

## 詳しく解説

### コードの処理を追う：練習問題のコードを1行ずつ

```ts
let lastResult;
export const handler = async (event) => {
  const limit = process.env.LIMIT || 10;
  const res = await fetch(`https://api.example.com/items?limit=${limit + 1}`);
  lastResult = await res.json();
  return { statusCode: 200, body: lastResult };
};
```

環境変数 `LIMIT=10` が設定されているとき：

| 行 | 処理 | 値 | 問題 |
|---|---|---|---|
| 1 | ハンドラ外の変数 | | 呼び出しをまたいで値が残る。使う理由がない |
| 3 | 環境変数は **文字列** | `limit = "10"` | 未設定時だけ数値 10 になり、型が場合によって変わる |
| 4 | 文字列 + 数値 は **文字列結合** | `"101"` | 101件取得してしまう |
| 4 | fetch には既定のタイムアウトが無い | | 相手が応答しないと Lambda のタイムアウトまで待つ |
| 5 | `res.ok` を見ずに JSON として読む | | 相手が 500 の HTML を返すと parse で例外 |
| 6 | body にオブジェクトを渡している | | API Gateway でエラーになる |

### 修正版と、その読み方

```ts
const LIMIT = Number(process.env.LIMIT ?? "10");
if (!Number.isInteger(LIMIT) || LIMIT <= 0) throw new Error("LIMIT must be a positive integer");

export const handler = async () => {
  const res = await fetch(`https://api.example.com/items?limit=${LIMIT + 1}`, {
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new Error(`items api returned ${res.status}`);
  const data = await res.json();
  return { statusCode: 200, body: JSON.stringify(data) };
};
```

| 行 | 直した点 |
|---|---|
| 1 | `Number()` で数値に変換。`??` なので空文字は「未設定」扱いにならず、2行目の検証で止まる |
| 2 | 不正な値なら起動時（INIT）に失敗させる（5-4 の考え方） |
| 6 | 5秒で打ち切る。打ち切られると fetch が例外を投げる |
| 8 | 4xx・5xx を正常扱いしない |
| 9〜10 | リクエストごとの値はローカル変数に。body は文字列化 |

### 要点：`forEach` と `async` の組み合わせが危ない理由

```ts
items.forEach(async (item) => {
  await save(item);
});
console.log("done");
```

| 順 | 起きること |
|---|---|
| 1 | forEach が各 item について async 関数を **呼び出すだけ** で、完了を待たない |
| 2 | すぐに `done` が出力される（まだ1件も保存されていない） |
| 3 | Lambda ならハンドラが返った時点で実行環境が凍結され、保存が途中で止まることがある |
| 4 | save が失敗しても、誰も await していないのでエラーを捕まえられない |

順番に処理するなら `for (const item of items) { await save(item); }`、並行でよいなら `await Promise.all(items.map(save))` と書きます。**forEach は Promise を待たない** と覚えておくと、レビューですぐに気づけます。
