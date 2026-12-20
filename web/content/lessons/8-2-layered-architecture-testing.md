---
title: 層に分けて作り、テストする
chapter: 8
order: 2
minutes: 6
summary: handler / service / repository に分ける理由と、vitest によるユニットテストの書き方
goals:
  - handler / service / repository に分ける理由を説明できる
  - 依存を外から渡してテストで差し替えられる
  - vitest で正常系・境界値・異常系のテストを書ける
keyPoints:
  - 入口（handler / route）は変換だけの薄い層にする
  - service は AWS も HTTP も知らない普通の関数・クラス
  - repository をインターフェースにするとテストで偽物を渡せる
  - テストは境界値と異常系を優先する
  - テストがあると改修時に壊したことにすぐ気づける
quiz:
  - question: 業務ロジック（service）を Lambda の event や Express の req から切り離す一番の利点は？
    choices:
      - 実行速度が上がる
      - AWS や HTTP を用意しなくてもテストでき、Lambda と ECS のどちらからも再利用できる
      - コード量が減る
      - IAM 権限が不要になる
    answer: 1
    explanation: service が「普通の引数を受け取り、普通の値を返す関数」なら、テストではそのまま呼べます。入口（handler / route）は変換だけの薄い層にします。
  - question: service のテストで DynamoDB を本物の代わりに差し替える一般的な方法は？
    choices:
      - テスト用に本番テーブルを使う
      - repository をインターフェースにし、テストでは偽物（モック・インメモリ実装）を渡す
      - テストを書かない
      - console.log で確認する
    answer: 1
    explanation: 依存を外から渡す（依存性の注入）設計にすると差し替えが簡単です。SDK ごと差し替えるなら aws-sdk-client-mock も使えます。このアプリの examples/aws-lambda/test がその例です。
  - question: テストで確認すべきこととして優先度が高いのは？
    choices:
      - private 関数の中身1行ずつ
      - 正常系に加え、境界値・異常系（在庫不足、入力不正、外部エラー）での振る舞い
      - console.log の出力
      - ライブラリ自体の動作
    answer: 1
    explanation: バグは境界と異常系に潜みます。「在庫が数量ちょうどなら成功、1足りなければ失敗」のように、仕様の境目をテストにします。
---

## 3つの層

```
src/
  handlers/create-order.ts      ← 入口：event / req を受けて変換するだけ（薄く）
  services/order-service.ts     ← 業務ロジック：AWS も HTTP も知らない
  repositories/order-repo.ts    ← データアクセス：DynamoDB / RDB の詳細
```

```ts
// services/order-service.ts
export interface OrderRepository {
  save(order: Order): Promise<void>;
  getStock(itemId: string): Promise<number>;
}

export class OutOfStockError extends Error {}

export function createOrderService(repo: OrderRepository) {
  return {
    async create(input: { itemId: string; quantity: number }) {
      const stock = await repo.getStock(input.itemId);
      if (stock < input.quantity) throw new OutOfStockError(input.itemId);
      const order = { id: crypto.randomUUID(), ...input, status: "pending" as const };
      await repo.save(order);
      return order;
    },
  };
}
```

```ts
// handlers/create-order.ts（Lambda）
const service = createOrderService(new DynamoOrderRepository(doc, process.env.TABLE_NAME!));

export const handler = async (event: APIGatewayProxyEventV2) => {
  const input = CreateOrder.parse(JSON.parse(event.body ?? "{}"));
  try {
    return { statusCode: 201, body: JSON.stringify(await service.create(input)) };
  } catch (err) {
    if (err instanceof OutOfStockError) return { statusCode: 409, body: "out of stock" };
    throw err;
  }
};
```

ECS に移すときは handler を Express のルートに書き換えるだけで、service はそのまま使えます。

## テスト（vitest）

```ts
import { describe, expect, it, vi } from "vitest";
import { createOrderService, OutOfStockError } from "./order-service";

const fakeRepo = (stock: number) => ({ getStock: vi.fn(async () => stock), save: vi.fn(async () => {}) });

describe("create", () => {
  it("在庫がちょうどなら注文できる", async () => {
    const repo = fakeRepo(2);
    const order = await createOrderService(repo).create({ itemId: "A", quantity: 2 });
    expect(order.status).toBe("pending");
    expect(repo.save).toHaveBeenCalledOnce();
  });

  it("在庫が足りなければ保存せずにエラー", async () => {
    const repo = fakeRepo(1);
    await expect(createOrderService(repo).create({ itemId: "A", quantity: 2 })).rejects.toThrow(OutOfStockError);
    expect(repo.save).not.toHaveBeenCalled();
  });
});
```

