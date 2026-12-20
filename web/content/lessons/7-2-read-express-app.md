---
title: ECS 上の Express アプリを読む
chapter: 7
order: 2
minutes: 6
summary: 複数ファイルにまたがる API の処理を、エントリーポイントから順に追いかける
goals:
  - 複数ファイルにまたがる API の処理を入口から追える
  - ミドルウェアの順番が挙動に与える影響を説明できる
  - 失敗経路と二重実行のリスクを指摘できる
keyPoints:
  - 入口は server.ts。app.use を上から読む
  - route → service → repository / 外部クライアントの順に層を降りる
  - 外部呼び出しを列挙すると経路・権限・タイムアウトがわかる
  - 途中で失敗したときに何が残るかを考える
  - /health は認証より前に置く
quiz:
  - question: "POST /orders のリクエストで最初に実行されるアプリのコードは？（下のコード参照）"
    choices:
      - orderService.create
      - requestLogger ミドルウェア
      - errorHandler
      - orders ルーターの post ハンドラ
    answer: 1
    explanation: app.use は登録した順に実行されます。requestLogger → express.json → authenticate → ルーター → （エラー時）errorHandler の順です。全体像は server.ts の app.use を上から読むとつかめます。
  - question: このアプリで、/health にアクセスしたとき authenticate は実行される？
    choices:
      - 実行される
      - 実行されない（/health の登録が authenticate より前にあり、そこでレスポンスを返しているため）
      - 環境変数次第
      - エラーになる
    answer: 1
    explanation: Express は上から順にマッチしたものを実行し、レスポンスを返した時点で終わります。ALB のヘルスチェックに認証がかからないよう、/health を先に登録しているわけです。順番を入れ替えるとヘルスチェックが 401 で失敗し、タスクが入れ替わり続けます。
  - question: "orderService.create 内で repo.save が例外を投げた。最終的なレスポンスは？"
    choices:
      - 201
      - 400
      - errorHandler によって 500（HttpError でないため）
      - レスポンスが返らない
    answer: 2
    explanation: ルートの async 関数で発生した例外は（Express 5 なら自動で）errorHandler に渡ります。HttpError ではないので 500 になり、詳細はログにだけ出ます。
---

## 対象のコード（抜粋）

```ts
// src/server.ts
const app = express();
app.use(requestLogger);
app.get("/health", (_req, res) => res.send("ok"));
app.use(express.json());
app.use(authenticate);                    // Authorization ヘッダーを検証
app.use("/orders", ordersRouter);
app.use(errorHandler);

const server = app.listen(Number(process.env.PORT ?? 3000));
process.on("SIGTERM", () => server.close(() => pool.end().then(() => process.exit(0))));
```

```ts
// src/routes/orders.ts
export const ordersRouter = Router();

ordersRouter.post("/", async (req, res) => {
  const input = CreateOrder.parse(req.body);           // zod：不正なら ZodError
  const order = await orderService.create(req.user.id, input);
  res.status(201).json(order);
});
```

```ts
// src/services/order-service.ts
export const orderService = {
  async create(userId: string, input: CreateOrder) {
    const price = await catalogClient.getPrice(input.itemId); // 外部 API
    const order = { id: randomUUID(), userId, ...input, amount: price * input.quantity };
    await repo.save(order);                                   // DB
    await queue.publish("order-created", order);              // SQS
    return order;
  },
};
```

## 読み方の手順

1. **入口**：`server.ts` の `app.use` / `app.get` を上から読み、ミドルウェアの順番を把握
2. **ルート**：対象の URL を処理する関数を探す（`/orders` + `post("/")`）
3. **層を降りる**：route → service → repository / 外部クライアント
4. **外部とのやり取りを列挙**：外部 API、DB、SQS → 必要なネットワーク経路・権限・タイムアウトがわかる
5. **失敗経路**：各呼び出しが失敗したらどうなるか

## 考えてみよう

- `repo.save` は成功し `queue.publish` が失敗したら？ → 注文は保存されたのに 500 が返る。クライアントが再送すると **二重注文**（冪等性の問題）
- `ZodError` は errorHandler でどう扱われる？ → 400 に変換していなければ 500 になってしまう
- `catalogClient.getPrice` が遅いと？ → ALB のアイドルタイムアウト（既定60秒）に注意。クライアント側のタイムアウト設定を確認
