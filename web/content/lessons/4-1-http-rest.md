---
title: HTTP と REST API の基本
chapter: 4
order: 1
minutes: 5
summary: メソッド・パス・ステータスコード・ヘッダー・JSON ボディなど、API を読むための共通言語
goals:
  - HTTP リクエスト・レスポンスの構成要素を言える
  - REST のメソッドとパスの設計を読める
  - 主なステータスコードの意味と原因を説明できる
keyPoints:
  - リソースはパス（名詞）、操作はメソッド（GET / POST / PUT / DELETE）で表す
  - 2xx 成功、4xx クライアントの誤り、5xx サーバーの問題
  - 400 入力不正、401 未認証、403 権限なし、404 なし、409 競合、429 回数制限
  - ボディは JSON。JSON.parse / JSON.stringify で変換する
  - 5xx はどの層（ALB / API Gateway / アプリ）が返したかを切り分ける
quiz:
  - question: 新しい注文を作成する API として最も一般的な設計は？
    choices: ["GET /createOrder", "POST /orders", "PUT /orders/new", "GET /orders?action=create"]
    answer: 1
    explanation: REST では「リソース（名詞）をパスで、操作をメソッドで」表します。作成は POST /orders、取得は GET /orders/{id}、更新は PUT または PATCH /orders/{id}、削除は DELETE /orders/{id} です。
  - question: リクエストの入力値が不正だったときに返すステータスコードは？
    choices: ["200", "400", "404", "500"]
    answer: 1
    explanation: 400 Bad Request はクライアント側の入力ミスです。500 はサーバー側の想定外エラーなので、入力チェック漏れで 500 が出ているなら実装の不備です。ALB や CloudWatch で 5xx が増えたらまずサーバー側を疑えます。
  - question: 一般にクライアントが安全に自動リトライしてよい（冪等な）メソッドは？
    choices: ["POST", "PUT", "PATCH", "どれも不可"]
    answer: 1
    explanation: PUT は「この状態にする」なので何回送っても結果が同じ（冪等）です。POST は回数分作成される可能性があるため、リトライするなら冪等キーなどの工夫が必要です（6-3 で扱います）。
---

## リクエストの構成

```
POST /orders?dryRun=true HTTP/1.1          ← メソッド・パス・クエリ
Host: api.example.com
Content-Type: application/json             ← ヘッダー
Authorization: Bearer eyJhbGciOi...

{"itemId": "A-001", "quantity": 2}         ← ボディ（JSON）
```

## REST の基本形

| やりたいこと | メソッドとパス | 成功時 |
|---|---|---|
| 一覧 | `GET /orders` | 200 |
| 1件取得 | `GET /orders/{id}` | 200 |
| 作成 | `POST /orders` | 201 |
| 更新 | `PUT /orders/{id}` / `PATCH` | 200 / 204 |
| 削除 | `DELETE /orders/{id}` | 204 |

## ステータスコード

| コード | 意味 | よくある原因 |
|---|---|---|
| 200 / 201 / 204 | 成功 / 作成 / 中身なし | |
| 400 | 入力が不正 | バリデーションエラー |
| 401 / 403 | 未認証 / 権限なし | トークン切れ・認可 |
| 404 | 存在しない | ID 間違い・ルート未定義 |
| 409 | 競合 | 重複登録 |
| 429 | 回数制限 | スロットリング |
| 500 | サーバー内部エラー | 想定外の例外 |
| 502 / 503 / 504 | 上流の異常・停止・タイムアウト | ALB の先のタスク落ち、Lambda タイムアウト |

インフラ担当として見慣れた 5xx は、**どの層が返したか**（ALB？API Gateway？アプリ？）を切り分けるのが第一歩です。

## JSON

API のボディは基本 JSON です。Node.js では

```ts
const obj = JSON.parse(text);      // 文字列 → オブジェクト（不正なら例外）
const text = JSON.stringify(obj);  // オブジェクト → 文字列
```

## 手元で叩いてみる

```bash
curl -i -X POST https://api.example.com/orders \
  -H "Content-Type: application/json" \
  -d '{"itemId":"A-001","quantity":2}'
```

`-i` でステータスとヘッダーも表示されます。