```bash
npx vitest run       # 一度だけ実行
npx vitest           # ファイル変更を監視して自動実行
```

## このアプリでの例

`web/lib/progress.ts`（純粋関数のロジック）と `progress.test.ts`、`notify/reminder.ts` と `reminder.test.ts` が同じ考え方で作られています。

## 詳しく解説

### 要点：なぜ層に分けるのか

全部を handler に書くと、次のような困りごとが起きます。

| 困りごと | 層に分けると |
|---|---|
| 業務ルールをテストしたいのに、DynamoDB や API Gateway のイベントを用意しないと動かない | service だけを、偽の repository でテストできる |
| Lambda から ECS に移したい | handler だけ書き換えればよい |
| DynamoDB から RDB に変えたい | repository だけ書き換えればよい |
| どこに何が書いてあるかわからない | 「入力の変換」「業務ルール」「データの保存」で探す場所が決まる |

### コードの処理を追う：依存を外から渡す

```ts
export interface OrderRepository {
  save(order: Order): Promise<void>;
  getStock(itemId: string): Promise<number>;
}

export function createOrderService(repo: OrderRepository) {
  return {
    async create(input: { itemId: string; quantity: number }) {
      const stock = await repo.getStock(input.itemId);
      if (stock < input.quantity) throw new OutOfStockError(input.itemId);
      const order = { id: crypto.randomUUID(), ...input, status: "pending" as const };
      await repo.save(order);
      return order;
    },
  };
}
```

| 行 | 役割 |
|---|---|
| 1〜4 | 「保存と在庫取得ができるもの」という **約束（インターフェース）** だけを決める。DynamoDB とは書いていない |
| 6 | 約束を満たすものを **引数で受け取る**。本番では DynamoDB 版、テストでは偽物を渡す |
| 9 | 在庫を取得（中身が DynamoDB か偽物かを service は知らない） |
| 10 | 業務ルール：在庫が足りなければ専用のエラー |
| 11 | 注文を作る。`as const` で status の型を `string` ではなく `"pending"` に固定 |
| 12 | 保存 |

このように必要な部品を外から渡す設計を **依存性の注入（DI）** と呼びます。service が自分で `new DynamoDBClient()` しないことが、テストしやすさの鍵です。

### コードの処理を追う：テストで何を確かめているか

```ts
const fakeRepo = (stock: number) => ({
  getStock: vi.fn(async () => stock),
  save: vi.fn(async () => {}),
});

it("在庫が足りなければ保存せずにエラー", async () => {
  const repo = fakeRepo(1);
  await expect(createOrderService(repo).create({ itemId: "A", quantity: 2 }))
    .rejects.toThrow(OutOfStockError);
  expect(repo.save).not.toHaveBeenCalled();
});
```

| 行 | 処理 |
|---|---|
| 1〜4 | 指定した在庫数を返すだけの偽 repository を作る関数。`vi.fn` は **呼ばれたかどうかを記録する** 関数 |
| 7 | 在庫1の偽物を用意（準備：Arrange） |
| 8 | 2個注文する（実行：Act） |
| 9 | 「OutOfStockError で失敗すること」を確認（検証：Assert） |
| 10 | 「save が一度も呼ばれていないこと」も確認 |

10行目が大事です。エラーになることだけでなく、**エラーのときに副作用（保存）が起きていない** ことまで確かめることで、「エラーを投げる前にうっかり保存していた」というバグを防げます。

### 要点：境界値をテストする

| 在庫 | 注文数 | 期待 |
|---|---|---|
| 2 | 2 | 注文できる（ちょうど） |
| 1 | 2 | エラー（1つ足りない） |
| 3 | 2 | 注文できる（余裕あり） |

バグは `<` と `<=` の書き間違いのように **境目** で起きやすいので、「ちょうど」と「1つ外れ」を必ずテストします。最初のテスト「在庫がちょうどなら注文できる」はこのためにあります。
