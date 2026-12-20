"use client";
import { Bell, BellOff, Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";
import {
  getCurrentSubscription, isIOS, isPushSupported, isStandalone, subscribePush, subscriptionToSecret,
  unsubscribePush,
} from "@/lib/push";

type Status = "loading" | "unsupported" | "ios-needs-install" | "denied" | "off" | "on";

export default function NotificationSettings() {
  const [status, setStatus] = useState<Status>("loading");
  const [secret, setSecret] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      if (isIOS() && !isStandalone()) return setStatus("ios-needs-install");
      if (!isPushSupported()) return setStatus("unsupported");
      if (Notification.permission === "denied") return setStatus("denied");
      const sub = await getCurrentSubscription();
      if (sub) setSecret(subscriptionToSecret(sub));
      setStatus(sub ? "on" : "off");
    })().catch(() => setStatus("unsupported"));
  }, []);

  const toggle = async () => {
    setBusy(true);
    setError("");
    try {
      if (status === "on") {
        await unsubscribePush();
        setSecret("");
        setStatus("off");
      } else {
        setSecret(await subscribePush());
        setStatus("on");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      if (Notification.permission === "denied") setStatus("denied");
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    await navigator.clipboard.writeText(secret);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  switch (status) {
    case "loading":
      return <p className="muted">確認中…</p>;
    case "ios-needs-install":
      return <p className="notice">iPhoneでは、まず下の手順で<strong>ホーム画面に追加</strong>し、ホーム画面のアイコンから開いてこの画面で通知をオンにしてください。</p>;
    case "unsupported":
      return <p className="notice">このブラウザはプッシュ通知に対応していません。</p>;
    case "denied":
      return <p className="notice">通知がブロックされています。端末の設定からこのアプリの通知を許可してください。</p>;
    default:
      return (
        <>
          <button className={status === "on" ? "toggle on" : "toggle"} onClick={toggle} disabled={busy}>
            {busy ? "処理中…" : status === "on" ? <><Bell size={18} /> この端末は購読中（タップで解除）</> : <><BellOff size={18} /> 通知をオンにする</>}
          </button>
          {error && <p className="error">{error}</p>}
          {status === "on" && secret && (
            <div className="secret-box">
              <p><strong>最後の手順：</strong>下の購読情報をコピーし、GitHub リポジトリの <code>Settings → Secrets and variables → Actions</code> で Secret <code>PUSH_SUBSCRIPTIONS</code> に貼り付けてください。</p>
              <textarea readOnly value={secret} rows={4} onFocus={(e) => e.currentTarget.select()} />
              <button className="next" onClick={copy}>{copied ? <><Check size={16} /> コピーしました</> : <><Copy size={16} /> 購読情報をコピー</>}</button>
              <p className="muted">複数の端末で受け取る場合は <code>[ 端末1の内容, 端末2の内容 ]</code> のように配列にします。通知を解除・再登録したら、Secret も貼り直してください。</p>
            </div>
          )}
        </>
      );
  }
}
