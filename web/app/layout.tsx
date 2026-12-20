import { BookOpen, Home, RotateCcw, Settings } from "lucide-react";
import Logo from "@/components/Logo";
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import RegisterSW from "@/components/RegisterSW";
import { BASE_PATH } from "@/lib/basePath";
import "./globals.css";

export const metadata: Metadata = {
  title: "Node.js 通勤ラーニング",
  description: "Lambda / ECS で動く Node.js を読んで・設計して・書けるようになるための学習アプリ",
  manifest: `${BASE_PATH}/manifest.webmanifest`,
  appleWebApp: { capable: true, title: "Node学習", statusBarStyle: "black-translucent" },
  icons: { icon: `${BASE_PATH}/icons/icon-192.png`, apple: `${BASE_PATH}/icons/apple-touch-icon.png` },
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
          <Link href="/" className="brand"><Logo /> Node.js 通勤ラーニング</Link>
        </header>
        <main className="container">{children}</main>
        <nav className="tabbar">
          <Link href="/"><Home size={22} strokeWidth={1.8} /><span>ホーム</span></Link>
          <Link href="/curriculum/"><BookOpen size={22} strokeWidth={1.8} /><span>目次</span></Link>
          <Link href="/review/"><RotateCcw size={22} strokeWidth={1.8} /><span>復習</span></Link>
          <Link href="/settings/"><Settings size={22} strokeWidth={1.8} /><span>設定</span></Link>
        </nav>
        <RegisterSW />
      </body>
    </html>
  );
}
