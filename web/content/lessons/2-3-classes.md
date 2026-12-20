---
title: クラスとインスタンス、this
chapter: 2
order: 3
minutes: 6
summary: クラスの定義、constructor、メソッド、TypeScript のアクセス修飾子、this の落とし穴
goals:
  - クラスを定義し、new でインスタンスを作れる
  - constructor の省略記法（private readonly）を読める
  - this が失われる典型パターンと回避方法がわかる
keyPoints:
  - class はデータと処理をまとめた設計図。new でインスタンスを作る
  - constructor はインスタンス作成時に1回呼ばれる初期化処理
  - "constructor(private readonly repo: Repo) は「フィールド宣言＋代入」の省略記法"
  - メソッドを単体で渡すと this が失われる → アロー関数で包む
  - 実務では「設定や依存を constructor で受け取るクラス」がよく使われる
quiz:
  - question: 次のコードの出力は？
    code: |
      class Counter {
        count = 0;
        increment() { this.count++; }
      }
      const c = new Counter();
      c.increment();
      c.increment();
      console.log(c.count);
    choices: ["0", "1", "2", "undefined"]
    answer: 2
    explanation: this はそのインスタンス自身を指します。increment を2回呼んだので count は 2 です。
  - question: "constructor(private readonly client: DynamoDBClient) {} と同じ意味になるのは？"
    choices:
      - client という引数を受け取るだけで、どこにも保存しない
      - private readonly な client フィールドを宣言し、引数の値を代入する
      - client をグローバル変数にする
      - DynamoDBClient を新しく作る
    answer: 1
    explanation: TypeScript の「パラメータプロパティ」です。フィールド宣言と this.client = client の代入を1行で書けます。実務コードで非常によく見ます。
  - question: "setTimeout(service.run, 1000) で run の中の this が undefined になった。正しい直し方は？"
    choices:
      - "setTimeout(() => service.run(), 1000)"
      - run を static にする
      - "setTimeout(service.run(), 1000)"
      - this を使わない言語に変える
    answer: 0
    explanation: メソッドだけを取り出して渡すと、「誰のメソッドか」の情報が失われます。アロー関数で包んで service.run() と呼べば this は service になります。3番目は run をすぐ実行してしまうので誤りです。
---

## 背景

Java ほどではありませんが、実務の Node.js でもクラスはよく使われます。特に「DB クライアントや設定を持ったサービス」をクラスで作るパターンが定番です。

## 基本形

```ts
class Order {
  id: string;
  amount: number;

  constructor(id: string, amount: number) {
    this.id = id;          // this = これから作られるインスタンス
    this.amount = amount;
  }

  withTax(): number {
    return Math.round(this.amount * 1.1);
  }
}

const order = new Order("o-1", 1000);
order.withTax(); // 1100
```

## TypeScript の省略記法とアクセス修飾子

```ts
class OrderService {
  constructor(
    private readonly repo: OrderRepository,  // フィールド宣言＋代入
    private readonly logger: Logger,
  ) {}

  async find(id: string) {
    this.logger.info("find", { id });
    return this.repo.get(id);
  }
}

const service = new OrderService(new DynamoOrderRepository(), new Logger());
```

| 修飾子 | 意味 |
|---|---|
| `public`（省略時） | どこからでも使える |
| `private` | クラスの中だけ（TypeScript のチェックのみ） |
| `readonly` | 再代入できない |
| `#field` | JavaScript 本来の private（実行時も隠れる） |

## 継承

```ts
class NotFoundError extends Error {
  constructor(resource: string) {
    super(`${resource} not found`); // 親クラスの constructor を呼ぶ
    this.name = "NotFoundError";
  }
}
```

実務で継承を目にするのは、ほぼこの「独自エラー」と、CDK の `class MyStack extends cdk.Stack` です。

## this の落とし穴

JavaScript の `this` は **「どう呼ばれたか」で決まります**。

```ts
const controller = new UserController();

app.get("/users", controller.list);                         // NG: this が失われる
app.get("/users", (req, res) => controller.list(req, res)); // OK: アロー関数で包む
```

または、クラス側でメソッドをアロー関数のフィールドとして定義する方法もあります。

```ts
class UserController {
  list = async (req: Request, res: Response) => { /* this が固定される */ };
}
```

## 詳しく解説

### コードの処理を追う：new したときに起きること

```ts
class OrderService {
  private count = 0;

  constructor(private readonly taxRate: number) {}

  create(amount: number) {
    this.count++;
    return { no: this.count, total: Math.round(amount * (1 + this.taxRate)) };
  }
}

const service = new OrderService(0.1);
service.create(1000);
service.create(500);
```

| 行 | 処理 | service の中身 |
|---|---|---|
| 12 | 新しいインスタンスを作り、count = 0、taxRate = 0.1 を設定 | { count: 0, taxRate: 0.1 } |
| 13 | create(1000)：this は service。count を 1 に、total 1100 を返す | { count: 1, ... } |
| 14 | create(500)：count を 2 に、total 550 を返す | { count: 2, ... } |

インスタンスは **自分専用のデータ（count）を持ち続けます**。2つ目の `new OrderService(0.08)` を作れば、別の count・taxRate を持つ独立したオブジェクトになります。

### 要点：this が失われる理由を処理で見る

```ts
const create = service.create;
create(1000);
```

1行目で取り出しているのは **関数そのもの** だけで、「service のものである」という情報は付いてきません。2行目は誰のメソッドでもない普通の関数として呼ばれるので、`this` が undefined になり、`this.count` で TypeError になります。

```ts
const create2 = (amount: number) => service.create(amount);
```

アロー関数で包むと、呼ばれたときに `service.create(...)` という形で呼ぶので、this は service になります。

### 要点：なぜ依存を constructor で受け取るのか

```ts
class OrderService {
  constructor(private readonly repo: OrderRepository) {}
}

const prod = new OrderService(new DynamoOrderRepository());
const test = new OrderService(new InMemoryOrderRepository());
```

サービスの中で `new DynamoOrderRepository()` を直接書くと、テストでも本物の DynamoDB に接続してしまいます。**外から渡す形（依存性の注入）にすると、本番とテストで差し替えられます**（8-2 で詳しく）。
