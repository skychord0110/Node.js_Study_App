---
title: 条件分岐（if / switch / 三項演算子）
chapter: 1
order: 4
minutes: 5
summary: 条件によって処理を変える書き方と、早期リターンで読みやすくするコツ
goals:
  - if / else if / else で処理を分けられる
  - switch と三項演算子を読める
  - 早期リターン（ガード節）でネストを浅くする書き方がわかる
keyPoints:
  - if (条件) { ... } else if (条件) { ... } else { ... }
  - "三項演算子：条件 ? 真のときの値 : 偽のときの値"
  - switch は case ごとに break を忘れない
  - 異常系を先に return するとコードが読みやすくなる（早期リターン）
quiz:
  - question: "const label = stock > 0 ? \"在庫あり\" : \"在庫なし\"; で stock が 0 のとき label は？"
    choices: ["在庫あり", "在庫なし", "0", "undefined"]
    answer: 1
    explanation: "条件 ? A : B は、条件が真なら A、偽なら B になります。0 > 0 は false なので「在庫なし」です。"
  - question: 次の switch で status が "paid" のときの出力は？
    code: |
      switch (status) {
        case "pending":
          console.log("支払い待ち");
        case "paid":
          console.log("支払い済み");
        case "shipped":
          console.log("発送済み");
          break;
      }
    choices: ["支払い済み", "支払い済み 発送済み", "支払い待ち 支払い済み 発送済み", "何も出ない"]
    answer: 1
    explanation: break が無いと、一致した case から下の処理をそのまま続けて実行します（フォールスルー）。"paid" から始まって、break のある "shipped" まで実行されます。
  - question: 早期リターンの説明として正しいものは？
    choices:
      - 処理を速くするための最適化
      - 条件を満たさない場合を先に return して、本来の処理のネストを浅くする書き方
      - エラーを無視する書き方
      - async 関数専用の書き方
    answer: 1
    explanation: "if (!user) return 404; のように異常系を先に処理すると、残りのコードは「正常な場合」だけを考えればよくなり読みやすくなります。Lambda や Express のハンドラでよく使われます。"
---

## 背景

「入力が不正なら 400 を返す」「データが無ければ 404」など、API の処理は条件分岐だらけです。読みやすく書く方法も一緒に覚えましょう。

## if / else

```js
const status = 404;

if (status >= 500) {
  console.log("サーバーエラー");
} else if (status >= 400) {
  console.log("クライアントエラー");
} else {
  console.log("成功");
}
```

`{ }` の中が1行でも、`{ }` を付けるのが一般的です。

## 三項演算子：値を選ぶ

```js
const message = count > 0 ? `${count}件あります` : "ありません";
```

「条件によって値を選ぶ」ときに使います。入れ子にすると読みにくくなるので、複雑なら if を使います。

## switch：1つの値で分ける

```js
switch (event.requestContext.http.method) {
  case "GET":
    return getItem();
  case "POST":
    return createItem();
  default:
    return { statusCode: 405 }; // どれにも当てはまらない
}
```

`return` する場合は break 不要です。そうでない場合は各 case に `break;` を書きます。

## 早期リターン（ガード節）

```js
// NG: ネストが深くて読みにくい
function handle(user) {
  if (user) {
    if (user.active) {
      // 本来の処理...
    } else {
      return "inactive";
    }
  } else {
    return "not found";
  }
}

// OK: 異常系を先に処理する
function handle(user) {
  if (!user) return "not found";
  if (!user.active) return "inactive";
  // ここから下は「正常な user」だけを考えればよい
}
```

実務の Lambda ハンドラはほぼこの形です。読むときは「どんな場合に途中で return するか」を先に確認すると流れがつかめます。

## 詳しく解説

### コードの処理を追う：ステータスコードの判定

```js
function classify(status) {
  if (status >= 500) {
    return "サーバーエラー";
  } else if (status >= 400) {
    return "クライアントエラー";
  }
  return "成功";
}

classify(404);
```

`classify(404)` を呼んだときの流れ：

1. 2行目：`404 >= 500` を評価 → false。この `{ }` は実行しない
2. 4行目：`else if` に進み `404 >= 400` を評価 → true
3. 5行目：`"クライアントエラー"` を返して **関数は終了**。8行目は実行されない

> 条件は **上から順に** 調べられ、最初に true になったところだけが実行されます。そのため「範囲が広い条件を後ろに」書く必要があります。`status >= 400` を先に書くと、500 も「クライアントエラー」になってしまいます。

### 要点：早期リターンで「残りのコードの前提」を作る

```js
export const handler = async (event) => {
  if (!event.body) {
    return { statusCode: 400, body: "body is required" };
  }
  const input = JSON.parse(event.body);
  if (!input.itemId) {
    return { statusCode: 400, body: "itemId is required" };
  }
  // ここに来た時点で「body があり、itemId もある」ことが保証されている
  return { statusCode: 200, body: JSON.stringify({ ok: true }) };
};
```

| 行 | 何をしているか | ここを通過した後に保証されること |
|---|---|---|
| 2〜4 | body が無ければ 400 で終了 | body がある |
| 5 | 文字列を JSON として読む | input がオブジェクト |
| 6〜8 | itemId が無ければ 400 で終了 | itemId がある |
| 10 | 本来の処理 | すべての前提がそろっている |

既存コードを読むときは、**関数の冒頭の if と return を先に読む** と「この関数がどんな入力を前提にしているか」がわかります。
