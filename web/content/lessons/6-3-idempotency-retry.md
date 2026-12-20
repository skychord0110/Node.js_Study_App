---
title: 冪等性とリトライ
chapter: 6
order: 3
minutes: 6
summary: 「同じ処理が2回来ても壊れない」作り方と、指数バックオフ付きリトライの考え方
goals:
  - 冪等性の意味と必要な理由を説明できる
  - 冪等キーで重複処理を防ぐ仕組みを作れる
  - 指数バックオフ付きリトライの考え方がわかる
keyPoints:
  - 分散システムでは重複実行が起きる前提で作る
  - 冪等 ＝ 何回実行しても1回と同じ結果
  - 処理済み ID を条件付きで記録し、重複ならスキップする
  - リトライは一時的な失敗（429・503・タイムアウト）だけ
  - 間隔は指数的に伸ばし、ランダムな揺らぎを加える
quiz:
  - question: 冪等（べきとう）な処理とは？
    choices:
      - 必ず1回しか実行されない処理
      - 同じ入力で何回実行しても、結果が1回実行したときと同じになる処理
      - 非同期で実行される処理
      - エラーが起きない処理
    answer: 1
    explanation: 分散システムでは「1回だけ実行」を保証するのは困難です。代わりに、重複して実行されても結果が変わらないように作ります。SQS（標準キュー）や非同期 Lambda は重複配信がありうる前提です。
  - question: 決済 API を呼ぶ Lambda を冪等にする方法として適切なのは？
    choices:
      - タイムアウトを長くする
      - 処理済みのイベント ID を DynamoDB に条件付きで記録し、既に記録があればスキップする
      - リトライを無効にするだけで十分
      - ログを増やす
    answer: 1
    explanation: "attribute_not_exists 条件で「このイベント ID を処理中/処理済み」と記録できた場合だけ処理します。2回目は ConditionalCheckFailedException になるので重複と判断できます。Powertools の Idempotency ユーティリティも同じ仕組みです。"
  - question: リトライの間隔を「1秒、2秒、4秒…」と伸ばし、さらにランダムな揺らぎを加える理由は？
    choices:
      - コードを短くするため
      - 障害中のサービスに大量のリトライが同時に押し寄せて、復旧を妨げるのを防ぐため
      - 料金を下げるため
      - 必須の仕様だから
    answer: 1
    explanation: 指数バックオフ＋ジッターです。全クライアントが同じ間隔で一斉にリトライすると、復旧しかけたサービスを再び落とします。AWS SDK は既定でこの方式のリトライを行います。
---

## なぜ重複が起きるのか

- SQS 標準キュー：**少なくとも1回** 配信（まれに2回）
- 非同期 Lambda：失敗時に自動で再試行（成功していたのにタイムアウト扱い、もありうる）
- クライアント：レスポンスが返る前にタイムアウトして再送

「たまにしか起きない」ので、テストでは見つからず **本番で二重決済・二重メール** になります。

## 冪等キーで重複を弾く

```ts
async function processOnce(eventId: string, fn: () => Promise<void>) {
  try {
    await doc.send(new PutCommand({
      TableName: "ProcessedEvents",
      Item: { id: eventId, expiresAt: Math.floor(Date.now() / 1000) + 7 * 86400 }, // TTL で自動削除
      ConditionExpression: "attribute_not_exists(id)",
    }));
  } catch (err) {
    if ((err as Error).name === "ConditionalCheckFailedException") {
      console.log(JSON.stringify({ msg: "duplicate, skipped", eventId }));
      return;
    }
    throw err;
  }
  await fn();
}
```

※ 処理途中で失敗した場合に記録を消す・状態を持たせる、などの考慮も必要です。実務では Powertools の `makeIdempotent` を使うと安全です。

## そもそも冪等な操作にする

| 冪等でない | 冪等 |
|---|---|
| `SET count = count + 1` | `SET status = "paid"` |
| `INSERT`（ID 自動採番） | `PUT`（ID を呼び出し側が決める） |
| メール送信 | 「送信済みフラグ」を見てから送信 |

## リトライ：指数バックオフ＋ジッター

```ts
async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn();
    } catch (err) {
      if (attempt >= maxAttempts || !isRetryable(err)) throw err;
      const delay = Math.random() * 2 ** attempt * 100; // 揺らぎ付きで間隔を伸ばす
      await new Promise((r) => setTimeout(r, delay));
    }
  }
}
```

- **リトライしてよいのは一時的な失敗だけ**（429、503、タイムアウト）。400 系をリトライしても無駄
- リトライ × タイムアウトの合計が、Lambda のタイムアウトや API Gateway の 29 秒を超えないか確認
