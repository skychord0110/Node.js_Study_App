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
