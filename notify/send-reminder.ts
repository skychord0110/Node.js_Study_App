// GitHub Actions から実行されるエントリーポイント。
//   SLOT=morning|evening （省略時は現在時刻から判定）
//   VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY / VAPID_SUBJECT / PUSH_SUBSCRIPTIONS は Secrets から渡す
import { parseSubscriptions, sendReminders, slotFromTime, type Slot } from "./reminder.ts";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`環境変数 ${name} が設定されていません`);
  return value;
}

const slotEnv = process.env.SLOT;
const slot: Slot = slotEnv === "morning" || slotEnv === "evening" ? slotEnv : slotFromTime();

const subs = parseSubscriptions(process.env.PUSH_SUBSCRIPTIONS);
const result = await sendReminders(subs, slot, {
  publicKey: requireEnv("VAPID_PUBLIC_KEY"),
  privateKey: requireEnv("VAPID_PRIVATE_KEY"),
  subject: process.env.VAPID_SUBJECT || "mailto:noreply@example.com",
});

console.log(JSON.stringify({ slot, ...result }));
// 1台も届かなかったらジョブを失敗にして、GitHub からのメールで気づけるようにする
if (result.sent === 0) process.exitCode = 1;
