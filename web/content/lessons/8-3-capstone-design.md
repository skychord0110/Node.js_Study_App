---
title: 総合演習：要件から設計して実装する
chapter: 8
order: 3
minutes: 8
summary: 「CSV 取り込みと通知」の要件を例に、基盤選定 → 構成 → コードの骨組みまでを一気に考える
goals:
  - 要件から実行基盤・構成を選べる
  - 失敗・再実行を考慮したコードの骨組みを書ける
  - 権限・タイムアウト・監視などの設計項目を洗い出せる
keyPoints:
  - まず実行時間・頻度・失敗時の扱いで基盤を選ぶ
  - SQS を挟むと再処理・DLQ・流量制御がしやすい
  - 書き込みは一意なキーで冪等にする
  - 責務（取り込みと通知）はイベントで分ける
  - 設計チェックリスト：権限・タイムアウト・同時実行・監視・テスト
quiz:
  - question: 要件「取り込み処理は1ファイル最大5分」「アップロードは1日数回」に最も合う構成は？
    choices:
      - 常時起動の ECS サービス
      - S3 イベント → SQS → Lambda（タイムアウト 10 分程度）
      - API Gateway → Lambda で同期処理
      - EC2 で cron
    answer: 1
    explanation: 頻度が低く15分以内に終わるので Lambda が適します。間に SQS を挟むと、失敗時の再処理・DLQ・同時実行数の制御がしやすくなります。API Gateway の同期呼び出しは29秒の上限があるので不向きです。
  - question: 取り込み途中で Lambda がタイムアウトし、SQS から同じメッセージが再配信された。データを壊さないための設計は？
    choices:
      - 再配信を無効にする
      - 行ごとに一意なキー（ファイル名＋行番号など）で PutItem し、何度書いても同じ結果になるようにする
      - タイムアウトを無制限にする
      - 取り込み前にテーブルを全削除する
    answer: 1
    explanation: 冪等な書き込みにしておけば、途中から再実行されても結果は同じです。全削除は他のデータや並行処理を壊します。
  - question: "「取り込み完了をメールで通知」を追加する場合、責務の分け方として良いのは？"
    choices:
      - 取り込み Lambda の最後でメール送信まで行う
      - 取り込み完了イベントを EventBridge（または SNS）に発行し、通知は別の Lambda が担当する
      - 利用者が手動で確認する
      - フロントエンドからメールを送る
    answer: 1
    explanation: 取り込みと通知を分けると、通知の失敗が取り込みのリトライ（二重取り込み）を引き起こさず、通知先の追加も取り込み側を触らずにできます。
---

## 要件

> 営業部が毎日数回、商品マスタの CSV（最大 5 万行）を S3 にアップロードする。
> 取り込んで DynamoDB の Products テーブルを更新し、完了したら担当者に通知したい。
> 不正な行があっても他の行は取り込み、エラー行は後で確認できるようにしたい。

## ステップ1：基盤を選ぶ（8-1 の観点）

| 観点 | 判断 |
|---|---|
| 実行時間 | 5万行 → BatchWrite で数分 → **Lambda で可**（15 分以内） |
| 頻度 | 1日数回 → 常時起動は不要 |
| 失敗時 | 再処理したい → **SQS を挟む** |

## ステップ2：構成

```
S3 (uploads/) ─通知→ SQS ─→ Lambda: import-products ─→ DynamoDB Products
                       └ DLQ        │
                                    ├→ S3 (errors/<file>.json) エラー行
                                    └→ EventBridge "ProductsImported" ─→ Lambda: notify ─→ SES / Slack
```

## ステップ3：コードの骨組み

```ts
// handlers/import-products.ts
export const handler = async (event: SQSEvent): Promise<SQSBatchResponse> => {
  const failures: { itemIdentifier: string }[] = [];
  for (const record of event.Records) {
    try {
      const s3Event = JSON.parse(record.body) as S3Event;
      for (const r of s3Event.Records ?? []) {
        const key = decodeURIComponent(r.s3.object.key.replace(/\+/g, " "));
        const result = await importService.importFile(r.s3.bucket.name, key);
        await events.publish("ProductsImported", { key, ...result });
      }
    } catch (err) {
      logger.error("import failed", { messageId: record.messageId, err });
      failures.push({ itemIdentifier: record.messageId });
    }
  }
  return { batchItemFailures: failures };
};
```

```ts
// services/import-service.ts
async importFile(bucket: string, key: string) {
  const rows = await this.storage.readCsv(bucket, key);   // CSV パーサーを使う
  const valid: Product[] = [];
  const errors: { line: number; reason: string }[] = [];
  rows.forEach((row, i) => {
    const parsed = ProductRow.safeParse(row);             // zod で行ごとに検証
    if (parsed.success) valid.push(parsed.data);
    else errors.push({ line: i + 2, reason: parsed.error.message });
  });
  await this.repo.batchPut(valid);                        // 25件ずつ、商品コードがキー＝冪等
  if (errors.length) await this.storage.writeJson(bucket, `errors/${key}.json`, errors);
  return { imported: valid.length, errors: errors.length };
}
```

