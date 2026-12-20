---
title: 既存コードを安全に改修する
chapter: 8
order: 4
minutes: 6
summary: 影響範囲の調べ方、テストで守ってから変える手順、CDK diff と CI/CD でのリリースまで
goals:
  - 既存コードを改修する手順を説明できる
  - 影響範囲を tsc や git で調べられる
  - cdk diff でインフラ変更の危険を確認できる
keyPoints:
  - 読む → 守る（テスト）→ 変える → 確かめる → 出す
  - 型を変えたら tsc で壊れた呼び出し元を洗い出す
  - 新しい AWS 呼び出しには IAM 権限・タイムアウトの見直しがセット
  - データ形式の変更は新旧混在を前提に段階的に
  - cdk diff で replace や IAM の変更を必ず確認する
quiz:
  - question: 既存の Lambda に機能を追加する前に最初にやるべきことは？
    choices:
      - いきなりコードを書き換える
      - 現状の挙動を把握し、変更箇所に関わるテストがなければ先に現状の挙動を固定するテストを書く
      - 本番で試す
      - Node.js のバージョンを上げる
    answer: 1
    explanation: 先に「今の正しい挙動」をテストで固定しておくと、変更で既存機能を壊したときにすぐ気づけます。テストのない既存コードを触るときの基本手順です。
  - question: CDK で Lambda の環境変数を変更した。デプロイ前に確認すべきコマンドは？
    choices: ["cdk bootstrap", "cdk diff", "cdk destroy", "npm audit"]
    answer: 1
    explanation: cdk diff で、どのリソースがどう変わるか（特に置き換え Replace が発生しないか、IAM 権限が広がっていないか）を確認してからデプロイします。DynamoDB テーブルや RDS が置き換わるとデータが消える危険があります。
  - question: 関数の引数の型を変えた。影響範囲（呼び出し元）を最も確実に洗い出す方法は？
    choices:
      - 記憶に頼る
      - tsc（型チェック）を実行し、エラーになった箇所を確認する／エディタの「参照を検索」を使う
      - 本番のログを見る
      - コメントを読む
    answer: 1
    explanation: TypeScript の大きな利点です。型を変えると、合わない呼び出し元はすべてコンパイルエラーになります。npm run build（tsc）や npx tsc --noEmit を実行します。
---

## 改修の手順

1. **読む**：入口から処理を追い、変更箇所と影響範囲を特定（第7章の手順）
2. **守る**：変更箇所に関わるテストを確認。なければ現状の挙動を固定するテストを書く
3. **変える**：小さく変更 → `npx tsc --noEmit` と `npm test`
4. **確かめる**：ローカル実行・ステージング環境で確認
5. **出す**：PR → レビュー → CI → デプロイ → 監視

## 影響範囲の調べ方

```bash
git grep -n "createOrder"            # 呼び出し箇所
npx tsc --noEmit                     # 型を変えたら、壊れた呼び出し元が全部出る
git log -p --follow src/services/order-service.ts   # なぜ今の形になったか
```

AWS 側の影響も一緒に確認します。

- 新しい AWS API を呼ぶ → **IAM 権限の追加**が必要
- 処理時間が増える → **タイムアウト・メモリ**の見直し
- 新しい環境変数 → **全環境の設定**に追加

## 後方互換を意識する

```ts
// NG: 項目名を変えると、古いデータ・古いクライアントが壊れる
type Order = { totalAmount: number };     // 旧: amount

// OK: 段階的に移行：読み込みは両方に対応 → データ移行 → 古い方を削除
const amount = item.totalAmount ?? item.amount;
```

SQS のメッセージや DynamoDB のデータは、デプロイの前後で **古い形式と新しい形式が混在** します。

## インフラ変更は差分を見てから

```bash
npx cdk diff
```

- `[-] AWS::DynamoDB::Table` や `replace` の表示 → **データ消失の危険**。理由がわかるまでデプロイしない
- IAM の変更は `IAM Statement Changes` の表で確認

## CI/CD の典型

