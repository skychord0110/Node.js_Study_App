// 通知送信のロジック本体。環境変数や process.exit に依存しないので、テストしやすい。
import webpush from "web-push";

export type Slot = "morning" | "evening";
export type Subscription = { endpoint: string; keys: { p256dh: string; auth: string } };
export type Message = { title: string; body: string; url: string };
export type Vapid = { subject: string; publicKey: string; privateKey: string };

// url はアプリのスコープからの相対パス（GitHub Pages のサブパスに依存しないように）
const MESSAGES: Record<Slot, Message[]> = {
  morning: [
    { title: "🚃 おはようございます", body: "電車の5分で1レッスン進めましょう", url: "./" },
    { title: "☕ 朝の5分ラーニング", body: "今日のレッスンが待っています。1問だけでもOK！", url: "./" },
    { title: "🔥 連続記録をつなごう", body: "通勤時間に Node.js をひとつ理解しよう", url: "./" },
  ],
  evening: [
    { title: "🌆 おつかれさまです", body: "帰りの電車で今日の復習をしましょう", url: "review/" },
    { title: "🔁 復習タイム", body: "間違えた問題を解き直して定着させよう", url: "review/" },
    { title: "🚃 帰り道の5分", body: "今日まだ学習していなければ、1レッスンだけ進めよう", url: "./" },
  ],
};

/** 日付ごとにメッセージを変える（毎日同じ文面だと読まれなくなるため） */
export function pickMessage(slot: Slot, now = new Date()): Message {
  const list = MESSAGES[slot];
  const day = Math.floor(now.getTime() / 86_400_000);
  return list[day % list.length];
}

/** 現在時刻（JST）から朝/夕を判定する。GitHub Actions は遅れて起動することがあるため幅を持たせる */
export function slotFromTime(now = new Date()): Slot {
  const hourJst = (now.getUTCHours() + 9) % 24;
  return hourJst < 13 ? "morning" : "evening";
}

/**
 * Secret の文字列を購読情報の配列に変換する。
 * 端末1台なら {...}、複数なら [{...}, {...}] のどちらでも受け付ける。
 * TypeScript の型は実行時に消えるので、外部入力はここで実際にチェックする。
 */
export function parseSubscriptions(raw: string | undefined): Subscription[] {
  if (!raw?.trim()) throw new Error("PUSH_SUBSCRIPTIONS が空です");
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("PUSH_SUBSCRIPTIONS が JSON として読めません");
  }
  const list = Array.isArray(parsed) ? parsed : [parsed];
  return list.map((v, i) => {
    const s = v as Partial<Subscription> | null;
    if (typeof s?.endpoint !== "string" || !s.endpoint.startsWith("https://")) {
      throw new Error(`購読情報[${i}] の endpoint が不正です`);
    }
    if (typeof s.keys?.p256dh !== "string" || typeof s.keys?.auth !== "string") {
      throw new Error(`購読情報[${i}] の keys が不正です`);
    }
    return { endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth } };
  });
}

export type SendResult = { sent: number; expired: number; failed: number };

export async function sendReminders(subs: Subscription[], slot: Slot, vapid: Vapid, now = new Date()): Promise<SendResult> {
  webpush.setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);
  const payload = JSON.stringify(pickMessage(slot, now));

  // Promise.allSettled：1台失敗しても他の端末には送る
  const results = await Promise.allSettled(
    subs.map((s) => webpush.sendNotification(s, payload, { TTL: 60 * 60, urgency: "normal" })),
  );

  const result: SendResult = { sent: 0, expired: 0, failed: 0 };
  results.forEach((r, i) => {
    if (r.status === "fulfilled") {
      result.sent++;
      return;
    }
    const status = (r.reason as { statusCode?: number }).statusCode;
    const host = new URL(subs[i].endpoint).host;
    if (status === 404 || status === 410) {
      result.expired++;
      console.warn(`購読[${i}] (${host}) は無効です。アプリの設定画面で通知をオンにし直し、Secret を更新してください`);
    } else {
      result.failed++;
      console.error(`購読[${i}] (${host}) への送信失敗: status=${status} ${(r.reason as Error).message}`);
    }
  });
  return result;
}
