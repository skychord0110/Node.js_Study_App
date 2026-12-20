---
title: プログラムが動くしくみと最初の1行
chapter: 1
order: 1
minutes: 6
summary: JavaScript と Node.js の関係、ファイルを実行する方法、console.log・文・コメントの基本
goals:
  - JavaScript・Node.js・TypeScript の関係を一言で説明できる
  - console.log で値を表示し、node コマンドでファイルを実行する流れがわかる
  - 文・セミコロン・コメントの書き方がわかる
keyPoints:
  - JavaScript は言語、Node.js はそれをサーバーで動かす実行環境、TypeScript は型を足した JavaScript
  - "node ファイル名.js でファイルを上から順に実行する"
  - "console.log(値) は値を表示する。動きを確かめる一番の道具"
  - "// は1行コメント、/* */ は複数行コメント"
quiz:
  - question: Lambda の「ランタイム nodejs22.x」の Node.js とは何か？
    choices:
      - プログラミング言語の名前
      - JavaScript をサーバー上で動かすための実行環境
      - AWS 専用のフレームワーク
      - データベース
    answer: 1
    explanation: 言語は JavaScript（または TypeScript）で、それを動かすエンジンが Node.js です。Java でいえば「Java 言語」と「JVM」の関係に近いです。
  - question: 次のコードを node で実行したときの出力は？
    code: |
      console.log("A");
      // console.log("B");
      console.log("C");
    choices: ["A B C", "A C", "B", "何も出力されない"]
    answer: 1
    explanation: "// から行末まではコメントなので実行されません。上から順に A、C が表示されます。"
  - question: TypeScript のファイル（.ts）について正しいものは？
    choices:
      - ブラウザや Node.js は .ts を常にそのまま理解できる
      - 型の情報を取り除いて JavaScript にしてから実行するのが基本
      - JavaScript とは全く別の言語で、文法も違う
      - Lambda では使えない
    answer: 1
    explanation: TypeScript は「JavaScript ＋ 型」です。ビルド（tsc や esbuild）で型を取り除いて JavaScript にしてから実行します。最近の Node.js は型を取り除いて直接実行する機能も持っています。
---

## 背景：3つの名前の関係

業務のコードを開くと、JavaScript・TypeScript・Node.js という言葉が混ざって出てきます。まず関係を整理しましょう。

| 名前 | 何か | Java でいうと |
|---|---|---|
| JavaScript | プログラミング言語 | Java 言語 |
| TypeScript | JavaScript に「型」を足した言語 | （Java は最初から型がある） |
| Node.js | JavaScript をサーバーで動かす実行環境 | JVM |

もともと JavaScript はブラウザの中だけで動く言語でした。Node.js の登場で、サーバー（Lambda や ECS のコンテナ）でも動かせるようになりました。

## 最初の1行

```js
console.log("Hello, Node.js!");
```

- `console.log(...)` は、かっこの中の値を表示する命令です（Java の `System.out.println`、Python の `print`）
- `"..."` は文字列（テキスト）です
- 行末の `;`（セミコロン）は「文の終わり」。省略しても動きますが、実務のコードでは付けることが多いです

Lambda で `console.log` すると、その内容は **CloudWatch Logs** に出ます。インフラ担当として見てきたログの正体は、これです。

## ファイルを実行する（PC で）

```bash
# hello.js というファイルに上のコードを保存して
node hello.js
# → Hello, Node.js!
```

Node.js はファイルを **上から順に1行ずつ** 実行します。`node` とだけ打つと対話モード（REPL）になり、1行ずつ試せます。

## コメント

```js
// 1行コメント：ここから行末までは無視される

/*
  複数行のコメント
*/

/**
 * 関数の説明（JSDoc）。エディタで関数にカーソルを合わせると表示される
 */
```

既存コードを読むときは、コメントよりも **コード自体が何をしているか** を確かめる習慣をつけましょう。コメントが古くなっていることはよくあります。

## やってみよう（PC で）

1. Node.js をインストールして `node -v` でバージョンを確認
2. `console.log(1 + 2);` を実行して `3` が表示されるのを確かめる
