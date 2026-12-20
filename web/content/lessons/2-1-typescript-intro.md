---
title: TypeScript 入門：型注釈とコンパイル
chapter: 2
order: 1
minutes: 6
summary: なぜ型を付けるのか、変数・引数・戻り値への型注釈、型推論、tsc によるチェックの流れ
goals:
  - TypeScript を使う理由（バグの早期発見・読みやすさ）を説明できる
  - 変数・引数・戻り値の型注釈を読み書きできる
  - 型推論と、型チェックがいつ行われるかがわかる
keyPoints:
  - "型注釈は 名前: 型 の形。function f(a: number): string"
  - 書かなくても TypeScript が型を推論してくれる（const x = 1 は number）
  - 型チェックはビルド時（tsc）に行われ、実行時には型は消える
  - 配列は number[] や string[]、無いかもしれない値は string | undefined
  - any は型チェックを放棄するので避け、わからない値は unknown にする
quiz:
  - question: 次のコードを tsc でチェックするとどうなる？
    code: |
      function add(a: number, b: number): number {
        return a + b;
      }
      add(1, "2");
    choices:
      - "\"12\" が返る"
      - 3 が返る
      - コンパイルエラーになる（"2" は number ではない）
      - 実行時に例外になる
    answer: 2
    explanation: 型注釈と合わない引数を渡すと、実行する前のビルド時にエラーとして教えてくれます。これが TypeScript の最大の価値です。
  - question: "const port = 3000; の port の型は？（型注釈なし）"
    choices: ["any", "number（型推論）", "string", "型が無い"]
    answer: 1
    explanation: TypeScript は代入された値から型を推論します。すべてに型注釈を書く必要はなく、関数の引数と戻り値など「境界」に書くのが一般的です。
  - question: TypeScript の型が実行時に消えることで注意すべき点は？
    choices:
      - 特に無い
      - API から受け取った JSON に型を付けても、中身が本当にその形かは保証されない
      - 実行が遅くなる
      - Lambda では型が残る
    answer: 1
    explanation: 型は「プログラマの約束」で、外から届くデータは守ってくれません。外部入力は実行時に検証します（4-3 の zod）。
---

## 背景：なぜ型が必要か

JavaScript は型を気にせず書ける反面、`undefined.name` のような間違いが **実行するまでわからない** 言語です。Lambda なら本番でエラーになって初めて気づきます。

TypeScript は JavaScript に型を足し、**実行前（ビルド時）に間違いを見つける** 仕組みです。実務の Node.js プロジェクトの多くは TypeScript で書かれています。Java を学んだことがあれば、むしろ馴染みやすいはずです。

## 型注釈の書き方

```ts
const region: string = "ap-northeast-1";
let retry: number = 0;
const enabled: boolean = true;
const ids: string[] = ["a", "b"];               // 文字列の配列
let token: string | undefined;                  // 文字列 か undefined

function calcTax(price: number, rate: number = 0.1): number {
  return Math.round(price * rate);
}

const toUpper = (s: string): string => s.toUpperCase();
```

Java は `String region`（型が前）、TypeScript は `region: string`（型が後ろ）です。

## 型推論：全部に書かなくていい

```ts
const count = 10;             // number と推論
const names = ["a", "b"];     // string[] と推論
const total = calcTax(1000, 0.1); // 戻り値の型から number と推論
```

エディタで変数にカーソルを合わせると、推論された型が表示されます。**読めない型があったらカーソルを合わせる** のが TypeScript コードを読むコツです。

## いつチェックされるか

```
.ts ファイル ──tsc（型チェック＋変換）──▶ .js ファイル ──node で実行
              ↑ ここでエラーが出る        ↑ 型の情報はもう無い
```

```bash
npx tsc --noEmit   # 型チェックだけ行う（CI でよく使う）
```

Lambda のビルドで使われる esbuild は「型を消すだけ」でチェックはしないので、CI で別途 `tsc --noEmit` を走らせるのが定石です。

## any と unknown

```ts
let a: any = JSON.parse(text);     // 何でもあり。チェックされないので危険
let u: unknown = JSON.parse(text); // 何かわからない。使う前に確認が必要（安全）
```

既存コードに `any` が多い場所は、型の守りが無い＝バグが潜みやすい場所です。

## 詳しく解説

### コードの処理を追う：型チェックが見つけるバグ

```ts
type Order = { id: string; amount: number; coupon?: string };

function applyCoupon(order: Order): number {
  if (order.coupon === "HALF") {
    return order.amount / 2;
  }
  return order.amount;
}

applyCoupon({ id: "o1", amount: "1000" });
applyCoupon({ id: "o2", amount: 1000, coupon: "HALF" });
```

| 行 | tsc の判定 | 理由 |
|---|---|---|
| 1 | - | Order の形を定義。coupon は `?` 付きなので省略可 |
| 3 | - | 引数は Order、戻り値は number と宣言 |
| 11 | **エラー** | amount に文字列 "1000" を渡している（number が必要） |
| 12 | OK | すべての項目が型どおり |

JavaScript のままだと 11行目は実行できてしまい、`"1000" / 2` が `500` になったり、比較で予想外の結果になったりします。**TypeScript は実行前にこれを止めてくれます。**

### 要点：型注釈を書く場所・書かない場所

```ts
export async function getOrder(id: string): Promise<Order | undefined> {
  const res = await doc.send(new GetCommand({ TableName: TABLE, Key: { id } }));
  const item = res.Item as Order | undefined;
  return item;
}
```

- 1行目：**関数の引数と戻り値には書く**（他のファイルから使われる「境界」なので）
- 2行目：`res` には書かない（SDK の型から推論される）
- 3行目：`as Order` は「この値は Order だと **私が保証する**」という宣言（型アサーション）。チェックではないので、DB の中身が違えば実行時に壊れます

> `as` が多いコードは「型で守られていない場所」です。読むときに注意して見ましょう。

### 要点：esbuild と tsc の役割分担

| ツール | 型チェック | JS への変換 | 速さ |
|---|---|---|---|
| tsc | する | する | 遅め |
| esbuild（CDK の NodejsFunction など） | **しない** | する | とても速い |

CDK の `NodejsFunction` は esbuild を使うので、**型エラーがあってもデプロイできてしまいます**。CI で `tsc --noEmit` を必ず実行する理由です。
