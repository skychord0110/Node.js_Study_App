---
title: ログと監視：本番で困らないために
chapter: 5
order: 5
minutes: 5
summary: 構造化ログ、CloudWatch Logs Insights、相関 ID、Powertools for AWS Lambda の読み方
goals:
  - 構造化ログを出力できる
  - CloudWatch Logs Insights でログを検索・集計できる
  - 監視すべき主なメトリクスがわかる
keyPoints:
  - ログは JSON で項目を分けて出す
  - リクエスト ID や相関 ID を全ログに含める
  - 秘密情報・個人情報はログに出さない
  - Lambda は Errors・Duration・Throttles、SQS は滞留時間を見る
  - アラームが鳴ったときに絞り込める項目をログに入れておく
quiz:
  - question: ログを JSON（構造化ログ）で出す主な利点は？
    choices:
      - ログが短くなる
      - CloudWatch Logs Insights などで項目ごとに検索・集計できる
      - ログの料金が無料になる
      - 例外が発生しなくなる
    answer: 1
    explanation: "filter level = 'error' や stats count(*) by errorType のように、項目で絞り込み・集計できます。文字列を連結したログは検索しにくく、集計がほぼできません。"
  - question: Lambda のログで、あるリクエストの一連の処理を追うのに最も役立つ値は？
    choices: ["関数名", "リクエスト ID（awsRequestId）や相関 ID", "メモリサイズ", "リージョン"]
    answer: 1
    explanation: 同じ実行環境のログには別リクエストのログも混ざります。各ログにリクエスト ID（や上流から引き継いだ相関 ID）を含めると、1リクエスト分だけを抽出できます。
  - question: ログに出してはいけない情報は？
    choices: ["注文 ID", "処理時間", "パスワードやアクセストークン、個人情報", "エラーメッセージ"]
    answer: 2
    explanation: ログは多くの人や仕組みから参照されます。リクエスト全体をそのまま出すと秘密情報や個人情報が漏れやすいので、出す項目を選ぶかマスクします。
---

## 構造化ログ

```ts
// NG: 検索・集計しにくい
console.log("order " + orderId + " failed: " + err);

// OK: JSON で項目を分ける
console.log(JSON.stringify({
  level: "error",
  msg: "order failed",
  orderId,
  requestId: context.awsRequestId,
  error: { name: err.name, message: err.message, stack: err.stack },
}));
```

## CloudWatch Logs Insights で調べる

```
fields @timestamp, msg, orderId, error.message
| filter level = "error"
| sort @timestamp desc
| limit 50
```

```
stats count(*) by bin(5m)      -- 5分ごとの件数
| filter msg = "order failed"
```

Lambda は `REPORT` 行（実行時間・メモリ使用量・初期化時間）も自動で出すので、コールドスタートやメモリ不足の調査に使えます。

## Powertools for AWS Lambda（TypeScript）

実務のコードでよく見るライブラリです。

```ts
import { Logger } from "@aws-lambda-powertools/logger";
import { Metrics } from "@aws-lambda-powertools/metrics";
import { Tracer } from "@aws-lambda-powertools/tracer";

const logger = new Logger({ serviceName: "orders" });

export const handler = async (event, context) => {
  logger.addContext(context);            // requestId などを自動で付与
  logger.info("received", { orderId: event.orderId });
};
```

- Logger：構造化ログ＋リクエスト ID の自動付与
- Metrics：カスタムメトリクス（EMF 形式でログから CloudWatch メトリクス化）
- Tracer：X-Ray でサービス間の処理時間を可視化

## 監視の基本セット

| 何を | メトリクス |
|---|---|
| エラー | Lambda `Errors`、API Gateway / ALB の 5xx |
| 遅延 | `Duration`（p99）、ALB `TargetResponseTime` |
| 詰まり | SQS `ApproximateAgeOfOldestMessage` |
| 上限 | Lambda `Throttles`、`ConcurrentExecutions` |

インフラで作ったアラームが鳴ったとき、**ログのどの項目で絞り込めば原因に辿り着けるか** を意識してログを設計するのが、アプリとインフラの両方がわかる人の強みです。

## 詳しく解説

### 要点：構造化ログが調査を速くする理由

文字列のログは人間が読むには楽ですが、機械で絞り込めません。

| やりたいこと | 文字列ログ | JSON ログ |
|---|---|---|
| エラーだけ見る | "failed" を含む行を探す（誤検知あり） | `filter level = "error"` |
| 特定の注文を追う | 文字列検索 | `filter orderId = "o-123"` |
| 5分ごとの失敗件数 | 難しい | `stats count(*) by bin(5m)` |

CloudWatch Logs Insights は、ログが JSON なら **項目を自動で認識** して、SQL のように絞り込み・集計ができます。

### コードの処理を追う：Error を JSON にするときの落とし穴

```ts
const err = new Error("boom");
console.log(JSON.stringify({ error: err }));
console.log(JSON.stringify({ error: { name: err.name, message: err.message, stack: err.stack } }));
```

| 行 | 出力 |
|---|---|
| 2 | `{"error":{}}`（中身が消える） |
| 3 | `{"error":{"name":"Error","message":"boom","stack":"Error: boom\n at ..."}}` |

Error の name・message・stack は、JSON.stringify が対象にしない種類のプロパティ（列挙されないプロパティ）です。そのため 2行目のように **空のオブジェクトになってしまいます**。エラーをログに出すときは項目を明示的に取り出すか、Powertools の Logger のようにそれを自動でやってくれる仕組みを使います。

### コードの処理を追う：Logs Insights のクエリ

```
fields @timestamp, msg, orderId, error.message
| filter level = "error"
| sort @timestamp desc
| limit 50
```

| 行 | 処理 |
|---|---|
| 1 | 表示する項目を選ぶ。ネストした項目は `error.message` のようにドットでつなぐ |
| 2 | level が error の行だけに絞る |
| 3 | 新しい順に並べる |
| 4 | 先頭 50 件だけ表示する |

パイプ `|` で左から右へ処理をつなぐ考え方は、Linux のコマンドと同じです。

### 要点：REPORT 行の読み方

```
REPORT RequestId: 3f... Duration: 812.4 ms Billed Duration: 813 ms
Memory Size: 512 MB Max Memory Used: 498 MB Init Duration: 1203.7 ms
```

| 項目 | 読み取れること |
|---|---|
| Duration | ハンドラの実行時間。タイムアウト設定との余裕を見る |
| Max Memory Used | 設定値に近ければメモリ不足の予兆。メモリを増やすと CPU も増える |
| Init Duration | **この行があればコールドスタート**。ハンドラ外の処理が重いと長くなる |

アラームが鳴ったら「メトリクスで時間帯を特定 → その時間の error ログを絞る → requestId で1件の流れを追う」という順で調べると効率的です。
