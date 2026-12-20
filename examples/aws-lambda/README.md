# 参考実装：AWS で通知を送る場合

本体アプリは費用ゼロのため GitHub Pages + GitHub Actions で動いています。
このフォルダは、**同じ通知の仕組みを AWS（Lambda + API Gateway + DynamoDB + EventBridge Scheduler、CDK）で作るとどうなるか** を読むための教材です。デプロイは不要です。

- `lambda/api.ts`：API Gateway から呼ばれる Lambda ハンドラ（入力チェック、エラー処理）
- `lambda/shared/vapid.ts`：ハンドラ外での初期化とキャッシュ（コールドスタート対策）
- `lambda/send-reminder.ts`：DynamoDB の Scan ページング、同時実行数の制限
- `lib/learning-app-stack.ts`：CDK（NodejsFunction、CloudFront + OAC、Scheduler のタイムゾーン指定）
- `test/`：aws-sdk-client-mock を使ったテスト、CDK のアサーションテスト

テストはローカルで無料で実行できます（AWS アカウント不要）。

```bash
npm install && npm test
```

※ 実際にデプロイすると Secrets Manager などで少額の費用がかかります。フロント側（`web/lib/push.ts`）は現在 API を使わない作りなので、デプロイする場合はそちらも API 呼び出し版に戻す必要があります。
