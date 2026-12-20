import { Bell, Database, ListOrdered, Smartphone } from "lucide-react";
import NotificationSettings from "@/components/NotificationSettings";
import ResetProgress from "@/components/ResetProgress";
import OrderSetting from "@/components/OrderSetting";

export const metadata = { title: "設定 | Node.js 通勤ラーニング" };

export default function SettingsPage() {
  return (
    <>
      <h1>設定</h1>
      <section className="card">
        <h2><ListOrdered size={18} /> 学習の進め方</h2>
        <OrderSetting />
      </section>
      <section className="card">
        <h2><Bell size={18} /> 学習リマインダー</h2>
        <p>毎日 <strong>8:10</strong> と <strong>18:10</strong>（日本時間）に通知が届きます。</p>
        <NotificationSettings />
      </section>
      <section className="card">
        <h2><Smartphone size={18} /> ホーム画面に追加する</h2>
        <ul>
          <li><strong>iPhone（Safari）</strong>：共有ボタン →「ホーム画面に追加」。<br />iOSでは<strong>ホーム画面から開いたときだけ</strong>通知を有効にできます（iOS 16.4以降）。</li>
          <li><strong>Android（Chrome）</strong>：メニュー →「アプリをインストール」または「ホーム画面に追加」。</li>
        </ul>
        <p className="muted">一度開いたページはオフラインでも読めます。</p>
      </section>
      <section className="card">
        <h2><Database size={18} /> データ</h2>
        <p className="muted">進捗はこの端末内に保存されています。</p>
        <ResetProgress />
      </section>
    </>
  );
}
