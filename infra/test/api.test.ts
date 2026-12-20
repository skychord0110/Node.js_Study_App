import { beforeEach, describe, expect, it } from "vitest";
import { mockClient } from "aws-sdk-client-mock";
import { DeleteCommand, DynamoDBDocumentClient, PutCommand } from "@aws-sdk/lib-dynamodb";
import { GetSecretValueCommand, SecretsManagerClient } from "@aws-sdk/client-secrets-manager";
import type { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2 } from "aws-lambda";

process.env.TABLE_NAME = "subs";
process.env.VAPID_SECRET_NAME = "vapid";
const ddb = mockClient(DynamoDBDocumentClient);
const sm = mockClient(SecretsManagerClient);
const { handler } = await import("../lambda/api.js");
const { resetVapidCache } = await import("../lambda/shared/vapid.js");

const call = async (method: string, path: string, body?: unknown) =>
  (await handler({
    rawPath: path,
    requestContext: { http: { method } },
    body: body === undefined ? undefined : JSON.stringify(body),
    isBase64Encoded: false,
  } as unknown as APIGatewayProxyEventV2)) as APIGatewayProxyStructuredResultV2;

const validSub = { endpoint: "https://fcm.googleapis.com/fcm/send/abc", keys: { p256dh: "p", auth: "a" } };

beforeEach(() => {
  ddb.reset();
  sm.reset();
  resetVapidCache();
});

describe("api handler", () => {
  it("公開鍵を返す（秘密鍵は返さない）", async () => {
    sm.on(GetSecretValueCommand).resolves({
      SecretString: JSON.stringify({ publicKey: "PUB", privateKey: "PRIV", subject: "mailto:x@example.com" }),
    });
    const res = await call("GET", "/api/push/public-key");
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body!)).toEqual({ publicKey: "PUB" });
  });

  it("購読を保存する", async () => {
    ddb.on(PutCommand).resolves({});
    const res = await call("POST", "/api/subscriptions", { subscription: validSub });
    expect(res.statusCode).toBe(201);
    const put = ddb.commandCalls(PutCommand)[0].args[0].input;
    expect(put.TableName).toBe("subs");
    expect(put.Item).toMatchObject({ endpoint: validSub.endpoint, keys: validSub.keys });
    expect(put.Item!.id).toMatch(/^[0-9a-f]{64}$/);
  });

  it.each([
    ["body なし", undefined],
    ["keys なし", { subscription: { endpoint: validSub.endpoint } }],
    ["http の endpoint", { subscription: { ...validSub, endpoint: "http://example.com" } }],
    ["URL でない endpoint", { subscription: { ...validSub, endpoint: "not a url" } }],
  ])("不正な入力は 400: %s", async (_label, body) => {
    const res = await call("POST", "/api/subscriptions", body);
    expect(res.statusCode).toBe(400);
    expect(ddb.commandCalls(PutCommand)).toHaveLength(0);
  });

  it("購読を削除する（保存時と同じ id で）", async () => {
    ddb.on(PutCommand).resolves({});
    ddb.on(DeleteCommand).resolves({});
    await call("POST", "/api/subscriptions", { subscription: validSub });
    const res = await call("DELETE", "/api/subscriptions", { endpoint: validSub.endpoint });
    expect(res.statusCode).toBe(204);
    const putId = ddb.commandCalls(PutCommand)[0].args[0].input.Item!.id;
    expect(ddb.commandCalls(DeleteCommand)[0].args[0].input.Key).toEqual({ id: putId });
  });

  it("DynamoDB の障害は 500 にする", async () => {
    ddb.on(PutCommand).rejects(new Error("boom"));
    const res = await call("POST", "/api/subscriptions", { subscription: validSub });
    expect(res.statusCode).toBe(500);
  });

  it("未知のルートは 404", async () => {
    expect((await call("GET", "/api/unknown")).statusCode).toBe(404);
  });
});
