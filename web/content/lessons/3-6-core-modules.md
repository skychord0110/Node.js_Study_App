---
title: 標準モジュールと環境変数
chapter: 3
order: 6
minutes: 5
summary: fs/promises・path・process.env・Buffer など、実務でよく出る Node.js 標準機能を押さえる
goals:
  - fs / path / crypto など標準モジュールの使いどころがわかる
  - process.env で環境変数を読み、型変換と検証ができる
  - Lambda / ECS でのファイルやシグナルの扱いがわかる
keyPoints:
  - "標準モジュールは node: を付けて import する"
  - ファイル操作は fs/promises（非同期版）を使う
  - 環境変数は常に文字列。数値は Number() で変換し、起動時に検証する
  - Lambda で書き込めるのは /tmp だけ
  - ECS のタスク停止時には SIGTERM が届く
quiz:
  - question: 環境変数 TABLE_NAME を読む正しいコードは？
    choices:
      - "env.TABLE_NAME"
      - "process.env.TABLE_NAME"
      - "System.getenv('TABLE_NAME')"
      - "os.environ['TABLE_NAME']"
    answer: 1
    explanation: Node.js では process.env です。値は必ず string か undefined なので、数値として使うなら Number() で変換し、未設定時の扱いも決めておきます。
  - question: "process.env.TIMEOUT_MS が \"3000\" のとき、process.env.TIMEOUT_MS + 1000 の結果は？"
    choices: ["4000", "\"30001000\"", "NaN", "エラー"]
    answer: 1
    explanation: "環境変数は常に文字列なので、+ は文字列結合になります。Number(process.env.TIMEOUT_MS) で数値にしてから計算します。設定値の型変換忘れはよくある不具合です。"
  - question: Lambda で一時ファイルを書き込める場所は？
    choices: ["カレントディレクトリ", "/tmp", "/var/task", "どこにも書けない"]
    answer: 1
    explanation: Lambda で書き込めるのは /tmp だけです（デフォルト 512MB、最大 10GB）。コードが置かれる /var/task は読み取り専用です。実行環境が再利用されると /tmp の中身が残ることにも注意します。
---

## import の書き方

標準モジュールは `node:` を付けて読み込むのが今の流儀です。

```ts
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
```

## よく使うもの

```ts
// ファイル（必ず promises 版 = 非同期）
const text = await readFile("/tmp/input.csv", "utf8");
await writeFile("/tmp/out.json", JSON.stringify(data));

// パス操作（OS ごとの区切り文字の違いを吸収）
const file = path.join("/tmp", "reports", `${date}.csv`);

// ID 生成
const id = randomUUID(); // "3b241101-e2bb-4255-8caf-4136c566a962"

// バイナリ（S3 オブジェクトや base64 の変換で登場）
const b64 = Buffer.from("hello").toString("base64");
const original = Buffer.from(b64, "base64").toString("utf8");
```

## 環境変数：process.env

```ts
const TABLE = process.env.TABLE_NAME;            // string | undefined
const PORT = Number(process.env.PORT ?? "3000");  // 数値にするなら変換
if (!TABLE) throw new Error("TABLE_NAME is required"); // 起動時に必ずチェック
```

- Lambda：関数の「環境変数」設定 / CDK の `environment`
- ECS：タスク定義の `environment` / `secrets`
- 値は **常に文字列**。起動時に検証しておくと、設定ミスにすぐ気づける

## process のその他

```ts
process.exit(1);                 // 異常終了（ECS ではタスク停止になる）
process.on("SIGTERM", () => {}); // 停止シグナル（ECS のタスク停止時に届く）
process.memoryUsage();           // メモリ使用量（リーク調査）
```

## インフラ視点のポイント

- Lambda の書き込み可能領域は `/tmp` だけ
- ECS は読み取り専用ルートファイルシステムにしている場合、書き込み先をボリュームで用意する

## 詳しく解説

### コードの処理を追う：設定を起動時に検証する

```ts
function loadConfig() {
  const tableName = process.env.TABLE_NAME;
  const timeoutMs = Number(process.env.TIMEOUT_MS ?? "3000");
  if (!tableName) throw new Error("TABLE_NAME is required");
  if (!Number.isInteger(timeoutMs) || timeoutMs <= 0) {
    throw new Error(`TIMEOUT_MS is invalid: ${process.env.TIMEOUT_MS}`);
  }
  return { tableName, timeoutMs } as const;
}

export const config = loadConfig();
```

| 環境変数 | 3行目の timeoutMs | 結果 |
|---|---|---|
| TIMEOUT_MS 未設定 | Number("3000") → 3000 | OK |
| TIMEOUT_MS="5000" | 5000 | OK |
| TIMEOUT_MS="5s" | NaN | 6行目でエラー |
| TABLE_NAME 未設定 | - | 4行目でエラー |

11行目はモジュールのトップレベルなので、**Lambda ならコールドスタート時、ECS ならコンテナ起動時に1回だけ** 実行されます。設定ミスがあれば最初のリクエストですぐに失敗し、CloudWatch Logs にどの変数が悪いかが出ます。リクエストの途中で設定値が NaN だと気づくより、ずっと早く原因にたどり着けます。

### 要点：path.join を使う理由

```ts
path.join("/tmp", "reports/", "/2026-12.csv");
```

結果は `/tmp/reports/2026-12.csv` です。文字列の連結（`"/tmp" + "/" + name`）だと、区切り文字が重複したり抜けたりします。path.join は余分な `/` を整理し、OS ごとの区切り文字の違いも吸収します。

### 要点：Buffer は「バイト列」

```ts
const text = "日本";
const buf = Buffer.from(text, "utf8");
console.log(buf.length);
console.log(buf.toString("base64"));
```

- 3行目：`6`（UTF-8 では日本語1文字が3バイト。文字数の 2 ではない）
- 4行目：`"5pel5pys"`（バイト列を base64 文字列に）

API Gateway のバイナリ対応（`isBase64Encoded`）や S3 オブジェクトの扱いでは、「文字列」と「バイト列」を区別する必要があります。サイズ制限（例：Lambda のレスポンス 6MB）もバイト数で数えられます。
