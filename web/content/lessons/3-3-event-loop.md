---
title: イベントループ ― シングルスレッドで並行処理する仕組み
chapter: 3
order: 3
minutes: 6
summary: Node.jsが1スレッドで大量のI/Oを捌ける理由と、ブロッキングの危険性を理解する
goals:
  - Node.js が1スレッドで多くのリクエストを処理できる理由を説明できる
  - 同期処理・Promise・タイマーの実行順を予想できる
  - イベントループを塞ぐ処理の危険性がわかる
keyPoints:
  - JavaScript を実行するスレッドは1本だけ
  - I/O 待ちの間にイベントループが他の処理を進める
  - 実行順は 同期処理 → マイクロタスク（Promise）→ タイマー
  - 重い同期処理（巨大 JSON・同期 I/O）は全リクエストを止める
  - Lambda は1実行環境1リクエストなので、遅さはそのまま実行時間と課金になる
quiz:
  - question: 次のコードの出力順は？
    code: |
      console.log("A");
      setTimeout(() => console.log("B"), 0);
      Promise.resolve().then(() => console.log("C"));
      console.log("D");
    choices: ["A B C D", "A D B C", "A D C B", "A C D B"]
    answer: 2
    explanation: 同期処理（A, D）が先に全部実行されます。その後、Promise のコールバック（マイクロタスク）が setTimeout（タイマー）より優先されるので C → B です。
  - question: ECS 上の Express サーバーで、あるリクエストが巨大な JSON を同期的に 3 秒かけて処理している。この間、他のリクエストはどうなる？
    choices:
      - 別スレッドで並行して処理される
      - 3 秒間ほぼ何も処理されず待たされる
      - Node.js が自動でワーカーを増やす
      - タイムアウトエラーで即座に失敗する
    answer: 1
    explanation: JavaScript の実行は1スレッドです。CPU を使う同期処理がイベントループを塞ぐと、他のリクエストは全部待たされます。ヘルスチェック失敗でタスクが落とされる原因にもなります。
  - question: Node.js が DB 問い合わせ中に他のリクエストを処理できる理由は？
    choices:
      - リクエストごとにスレッドを作るから
      - I/O の完了を待つ間、イベントループが別の処理を進めるから
      - DB ドライバが結果をキャッシュしているから
      - V8 が自動で並列化するから
    answer: 1
    explanation: I/O（ネットワーク・ファイル）は OS や libuv に任せ、完了したらコールバックが呼ばれます。待っている間 JavaScript のスレッドは空いているので、他の処理を進められます。
---

## Java との違い

Java の典型的な Web サーバー（Tomcat など）は **1リクエスト = 1スレッド** です。DB を待つ間、そのスレッドは止まっています。

Node.js は **JavaScript を実行するスレッドが1本だけ** です。それでも大量のリクエストを捌けるのは、待ち時間に別の仕事をするからです。

## イベントループのイメージ

```
┌─> 1. タイマー（setTimeout の期限切れ）
│   2. I/O の完了通知（DB応答、HTTP応答など）
│   3. setImmediate
└── 各段階の合間に「マイクロタスク」（Promise の then / await の続き）を全部処理
```

厨房に料理人が1人だけいて、オーブン（I/O）に入れたら焼き上がりを待たずに次の注文に取りかかる、と考えるとわかりやすいです。

## ブロッキングは厳禁

```ts
app.get("/report", (req, res) => {
  const data = fs.readFileSync("/big.csv");   // NG: 同期 I/O：全員待たされる
  const result = heavyCalc(data);             // NG: 重い CPU 処理も同じ
  res.json(result);
});
```

- ファイル・ネットワークは非同期版（`fs.promises.readFile` など）を使う
- 重い計算は Worker Threads、別サービス、あるいは Lambda に逃がす

## Lambda ではどうなる？

Lambda は **1実行環境が同時に1リクエストだけ** を処理します。同時リクエストが増えると実行環境の数が増えます。そのため「他のリクエストを塞ぐ」問題は起きにくいですが、処理時間はそのまま課金とタイムアウトに直結します。
