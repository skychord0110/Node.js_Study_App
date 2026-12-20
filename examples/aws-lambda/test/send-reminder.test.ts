import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockClient } from "aws-sdk-client-mock";
import { DeleteCommand, DynamoDBDocumentClient, ScanCommand } from "@aws-sdk/lib-dynamodb";
import { GetSecretValueCommand, SecretsManagerClient } from "@aws-sdk/client-secrets-manager";

const sendNotification = vi.fn();
vi.mock("web-push", () => ({ default: { setVapidDetails: vi.fn(), sendNotification } }));

process.env.TABLE_NAME = "subs";
process.env.VAPID_SECRET_NAME = "vapid";
const ddb = mockClient(DynamoDBDocumentClient);
const sm = mockClient(SecretsManagerClient);
const { handler, pickMessage } = await import("../lambda/send-reminder.js");
const { resetVapidCache } = await import("../lambda/shared/vapid.js");

const sub = (id: string) => ({ id, endpoint: `https://push.example.com/${id}`, keys: { p256dh: "p", auth: "a" } });

beforeEach(() => {
  ddb.reset();
  sm.reset();
  sendNotification.mockReset();
  resetVapidCache();
  sm.on(GetSecretValueCommand).resolves({
    SecretString: JSON.stringify({ publicKey: "PUB", privateKey: "PRIV", subject: "mailto:x@example.com" }),
  });
});

describe("send-reminder", () => {
  it("ページングして全員に送り、410 の購読は削除する", async () => {
    ddb
      .on(ScanCommand)
      .resolvesOnce({ Items: [sub("a"), sub("b")], LastEvaluatedKey: { id: "b" } })
      .resolvesOnce({ Items: [sub("c")] });
    ddb.on(DeleteCommand).resolves({});
    sendNotification.mockImplementation(async (s: { endpoint: string }) => {
      if (s.endpoint.endsWith("/b")) throw Object.assign(new Error("gone"), { statusCode: 410 });
      if (s.endpoint.endsWith("/c")) throw Object.assign(new Error("server"), { statusCode: 500 });
      return {};
    });

    const result = await handler({ slot: "morning" });

    expect(result).toEqual({ sent: 1, removed: 1, failed: 1 });
    expect(ddb.commandCalls(ScanCommand)[1].args[0].input.ExclusiveStartKey).toEqual({ id: "b" });
    expect(ddb.commandCalls(DeleteCommand).map((c) => c.args[0].input.Key)).toEqual([{ id: "b" }]);
    const payload = JSON.parse(sendNotification.mock.calls[0][1]);
    expect(payload.title).toBeTruthy();
  });

  it("夕方は復習ページへ誘導するメッセージを含む", () => {
    const urls = [0, 1, 2].map((d) => pickMessage("evening", new Date(d * 86_400_000)).url);
    expect(urls).toContain("/review/");
  });
});
