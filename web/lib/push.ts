// Web Push の購読（ブラウザ側）。サーバーを持たない無料構成：
// 1. Service Worker の PushManager で購読情報（endpoint + 鍵）を作る
// 2. 購読情報（JSON）を画面に表示 → GitHub リポジトリの Secret「PUSH_SUBSCRIPTIONS」に貼り付ける
// 3. GitHub Actions が毎日 8:10 / 18:10 (JST) に Node.js スクリプトで通知を送る

/** VAPID 公開鍵。ビルド時に GitHub の Variables から埋め込む（公開しても問題ない鍵） */
export const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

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

/** 購読して、Secret に貼り付けるための JSON を返す */
export async function subscribePush(): Promise<string> {
  if (!VAPID_PUBLIC_KEY) throw new Error("VAPID 公開鍵が設定されていません（README の手順を確認してください）");
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("通知が許可されませんでした");

  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
  });
  return subscriptionToSecret(sub);
}

export function subscriptionToSecret(sub: PushSubscription): string {
  const { endpoint, keys } = sub.toJSON();
  return JSON.stringify({ endpoint, keys });
}

export async function unsubscribePush(): Promise<void> {
  const sub = await getCurrentSubscription();
  await sub?.unsubscribe();
}
