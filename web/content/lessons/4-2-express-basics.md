---
title: Express 入門：ルーティングとミドルウェア
chapter: 4
order: 2
minutes: 6
summary: ECS 上の Node.js API で定番の Express を読む。app.get・req/res・ミドルウェアの流れ
goals:
  - Express のルート定義を読み書きできる
  - req からパラメータ・クエリ・ボディを取り出せる
  - ミドルウェアの実行順と next() の役割がわかる
keyPoints:
  - app.get / post(パス, ハンドラ) でルートを定義する
  - req.params はパス、req.query はクエリ、req.body は JSON ボディ
  - res.status(コード).json(値) でレスポンスを返す
  - app.use は登録順に実行される。next() を呼ばないと止まる
  - 全体像は server.ts（app.ts）の app.use を上から読むとつかめる
quiz:
  - question: "app.get('/users/:id', handler) で、/users/42 にアクセスしたときに 42 を取り出すには？"
    choices: ["req.query.id", "req.params.id", "req.body.id", "req.id"]
    answer: 1
    explanation: パスの :id 部分は req.params、?id=42 のようなクエリは req.query、POST の JSON は req.body（express.json() ミドルウェアが必要）です。
  - question: ミドルウェアの中で next() を呼ばず、レスポンスも返さなかったらどうなる？
    choices:
      - 次のミドルウェアに自動で進む
      - リクエストが止まったままになり、クライアントはタイムアウトする
      - 自動で 404 が返る
      - サーバーが落ちる
    answer: 1
    explanation: Express は next() で次に進む仕組みです。呼び忘れるとリクエストが宙に浮き、ALB の 504 などとして現れます。
  - question: "app.use(express.json()) を書き忘れると、POST の req.body はどうなる？"
    choices: ["JSON がパースされたオブジェクト", "undefined", "生の文字列", "エラーで起動しない"]
    answer: 1
    explanation: express.json() はリクエストボディの JSON を読み取って req.body に入れるミドルウェアです。無いと req.body は undefined になります。
---

## 最小の API

```ts
import express from "express";

const app = express();
app.use(express.json()); // JSON ボディを req.body に入れる

app.get("/health", (req, res) => {
  res.send("ok");
});

app.get("/users/:id", async (req, res) => {
  const user = await findUser(req.params.id);
  if (!user) return res.status(404).json({ message: "not found" });
  res.json(user);
});

app.post("/users", async (req, res) => {
  const created = await createUser(req.body);
  res.status(201).json(created);
});

app.listen(3000, () => console.log("listening on 3000"));
```

## req と res

| 取り出したいもの | 書き方 |
|---|---|
| パスの `:id` | `req.params.id` |
| クエリ `?page=2` | `req.query.page`（文字列） |
| JSON ボディ | `req.body` |
| ヘッダー | `req.headers["authorization"]` / `req.get("Authorization")` |

| 返したいもの | 書き方 |
|---|---|
| JSON | `res.json(obj)` |
| ステータス付き | `res.status(201).json(obj)` |
| 中身なし | `res.status(204).end()` |

## ミドルウェア：リクエストが通る「関所」

```ts
// すべてのリクエストでログを出す
app.use((req, res, next) => {
  const start = Date.now();
  res.on("finish", () => {
    console.log(JSON.stringify({ method: req.method, path: req.path, status: res.statusCode, ms: Date.now() - start }));
  });
  next(); // 次へ進む（呼ばないと止まる）
});
```

```
リクエスト → [ログ] → [JSON パース] → [認証] → [ルートのハンドラ] → レスポンス
```

認証・ログ・エラー処理など「全部のルートに共通の処理」はミドルウェアに置くのが定石です。

## ルーターでファイルを分ける

```ts
// routes/users.ts
export const usersRouter = express.Router();
usersRouter.get("/:id", ...);

// app.ts
app.use("/users", usersRouter);
```

既存アプリを読むときは、**app.ts（または server.ts）の `app.use` を上から順に読む** と全体像がつかめます。
