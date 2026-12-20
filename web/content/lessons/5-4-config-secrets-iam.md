---
title: 設定・秘密情報・IAM 権限
chapter: 5
order: 4
minutes: 5
summary: 環境変数、SSM パラメータストア / Secrets Manager の取得とキャッシュ、実行ロールの最小権限
goals:
  - 設定・秘密情報の置き場所を使い分けられる
  - Secrets Manager の値を取得してキャッシュできる
  - コードから必要な IAM 権限を洗い出せる
keyPoints:
  - 普通の設定は環境変数、秘密情報は Secrets Manager / SSM SecureString
  - 秘密情報はハンドラ外でキャッシュして取得回数を減らす
  - send(new XxxCommand) の一覧 ＝ 必要な IAM アクションの一覧
  - AccessDenied は実行ロールのポリシーとリソース ARN を確認
  - 設定は起動時にまとめて検証する
quiz:
  - question: DB のパスワードを Lambda で扱う方法として最も適切なものは？
    choices:
      - コードに直接書く
      - 環境変数に平文で入れ、誰でも見られる状態にする
      - Secrets Manager に置き、実行ロールに読み取り権限を与えて起動時に取得・キャッシュする
      - S3 に置いた設定ファイルから毎リクエスト読む
    answer: 2
    explanation: 秘密情報はコードや平文の環境変数に置かず、Secrets Manager か SSM の SecureString に置きます。ハンドラの外でキャッシュすれば API 呼び出し回数とレイテンシを抑えられます。Parameters and Secrets Lambda Extension を使う方法もあります。
  - question: Lambda が DynamoDB に書き込もうとして AccessDeniedException が出た。まず確認するのは？
    choices:
      - Lambda のメモリ設定
      - 実行ロールの IAM ポリシーに dynamodb:PutItem と対象テーブルの ARN があるか
      - VPC の設定
      - Node.js のバージョン
    answer: 1
    explanation: AWS SDK はコードではなく実行ロールの権限で動きます。エラーメッセージにはアクション名とリソース ARN が出るので、それをポリシーと照合します。
  - question: 環境ごと（dev / prod）に変わる値の扱いとして良いものは？
    choices:
      - コード内で if (env === 'prod') と分岐して値を書く
      - 環境変数やパラメータストアから注入し、コードは同じものを使う
      - 環境ごとにブランチを分ける
      - 毎回手で書き換えてデプロイする
    answer: 1
    explanation: 「コードは1つ、設定は外から注入」が原則です（The Twelve-Factor App）。CDK なら環境ごとに environment を変えて同じコードをデプロイします。
---

## 3種類の設定の置き場所

| 種類 | 例 | 置き場所 |
|---|---|---|
| ただの設定 | テーブル名、ログレベル | 環境変数 |
| 共有・変更されうる設定 | 外部 API の URL、機能フラグ | SSM パラメータストア |
| 秘密情報 | DB パスワード、API キー | Secrets Manager / SSM SecureString |

## 秘密情報を取得してキャッシュする

```ts
import { GetSecretValueCommand, SecretsManagerClient } from "@aws-sdk/client-secrets-manager";

const sm = new SecretsManagerClient({});
let cached: Promise<{ apiKey: string }> | undefined;

function getSecret() {
  // Promise ごとキャッシュ：同時に呼ばれても API 呼び出しは1回
  cached ??= sm
    .send(new GetSecretValueCommand({ SecretId: process.env.SECRET_ID }))
    .then((r) => JSON.parse(r.SecretString!));
  return cached;
}

export const handler = async () => {
  const { apiKey } = await getSecret();
  // ...
};
```

このアプリの参考実装 `examples/aws-lambda/lambda/shared/vapid.ts` が同じパターンです（失敗時にキャッシュを捨てる工夫つき）。

## IAM：コードと権限は必ずセットで見る

```ts
await doc.send(new QueryCommand({ TableName: "Orders", ... }));
// → 実行ロールに dynamodb:Query が Orders テーブル（とインデックス）に対して必要
```

- コードの `send(new XxxCommand)` を全部探す → 必要なアクションの一覧になる
- CDK なら `table.grantReadData(fn)` のように最小権限を簡単に付けられる
- `"Action": "*"` は避ける

## 起動時にまとめて検証する

```ts
function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not set`);
  return v;
}
const config = {
  tableName: requireEnv("TABLE_NAME"),
  logLevel: process.env.LOG_LEVEL ?? "info",
};
```

設定漏れがあるとコールドスタート時にすぐ失敗するので、デプロイ直後に気づけます。

## 詳しく解説

### 要点：なぜ秘密情報を環境変数に直接入れないのか

Lambda の環境変数は、コンソールや `GetFunctionConfiguration` の権限があれば誰でも平文で読めます。CloudFormation のテンプレートや CDK のコードにも残ります。Secrets Manager に置けば、

- 読める人を IAM で絞れる（`secretsmanager:GetSecretValue`）
- 誰がいつ読んだか CloudTrail に残る
- ローテーション（定期的な値の差し替え）ができる

という利点があります。その代わり、取得のための API 呼び出しと、そのキャッシュをコードで書く必要があります。

### コードの処理を追う：Promise ごとキャッシュする

```ts
let cached: Promise<{ apiKey: string }> | undefined;

function getSecret() {
  cached ??= sm
    .send(new GetSecretValueCommand({ SecretId: process.env.SECRET_ID }))
    .then((r) => JSON.parse(r.SecretString!));
  return cached;
}
```

| 呼び出し | `cached` の状態 | 3行目の動き | API 呼び出し |
|---|---|---|---|
| 1回目 | undefined | `??=` の右辺を実行し、**完了前の Promise** を代入 | 1回 |
| 1回目の完了前に2回目 | 処理中の Promise | 既に値があるので何もしない。同じ Promise を返す | 0回 |
| 3回目以降 | 完了済みの Promise | 同上。await すると即座に値が取れる | 0回 |

`??=` は「左辺が null か undefined のときだけ代入する」演算子です。**値ではなく Promise をキャッシュする** のがポイントで、値をキャッシュする書き方だと、取得が終わる前に来た呼び出しがそれぞれ API を叩いてしまいます。

### 要点：キャッシュの弱点と対策

このままだと、取得に一度失敗すると **失敗した Promise がキャッシュに残り続け**、実行環境が破棄されるまで毎回失敗します。参考実装の `vapid.ts` のように、失敗時にキャッシュを捨てるのが安全です。

```ts
cached ??= load().catch((err) => {
  cached = undefined; // 次の呼び出しで取り直す
  throw err;
});
```

また、ローテーションで値が変わっても古い値を使い続けるので、実務では「5分たったら取り直す」などの有効期限を付けることもあります。

### コードの処理を追う：起動時の検証

```ts
function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not set`);
  return v;
}
const config = { tableName: requireEnv("TABLE_NAME") };
```

| 行 | 処理 |
|---|---|
| 2 | 環境変数は必ず **文字列か undefined**。数値が欲しければ自分で変換する |
| 3 | 未設定ならその場で例外。ハンドラの外で呼ぶので INIT で失敗する |
| 4 | 戻り値の型が `string` に確定するので、以降 `!` を書かずに済む |

未設定のまま動き続け、DynamoDB に `TableName: undefined` を送って分かりにくいエラーになるより、起動直後に「TABLE_NAME is not set」と明確に失敗する方が、原因の特定がずっと早くなります。
