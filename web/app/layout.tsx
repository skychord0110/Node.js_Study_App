import type { Metadata, Viewport } from "next";
import Link from "next/link";
import RegisterSW from "@/components/RegisterSW";
import "./globals.css";

export const metadata: Metadata = {
  title: "Node.js 通勤ラーニング",
  description: "Lambda / ECS で動く Node.js を読んで・設計して・書けるようになるための学習アプリ",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Node学習", statusBarStyle: "black-translucent" },
  icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: "#1b2330",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja">
      <body>
        <header className="topbar">
          <Link href="/" className="brand">⬢ Node.js 通勤ラーニング</Link>
        </header>
        <main className="container">{children}</main>
        <nav className="tabbar">
          <Link href="/">🏠<span>ホーム</span></Link>
          <Link href="/review/">🔁<span>復習</span></Link>
          <Link href="/settings/">⚙️<span>設定</span></Link>
        </nav>
        <RegisterSW />
      </body>
    </html>
  );
}
