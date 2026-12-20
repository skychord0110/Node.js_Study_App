// next build 後に実行し、out/ 配下の全ファイルをプリキャッシュする Service Worker (out/sw.js) を生成する。
// ファイル一覧のハッシュをキャッシュ名に含めるので、デプロイのたびに古いキャッシュが入れ替わる。
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const OUT = path.resolve("out");
const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? ""; // GitHub Pages のサブパス
const files = [];
(function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else files.push(full);
  }
})(OUT);

const hash = createHash("sha256");
const urls = [];
for (const file of files.sort()) {
  const rel = "/" + path.relative(OUT, file).split(path.sep).join("/");
  if (rel === "/sw.js") continue;
  hash.update(rel).update(fs.readFileSync(file));
  // /lessons/x/index.html は /lessons/x/ としてもアクセスされる
  urls.push(BASE + (rel.endsWith("/index.html") ? rel.slice(0, -"index.html".length) : rel));
}
const version = hash.digest("hex").slice(0, 12);

const sw = `// 自動生成ファイル（scripts/generate-sw.mjs）。直接編集しないこと。
const CACHE = "nodejs-learning-${version}";
const BASE = ${JSON.stringify(BASE)};
const PRECACHE = ${JSON.stringify(urls)};

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// キャッシュ優先（オフラインの電車内でも開ける）
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin || !url.pathname.startsWith(BASE + "/")) return;
  event.respondWith(
    caches.match(event.request, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(event.request).catch(() =>
        event.request.mode === "navigate" ? caches.match(BASE + "/") : Response.error(),
      );
    }),
  );
});

// ---- プッシュ通知 ----
self.addEventListener("push", (event) => {
  let data = { title: "Node.js 通勤ラーニング", body: "5分だけ学習しよう", url: "./" };
  try { data = { ...data, ...event.data.json() }; } catch {}
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: BASE + "/icons/icon-192.png",
      badge: BASE + "/icons/icon-192.png",
      tag: "daily-reminder",
      data: { url: data.url },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  // url は "./" や "review/" のような相対パス。アプリのスコープ（BASE/）基準で解決する
  const target = new URL(event.notification.data?.url ?? "./", self.registration.scope).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((wins) => {
      for (const w of wins) {
        if ("focus" in w) { w.navigate(target); return w.focus(); }
      }
      return self.clients.openWindow(target);
    }),
  );
});
`;
fs.writeFileSync(path.join(OUT, "sw.js"), sw);
console.log(`sw.js generated: ${urls.length} files, cache ${version}`);
