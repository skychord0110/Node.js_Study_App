---
title: RDB につなぐ：接続管理と ORM
chapter: 6
order: 2
minutes: 6
summary: コネクションプール、Lambda と RDS Proxy、プレースホルダ、トランザクション、Prisma のコードの読み方
goals:
  - コネクションプールの役割と作る場所がわかる
  - Lambda と RDB の接続数問題と RDS Proxy を説明できる
  - プレースホルダ・トランザクション・ORM のコードを読める
keyPoints:
  - プールは起動時に1回作り、全リクエストで共有する
  - 接続数 ＝ タスク数 × プールサイズ（Lambda は同時実行数 × プールサイズ）
  - Lambda から RDB は RDS Proxy 経由が定番
  - SQL の値は必ずプレースホルダで渡す（文字列連結しない）
  - N+1 問題に注意し、まとめて取得する
quiz:
  - question: Lambda から RDS（PostgreSQL）につなぐとき、同時実行数が増えて起きやすい問題は？
    choices:
      - DB の接続数上限に達してエラーになる
      - Lambda のメモリが足りなくなる
      - SQL の文法エラー
      - リージョン間通信になる
    answer: 0
    explanation: Lambda は同時実行の数だけ実行環境が増え、それぞれが DB 接続を持ちます。RDS Proxy で接続をプールして共有する、プールサイズを1にする、などで対策します。
  - question: SQL インジェクションを防ぐ正しい書き方は？
    choices:
      - "query(`SELECT * FROM users WHERE id = '${id}'`)"
      - "query('SELECT * FROM users WHERE id = $1', [id])"
      - id から ' を取り除いてから文字列連結する
      - Lambda なら対策不要
    answer: 1
    explanation: 値はプレースホルダ（$1 や ?）で渡し、ドライバにエスケープを任せます。テンプレート文字列で SQL を組み立てるコードは、レビューで必ず指摘すべきポイントです。
  - question: ECS 上の Express アプリで、DB 接続プール（Pool）を作る場所として適切なのは？
    choices:
      - リクエストごとにハンドラの中で new Pool() する
      - アプリ起動時に1回作り、全リクエストで共有する
      - SQL を実行するたびに作って閉じる
      - どこでもよい
    answer: 1
    explanation: 接続の確立は重い処理です。起動時にプールを1つ作って使い回し、SIGTERM 時に pool.end() で閉じます。リクエストごとに作ると接続数が爆発します。
---

## コネクションプール

DB 接続を毎回作るのは重いので、いくつかの接続を **使い回す仕組み** がプールです。

```ts
import pg from "pg";

// モジュールのトップレベル = 起動時に1回だけ
export const pool = new pg.Pool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD, // 実際は Secrets Manager から
  database: "app",
  max: 10, // ECS: タスクあたりの最大接続数
});

const { rows } = await pool.query("SELECT * FROM orders WHERE user_id = $1", [userId]);
```

**接続数の見積もり**：ECS ならタスク数 × max、Lambda なら同時実行数 × プールサイズ。これが DB の `max_connections` を超えないように設計します。

## Lambda + RDS Proxy

```
Lambda（同時実行 500） ─▶ RDS Proxy（接続を集約） ─▶ RDS（実接続 数十）
```

Lambda では プールの `max: 1`〜2、ハンドラ外で作成、RDS Proxy 経由、が定番構成です。

## トランザクション

```ts
const client = await pool.connect();
try {
  await client.query("BEGIN");
  await client.query("UPDATE items SET stock = stock - $1 WHERE id = $2", [qty, itemId]);
  await client.query("INSERT INTO orders (item_id, qty) VALUES ($1, $2)", [itemId, qty]);
  await client.query("COMMIT");
} catch (err) {
  await client.query("ROLLBACK");
  throw err;
} finally {
  client.release(); // プールに返す（忘れると接続が枯渇する）
}
```

## ORM（Prisma）のコードを読む

```ts
const orders = await prisma.order.findMany({
  where: { userId, status: "paid" },
  include: { items: true },          // JOIN 相当
  orderBy: { createdAt: "desc" },
  take: 20,
});

await prisma.$transaction([
  prisma.item.update({ where: { id: itemId }, data: { stock: { decrement: qty } } }),
  prisma.order.create({ data: { itemId, qty } }),
]);
```

`schema.prisma` ファイルにテーブル定義があり、そこから型付きのクライアントが生成されます。既存案件ではまず schema ファイルを読むとデータ構造がわかります。

## N+1 問題

```ts
for (const order of orders) {
  order.user = await prisma.user.findUnique({ where: { id: order.userId } }); // NG: 件数分クエリ
}
```

一覧 → 1件ずつ追加取得、は件数分のクエリが走り遅くなります。`include` や `IN` 句でまとめて取得します。
