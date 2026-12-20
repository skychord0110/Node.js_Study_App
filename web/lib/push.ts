// Web Push の購読（ブラウザ側）。
// 1. Service Worker の PushManager で購読情報（endpoint + 鍵）を作る
// 2. それを API（Lambda）に送って DynamoDB に保存してもらう
// 3. 毎日 8:10 / 18:10 に EventBridge Scheduler → Lambda が全購読者に送信する

const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? ""; // 同一オリジン（CloudFront の /api/*）が基本

export function isPushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

export function isIOS(): boolean {
  if (typeof navigator === "undefined") return false;
  return /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

/** ホーム画面から起動されているか（iOS ではこれが通知の必須条件） */
export function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const b64 = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export async function getCurrentSubscription(): Promise<PushSubscription | null> {
  if (!isPushSupported()) return null;
  const reg = await navigator.serviceWorker.ready;
  return reg.pushManager.getSubscription();
}

export async function subscribePush(): Promise<void> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("通知が許可されませんでした");

  const res = await fetch(`${API_BASE}/api/push/public-key`);
  if (!res.ok) throw new Error(`公開鍵の取得に失敗しました (${res.status})`);
  const { publicKey } = (await res.json()) as { publicKey: string };

  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(publicKey),
  });

  const save = await fetch(`${API_BASE}/api/subscriptions`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ subscription: sub.toJSON() }),
  });
  if (!save.ok) {
    await sub.unsubscribe();
    throw new Error(`購読の保存に失敗しました (${save.status})`);
  }
}

export async function unsubscribePush(): Promise<void> {
  const sub = await getCurrentSubscription();
  if (!sub) return;
  await fetch(`${API_BASE}/api/subscriptions`, {
    method: "DELETE",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ endpoint: sub.endpoint }),
  }).catch(() => undefined); // サーバー側は送信失敗(410)時にも掃除されるので、失敗しても続行
  await sub.unsubscribe();
}