## ステップ4：自分で決めるべきこと（チェックリスト）

- [ ] 必要な IAM 権限（s3:GetObject / PutObject、dynamodb:BatchWriteItem、events:PutEvents）
- [ ] Lambda タイムアウトと SQS 可視性タイムアウト（6倍）
- [ ] 同時実行数の上限（DynamoDB のキャパシティを守る）
- [ ] 監視：DLQ のメッセージ数、エラー行数のメトリクス
- [ ] テスト：service に偽の storage / repo を渡して、不正行の扱いを確認

## 演習

上の要件に「同じファイルが2回アップロードされたら、2回目は取り込まない」を追加するとしたら、どこに何を足しますか？（ヒント：6-3 冪等性）

## 詳しく解説

### 要点：なぜ S3 から直接 Lambda を呼ばずに SQS を挟むのか

| 観点 | S3 → Lambda 直接 | S3 → SQS → Lambda |
|---|---|---|
| 失敗時の再試行 | 非同期呼び出しで最大2回。その後は失敗先へ | maxReceiveCount まで再試行、その後 DLQ に残る |
| 失敗したファイルの確認 | 失敗先を設定していないと消える | DLQ を見れば一覧できる |
| 流量の調整 | アップロードが集中すると一斉に起動 | 同時実行数を絞って DynamoDB を守れる |
| 再処理 | 手動でイベントを作り直す | DLQ から元のキューに戻すだけ（redrive） |

「失敗したら再処理したい」「後から確認したい」という要件に対して、**キューを挟むことで失敗を「残る形」にできる** のがポイントです。

### コードの処理を追う：SQS の中に S3 イベントが入っている

```ts
for (const record of event.Records) {
  const s3Event = JSON.parse(record.body) as S3Event;
  for (const r of s3Event.Records ?? []) {
    const key = decodeURIComponent(r.s3.object.key.replace(/\+/g, " "));
    const result = await importService.importFile(r.s3.bucket.name, key);
    await events.publish("ProductsImported", { key, ...result });
  }
}
```

| 行 | 処理 | 中身 |
|---|---|---|
| 1 | SQS のメッセージを1件ずつ | `record.body` は文字列 |
| 2 | 文字列を parse すると **S3 のイベント** が出てくる | 封筒（SQS）の中に手紙（S3 イベント）が入っている |
| 3 | S3 イベントの中のレコード（ファイル）を順に | `?? []` は、S3 が送るテスト用イベント（Records が無い）への備え |
| 4 | キーを元に戻す（5-2） | |
| 5 | 取り込み本体は service に任せる | handler は変換と呼び出しだけ（8-2） |
| 6 | 完了を EventBridge に通知 | 通知の方法（メールか Slack か）は別の Lambda の関心事 |

### コードの処理を追う：不正な行を分けて集める

```ts
rows.forEach((row, i) => {
  const parsed = ProductRow.safeParse(row);
  if (parsed.success) valid.push(parsed.data);
  else errors.push({ line: i + 2, reason: parsed.error.message });
});
```

| 行 | 処理 |
|---|---|
| 2 | 1行ずつ zod で検証。**例外を投げない** safeParse なので、1行の不正で全体が止まらない |
| 3 | 正しい行は、型変換済みのデータとして valid に |
| 4 | 不正な行は行番号と理由を errors に。`i + 2` は「0始まりの添字」を「見出し行を1行目とする CSV の行番号」に直すため |

要件の「不正な行があっても他の行は取り込み、エラー行は後で確認できるように」が、この4行でそのまま実現されています。**要件の文章とコードの行を対応づけて読む** と、設計の意図がわかります。

### 要点：演習のヒントを具体化する

「同じファイルが2回アップロードされたら取り込まない」は、6-3 の `processOnce` がそのまま使えます。

| 決めること | 案 |
|---|---|
| 冪等キーに何を使うか | `bucket + key + ETag`（ETag は内容が同じなら同じ値。名前が同じでも中身が違えば別物として扱える） |
| どこでチェックするか | handler の5行目の前。service は「1ファイルを取り込む」ことだけに集中させる |
| 記録をいつ消すか | TTL で数日後に自動削除 |

商品コードをキーにした上書き（BatchWrite）なので、2回取り込んでもデータ自体は壊れません。それでも冪等キーを入れる価値があるのは、**通知が2回飛ぶ・処理コストが2倍かかる** のを防げるからです。
