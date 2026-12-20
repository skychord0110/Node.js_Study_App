import type { NextConfig } from "next";

// GitHub Pages（https://<ユーザー名>.github.io/<リポジトリ名>/）で配信するため、
// 静的ファイルとして書き出し、URL の先頭に /<リポジトリ名> を付ける。
// ローカル開発では NEXT_PUBLIC_BASE_PATH を設定しないので "/" で動く。
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

const nextConfig: NextConfig = {
  output: "export",
  basePath,
  trailingSlash: true, // /lessons/xxx/ → /lessons/xxx/index.html として出力
  images: { unoptimized: true },
};

export default nextConfig;
