// EventBridge Scheduler から 8:10 / 18:10 (JST) に呼ばれ、全購読者へ Web Push を送る。
import { DeleteCommand, ScanCommand } from "@aws-sdk/lib-dynamodb";
import webpush from "web-push";
import { doc, TABLE_NAME, type StoredSubscription } from "./shared/subscriptions.js";
import { getVapidKeys } from "./shared/vapid.js";

export type ReminderEvent = { slot: "morning" | "evening" };
type Message = { title: string; body: string; url: string };

const MESSAGES: Record<ReminderEvent["slot"], Message[]> = {
  morning: [
    { title: "🚃 おはようございます", body: "電車の5分で1レッスン進めましょう", url: "/" },
    { title: "☕ 朝の5分ラーニング", body: "今日のレッスンが待っています。1問だけでもOK！", url: "/" },
    { title: "🔥 連続記録をつなごう", body: "通勤時間に Node.js をひとつ理解しよう", url: "/" },
  ],
  evening: [
    { title: "🌆 おつかれさまです", body: "帰りの電車で今日の復習をしましょう", url: "/review/" },
    { title: "🔁 復習タイム", body: "間違えた問題を解き直して定着させよう", url: "/review/" },
    { title: "🚃 帰り道の5分", body: "今日まだ学習していなければ、1レッスンだけ進めよう", url: "/" },
  ],
};

/** 日付ごとにメッセージを変える（毎日同じ文面だと読まれなくなるため） */
export function pickMessage(slot: ReminderEvent["slot"], now = new Date()): Message {
  const list = MESSAGES[slot];
  const day = Math.floor(now.getTime() / 86_400_000);
  return list[day % list.length];
}

async function* scanAll(): AsyncGenerator<StoredSubscription> {
  let ExclusiveStartKey: Record<string, unknown> | undefined;
  do {
    const page = await doc.send(new ScanCommand({ TableName: TABLE_NAME, ExclusiveStartKey }));
    for (const item of page.Items ?? []) yield item as StoredSubscription;
    ExclusiveStartKey = page.LastEvaluatedKey;
  } while (ExclusiveStartKey);
}

const CONCURRENCY = 20;

export async function handler(event: ReminderEvent): Promise<{ sent: number; removed: number; failed: number }> {
  const slot = event?.slot === "evening" ? "evening" : "morning";
  const vapid = await getVapidKeys();
  webpush.setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);
  const payload = JSON.stringify(pickMessage(slot));

  const result = { sent: 0, removed: 0, failed: 0 };
  const sendOne = async (sub: StoredSubscription) => {
    try {
      await webpush.sendNotification({ endpoint: sub.endpoint, keys: sub.keys }, payload, {
        TTL: 60 * 60, // 1時間以内に届かなければ破棄（古いリマインドは不要）
        urgency: "normal",
      });
      result.sent++;
    } catch (err) {
      const status = (err as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) {
        // 購読が無効になっている（アプリ削除・通知オフなど）→ 掃除する
        await doc.send(new DeleteCommand({ TableName: TABLE_NAME, Key: { id: sub.id } }));
        result.removed++;
      } else {
        result.failed++;
        console.error(JSON.stringify({ level: "error", msg: "push failed", id: sub.id, status, error: (err as Error).message }));
      }
    }
  };

  // 同時送信数を CONCURRENCY 件に制限しながら送る
  let batch: Promise<void>[] = [];
  for await (const sub of scanAll()) {
    batch.push(sendOne(sub));
    if (batch.length >= CONCURRENCY) {
      await Promise.all(batch);
      batch = [];
    }
  }
  await Promise.all(batch);

  console.log(JSON.stringify({ level: "info", msg: "reminder done", slot, ...result }));
  return result;
}
