---
title: 入力チェックと共通エラーハンドラ
chapter: 4
order: 3
minutes: 6
summary: zod による実行時バリデーションと、Express のエラーハンドリングミドルウェアで堅牢な API にする
goals:
  - 外部入力を実行時に検証する必要性を説明できる
  - zod でスキーマを定義し safeParse を使える
  - 共通エラーハンドラで 4xx と 5xx を分けられる
keyPoints:
  - 外から来るデータは型を付けても保証されない。境界で検証する
  - zod のスキーマから TypeScript の型も作れる（z.infer）
  - 入力エラーは 400 で、どこが不正かを返す
  - Express のエラーハンドラは引数4つ。最後に登録する
  - 500 の詳細はログにだけ出し、レスポンスには含めない
quiz:
  - question: TypeScript で req.body に型を付けているのに、実行時チェックが必要な理由は？
    choices:
      - TypeScript の型は実行時に消え、外部から来るデータの中身は保証されないから
      - TypeScript の型チェックが遅いから
      - Express が TypeScript に対応していないから
      - 必要ない
    answer: 0
    explanation: 型はコンパイル時の約束にすぎません。HTTP で届く JSON は何が入っているかわからないので、zod などで実行時に検証してから使います。
  - question: "schema.safeParse(req.body) の結果 success が false のとき、返すべきステータスは？"
    choices: ["200", "400", "404", "500"]
    answer: 1
    explanation: クライアントの入力ミスなので 400 です。error の内容（どの項目がなぜ不正か）を返すと、クライアント側の修正が楽になります。
  - question: Express でエラーハンドリング用ミドルウェアだと認識される条件は？
    choices:
      - 名前を errorHandler にする
      - 引数を (err, req, res, next) の4つにする
      - app.error() で登録する
      - try/catch で囲む
    answer: 1
    explanation: 引数が4つの関数がエラーハンドラとして扱われます。ルートの最後に app.use で登録し、next(err) や（Express 5 では）async ハンドラの例外がここに集まります。
---

## zod で実行時に検証する

```ts
import { z } from "zod";

const CreateOrder = z.object({
  itemId: z.string().min(1),
  quantity: z.number().int().positive().max(100),
  note: z.string().max(200).optional(),
});
type CreateOrder = z.infer<typeof CreateOrder>; // スキーマから TS の型も作れる

app.post("/orders", async (req, res) => {
  const parsed = CreateOrder.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: "invalid input", issues: parsed.error.issues });
  }
  const order = await createOrder(parsed.data); // ここからは型も中身も保証済み
  res.status(201).json(order);
});
```

「**境界（外から入ってくる場所）で検証、内側は信頼**」が設計の基本です。API の入力、SQS のメッセージ、環境変数なども境界です。

## 共通エラーハンドラ

ルートごとに try/catch を書くと漏れます。Express では最後にエラーハンドラを1つ置きます。

```ts
class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

// ルート：想定内のエラーは HttpError を投げるだけ
app.get("/orders/:id", async (req, res) => {
  const order = await findOrder(req.params.id);
  if (!order) throw new HttpError(404, "order not found");
  res.json(order);
});

// 最後に登録（引数4つ）
app.use((err: unknown, req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (err instanceof HttpError) return res.status(err.status).json({ message: err.message });
  console.error(JSON.stringify({ level: "error", path: req.path, message: String(err), stack: (err as Error)?.stack }));
  res.status(500).json({ message: "internal error" }); // 詳細はクライアントに返さない
});
```

Express 5 では async ハンドラ内で throw した例外も自動でここに届きます（Express 4 では `next(err)` か専用ラッパーが必要）。既存案件のバージョンを package.json で確認しましょう。

## ポイント

- 500 の詳細（スタック・SQL）をレスポンスに含めない → ログにだけ出す
- 4xx と 5xx を正しく分けると、監視（5xx アラーム）が意味を持つ

## 詳しく解説

### 要点：なぜ TypeScript の型だけでは足りないのか

TypeScript の型チェックは **コンパイル時（実行前）** にしか働きません。実行時に外から届く JSON の中身は、書いた型とは無関係に何でも入り得ます。

```ts
type CreateOrder = { itemId: string; quantity: number };
const input = req.body as CreateOrder; // 「そういうことにする」だけ
input.quantity * 100;                   // 実際は "abc" かもしれない
```

`as` は型チェッカーを黙らせるだけで、中身は何も確かめていません。zod の `safeParse` は **実行時に本当に中身を調べる** ので、ここで初めて型と中身が一致します。

### コードの処理を追う：safeParse の流れ

```ts
const CreateOrder = z.object({
  itemId: z.string().min(1),
  quantity: z.number().int().positive().max(100),
});

const parsed = CreateOrder.safeParse(req.body);
if (!parsed.success) {
  return res.status(400).json({ issues: parsed.error.issues });
}
const order = await createOrder(parsed.data);
```

`req.body` が `{ "itemId": "", "quantity": 1.5 }` のとき：

| 行 | 処理 | 結果 |
|---|---|---|
| 1〜4 | 「正しい形」をルールとして定義（まだ何も検証しない） | |
| 6 | ルールに照らして検証。**例外は投げず** 結果オブジェクトを返す | `success: false` |
| 7〜9 | 失敗なので 400 を返して抜ける | issues に「itemId が短い」「quantity が整数でない」の2件 |
| 10 | （成功時のみ）`parsed.data` は型も中身も保証済み | |

`parse`（safe なし）は失敗時に例外を投げる版です。API の入力のように「失敗が普通に起こる」場所では、分岐が素直に書ける `safeParse` が向いています。

### コードの処理を追う：エラーが共通ハンドラに届くまで

```ts
app.get("/orders/:id", async (req, res) => {
  const order = await findOrder(req.params.id);
  if (!order) throw new HttpError(404, "order not found");
  res.json(order);
});

app.use((err, req, res, next) => {
  if (err instanceof HttpError) return res.status(err.status).json({ message: err.message });
  console.error(err);
  res.status(500).json({ message: "internal error" });
});
```

| ケース | 流れ | クライアントが受け取るもの |
|---|---|---|
| 注文が無い | 3行目で HttpError を throw → 7行目へ → 8行目で一致 | 404 `order not found` |
| DB が落ちている | 2行目で例外 → 7行目へ → 8行目は不一致 → 9行目でログ | 500 `internal error` |
| 正常 | 4行目で返す。7行目は通らない | 200 と注文データ |

ポイントは **引数が4つのミドルウェアがエラー専用として扱われる** ことです。ルートの中では「何が起きたか」を throw するだけにして、「どう返すか」は1か所に集めます。こうすると、500 の詳細をうっかりクライアントに返してしまう事故も防げます。

### 要点：4xx と 5xx の分け方

| 誰の問題か | 返すコード | 監視でのあつかい |
|---|---|---|
| 呼び出し側（入力ミス・権限なし・存在しない） | 4xx | 増えても通常はアラーム不要 |
| サーバー側（バグ・依存先の障害） | 5xx | アラーム対象 |

入力ミスを 500 で返していると、5xx アラームが鳴りっぱなしになり、本当の障害に気づけなくなります。