```yaml
# .github/workflows/deploy.yml（例）
- run: npm ci
- run: npx tsc --noEmit
- run: npm test
- run: npx cdk deploy --require-approval never
```

このアプリ自体も `.github/workflows/` で「テスト → ビルド → 公開」を自動化しています。読んでみましょう。

## 詳しく解説

### 要点：改修で一番怖いのは「動いているものを壊す」こと

新しく作るときと違い、改修では **今の挙動に依存している誰か**（他の機能、他のチーム、古いデータ、古いバージョンのアプリ）がいます。だから手順の2番目「守る」が重要です。テストが無い箇所を変えるときは、まず今の挙動をそのままテストに書き写し（特性テスト）、それが通ることを確かめてから変更します。

### コードの処理を追う：項目名を安全に変える

`amount` を `totalAmount` に変えたいとき、一度に変えずに段階を踏みます。

```ts
type StoredOrder = { amount?: number; totalAmount?: number };

function readAmount(item: StoredOrder): number {
  return item.totalAmount ?? item.amount ?? 0;
}

function toStored(order: { totalAmount: number }): StoredOrder {
  return { totalAmount: order.totalAmount, amount: order.totalAmount };
}
```

| 段階 | デプロイする内容 | DB にあるデータ |
|---|---|---|
| 1 | 読み込みを両対応にする（4行目）。書き込みは両方の項目に書く（8行目） | 古い形式と新しい形式が混在 |
| 2 | 古いデータを一括で移行するスクリプトを流す | すべて totalAmount を持つ |
| 3 | 書き込みから amount を外す | |
| 4 | 読み込みから amount を外す | |

4行目の `??` は「左が null か undefined なら右を使う」なので、新しい項目があればそれを、無ければ古い項目を、どちらも無ければ 0 を使います。段階1で両方に書いておくのは、**デプロイ途中に古いバージョンのタスクや Lambda が残っていても** 読めるようにするためです。ECS のローリング更新中は、新旧のコードが同時に動いています。

### 要点：`tsc --noEmit` で影響範囲を出す

```ts
// 変更前
export function createOrder(itemId: string, quantity: number) { /* ... */ }
// 変更後
export function createOrder(input: { itemId: string; quantity: number; note?: string }) { /* ... */ }
```

この変更のあと `npx tsc --noEmit` を実行すると、古い呼び方 `createOrder("A", 2)` をしている箇所が **すべてエラーとして一覧** されます。`--noEmit` は「JS を出力せず型チェックだけする」指定です。TypeScript を使う大きな利点の1つが、この「変更の影響を機械に洗い出させる」ことです。

### コードの処理を追う：`cdk diff` の読み方

```text
Resources
[~] AWS::Lambda::Function ImportFn
 └─ [~] Timeout
     ├─ [-] 30
     └─ [+] 120
[-] AWS::DynamoDB::Table Products  destroy
[+] AWS::DynamoDB::Table Products2
```

| 記号 | 意味 | この例での判断 |
|---|---|---|
| `[~]` | 変更（その場で更新） | タイムアウトを 30→120 秒。SQS の可視性タイムアウトも見直す |
| `[-]` | 削除 | **テーブルが消える**。データ消失の危険があるので止まる |
| `[+]` | 追加 | 新しいテーブル。上と合わせると「作り直し」になっている |

CDK でリソースの論理 ID（コード上の名前）を変えると、このように「削除して新規作成」と判定されることがあります。DynamoDB や RDS のようなデータを持つリソースでは、`removalPolicy: RETAIN` を付けておく、論理 ID を変えない、といった備えが重要です。インフラの経験がそのまま活きる場面です。

## 修了おめでとうございます

ここまでで、Lambda / ECS 上の Node.js アプリを **読む → 書く → 設計して改修する** ための土台がそろいました。次は案件のリポジトリで、

1. `package.json` の scripts と依存を読む
2. 入口（handler / server.ts）から1つの機能を最後まで追う
3. 小さな修正をテスト付きで出してみる

を実践してみてください。
