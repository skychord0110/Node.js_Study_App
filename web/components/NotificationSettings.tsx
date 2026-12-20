"use client";
import { useEffect, useState } from "react";
import {
  getCurrentSubscription, isIOS, isPushSupported, isStandalone, subscribePush, unsubscribePush,
} from "@/lib/push";

type Status = "loading" | "unsupported" | "ios-needs-install" | "denied" | "off" | "on";

export default function NotificationSettings() {
  const [status, setStatus] = useState<Status>("loading");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      if (isIOS() && !isStandalone()) return setStatus("ios-needs-install");
      if (!isPushSupported()) return setStatus("unsupported");
      if (Notification.permission === "denied") return setStatus("denied");
      setStatus((await getCurrentSubscription()) ? "on" : "off");
    })().catch(() => setStatus("unsupported"));
  }, []);

  const toggle = async () => {
    setBusy(true);
    setError("");
    try {
      if (status === "on") {
        await unsubscribePush();
        setStatus("off");
      } else {
        await subscribePush();
        setStatus("on");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      if (Notification.permission === "denied") setStatus("denied");
    } finally {
      setBusy(false);
    }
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
            {busy ? "処理中…" : status === "on" ? "🔔 通知オン（タップでオフ）" : "🔕 通知をオンにする"}
          </button>
          {error && <p className="error">{error}</p>}
        </>
      );
  }
}
