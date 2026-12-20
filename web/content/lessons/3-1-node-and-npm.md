---
title: Node.js と npm ― プロジェクトの全体像
chapter: 3
order: 1
minutes: 5
summary: Node.js の正体、package.json / package-lock.json、npm scripts、node_modules の読み方
goals:
  - Node.js がどんな役割のソフトウェアか説明できる
  - package.json の各項目を読める
  - npm install と npm ci の違いがわかる
keyPoints:
  - 初めてのリポジトリはまず package.json の scripts を見る
  - dependencies は本番用、devDependencies は開発・テスト用
  - package-lock.json は依存のバージョンを固定する。必ずコミット
  - CI やコンテナビルドでは npm ci を使う
  - npm run 名前 で scripts のコマンドを実行する
quiz:
  - question: package-lock.json の役割は？
    choices:
      - アプリの設定ファイル
      - 実際にインストールした依存パッケージの正確なバージョンを固定し、誰がいつ入れても同じ構成にする
      - npm のログファイル
      - Git にコミットしてはいけないファイル
    answer: 1
    explanation: package.json の "^1.2.0" は範囲指定です。lock ファイルが実際のバージョンを固定します。CI やコンテナビルドでは npm ci を使い、lock ファイル通りに入れます。必ずコミットします。
  - question: dependencies と devDependencies の違いは？
    choices:
      - 違いはない
      - dependencies は本番実行に必要、devDependencies は開発・テスト・ビルド時だけ必要
      - devDependencies のほうが新しいバージョンになる
      - dependencies は TypeScript 用
    answer: 1
    explanation: "vitest や typescript は devDependencies です。本番用イメージでは npm ci --omit=dev で開発用を除外し、サイズと攻撃対象を減らします。"
  - question: "package.json に \"scripts\": { \"build\": \"tsc\" } とある。ビルドを実行するコマンドは？"
    choices: ["npm build", "npm run build", "node build", "npx scripts build"]
    answer: 1
    explanation: scripts に書いたコマンドは npm run <名前> で実行します（start と test だけは run を省略可）。初めてのリポジトリでは、まず scripts を見るとビルド・テスト・起動の方法がわかります。
---

## Node.js とは

ブラウザの外で JavaScript を動かすための **実行環境（ランタイム）** です。

- 中身は Chrome と同じ **V8 エンジン** + ファイル・ネットワークを扱う仕組み（libuv）
- Java でいう JVM、Python でいう CPython の立ち位置
- Lambda の「ランタイム: nodejs22.x」や、ECS のコンテナの `FROM node:22` がこれ

## 初めてのリポジトリで最初に見るファイル：package.json

```json
{
  "name": "order-api",
  "type": "module",
  "scripts": {
    "build": "tsc",
    "start": "node dist/server.js",
    "test": "vitest run"
  },
  "dependencies": {
    "express": "^5.1.0",
    "@aws-sdk/client-dynamodb": "^3.700.0"
  },
  "devDependencies": {
    "typescript": "^5.9.0",
    "vitest": "^4.0.0"
  }
}
```

| 項目 | 読み方 |
|---|---|
| `scripts` | ビルド・起動・テストの方法。**まずここを見る** |
| `dependencies` | 本番で必要なライブラリ |
| `devDependencies` | 開発時だけ必要（テスト・型・ビルドツール） |
| `"type": "module"` | ESM で書かれている |
| `^5.1.0` | 5.x の範囲で新しいものを許可 |

## よく使うコマンド

```bash
npm install          # package.json から依存を入れる（lock を更新することがある）
npm ci               # lock ファイル通りに厳密に入れる（CI・Docker ではこちら）
npm install zod      # 依存を追加
npm run build        # scripts の build を実行
npx tsc --version    # node_modules 内のコマンドを実行
```

## node_modules

依存ライブラリの実体が入るフォルダです。巨大になるので Git にはコミットしません（.gitignore に入っている）。Lambda のデプロイパッケージが大きすぎるときは、ここに不要なものが入っていないかを疑います。
