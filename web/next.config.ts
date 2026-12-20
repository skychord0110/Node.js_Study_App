import type { NextConfig } from "next";

// S3 + CloudFront で配信するため、静的ファイルとして書き出す（サーバー不要）
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true, // /lessons/xxx/ → /lessons/xxx/index.html として出力
  images: { unoptimized: true },
};

export default nextConfig;
