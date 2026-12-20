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
