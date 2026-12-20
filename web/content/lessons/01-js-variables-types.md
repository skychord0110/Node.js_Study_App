---
title: 変数・型・関数 ― Java/Pythonと比べてみる
track: js-basics
order: 1
minutes: 5
summary: const/let、TypeScriptの型注釈、アロー関数をJava・Pythonと対比で押さえる
quiz:
  - question: 再代入しない変数を宣言するとき、まず選ぶべきキーワードは？
    choices: ["var", "let", "const", "final"]
    answer: 2
    explanation: 基本は const、再代入が必要なときだけ let。var は関数スコープで事故の元なので新しいコードでは使いません。final は Java のキーワードです。
  - question: 次のコードの出力は？
    code: |
      const user = { name: "Sato" };
      user.name = "Suzuki";
      console.log(user.name);
    choices: ["Sato", "Suzuki", "TypeError になる", "undefined"]
    answer: 1
    explanation: const が禁止するのは「変数への再代入」だけです。オブジェクトの中身は変更できます。Java の final 参照と同じ考え方です。
  - question: TypeScript の型注釈について正しいものは？
    choices:
      - 実行時に型チェックされ、違反すると例外になる
      - コンパイル時だけのチェックで、実行される JavaScript からは消える
      - Lambda ではランタイムが型を検証してくれる
      - Python の型ヒントと違い、書かないとコンパイルできない
    answer: 1
    explanation: TypeScript の型はビルド時に消えます。外部入力（API のリクエストボディなど）は実行時に別途バリデーションが必要です。ここが実務でよくハマる点です。
---

## 変数宣言：`const` と `let`

```ts
const region = "ap-northeast-1"; // 再代入不可（基本はこれ）
let retry = 0;                   // 再代入する時だけ let
retry++;
```

| | Java | Python | TypeScript |
|---|---|---|---|
| 再代入不可 | `final String s` | （慣習のみ） | `const s` |
| 再代入可 | `String s` | `s = ...` | `let s` |

`var` は古い書き方です。読めれば十分で、自分では使いません。

## 型注釈

```ts
const port: number = 3000;
function add(a: number, b: number): number {
  return a + b;
}
```

Python の型ヒント `def add(a: int, b: int) -> int:` とほぼ同じ見た目です。ただし **TypeScript の型はビルド時に消えます**。実行されるのはただの JavaScript です。

## 関数の書き方は2通り

```ts
function greet(name: string) {
  return `Hello, ${name}`;
}

const greet2 = (name: string) => `Hello, ${name}`; // アロー関数
```

実務コードではアロー関数が多く登場します。`=>` の右側が式1つなら `return` を省略できます。文字列中の `${...}` はテンプレート文字列で、Python の f-string に相当します。

## ポイント

- 迷ったら `const`
- 型はビルド時チェック。実行時の入力チェックは別物
- `(x) => ...` を見たら「関数だ」と読めればOK
