import { beforeEach, describe, expect, it, vi } from "vitest";

const sendNotification = vi.fn();
vi.mock("web-push", () => ({ default: { setVapidDetails: vi.fn(), sendNotification } }));
const { parseSubscriptions, pickMessage, sendReminders, slotFromTime } = await import("./reminder.ts");

const sub = (id: string) => ({ endpoint: `https://push.example.com/${id}`, keys: { p256dh: "p", auth: "a" } });
const vapid = { subject: "mailto:x@example.com", publicKey: "PUB", privateKey: "PRIV" };

beforeEach(() => {
  sendNotification.mockReset();
});

describe("parseSubscriptions", () => {
  it("1件のオブジェクトも配列も受け付ける", () => {
    expect(parseSubscriptions(JSON.stringify(sub("a")))).toEqual([sub("a")]);
    expect(parseSubscriptions(JSON.stringify([sub("a"), sub("b")]))).toHaveLength(2);
  });
  it("余分な項目は捨てる", () => {
    expect(parseSubscriptions(JSON.stringify({ ...sub("a"), expirationTime: null }))).toEqual([sub("a")]);
  });
  it.each([
    ["空", ""],
    ["JSON でない", "abc"],
    ["endpoint が http", JSON.stringify({ ...sub("a"), endpoint: "http://x" })],
    ["keys なし", JSON.stringify({ endpoint: "https://x" })],
  ])("不正な入力はエラー: %s", (_l, raw) => {
    expect(() => parseSubscriptions(raw)).toThrow();
  });
});

describe("slotFromTime", () => {
  it("GitHub Actions の起動が遅れても朝夕を正しく判定する", () => {
    expect(slotFromTime(new Date("2026-12-20T23:10:00Z"))).toBe("morning"); // 8:10 JST
    expect(slotFromTime(new Date("2026-12-21T00:40:00Z"))).toBe("morning"); // 9:40 JST（遅延）
    expect(slotFromTime(new Date("2026-12-21T09:10:00Z"))).toBe("evening"); // 18:10 JST
  });
});

describe("sendReminders", () => {
  it("1台失敗しても他の端末には送り、結果を集計する", async () => {
    sendNotification.mockImplementation(async (s: { endpoint: string }) => {
      if (s.endpoint.endsWith("/b")) throw Object.assign(new Error("gone"), { statusCode: 410 });
      if (s.endpoint.endsWith("/c")) throw Object.assign(new Error("server"), { statusCode: 500 });
      return {};
    });
    const result = await sendReminders([sub("a"), sub("b"), sub("c")], "morning", vapid);
    expect(result).toEqual({ sent: 1, expired: 1, failed: 1 });
    expect(JSON.parse(sendNotification.mock.calls[0][1]).title).toBeTruthy();
  });
  it("夕方は復習ページへ誘導するメッセージを含む", () => {
    const urls = [0, 1, 2].map((d) => pickMessage("evening", new Date(d * 86_400_000)).url);
    expect(urls).toContain("review/");
  });
});
