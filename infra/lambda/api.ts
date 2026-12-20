// 通知の購読 API（API Gateway HTTP API → この Lambda）
//   GET    /api/push/public-key   VAPID 公開鍵を返す
//   POST   /api/subscriptions     購読を保存   body: { subscription: PushSubscriptionJSON }
//   DELETE /api/subscriptions     購読を削除   body: { endpoint: string }
import { DeleteCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from "aws-lambda";
import { doc, subscriptionId, TABLE_NAME, type StoredSubscription } from "./shared/subscriptions.js";
import { getVapidKeys } from "./shared/vapid.js";

const json = (statusCode: number, body: unknown): APIGatewayProxyResultV2 => ({
  statusCode,
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});

class BadRequest extends Error {}

function parseBody(event: APIGatewayProxyEventV2): Record<string, unknown> {
  if (!event.body) throw new BadRequest("body is required");
  if (event.body.length > 4096) throw new BadRequest("body too large");
  const text = event.isBase64Encoded ? Buffer.from(event.body, "base64").toString("utf8") : event.body;
  try {
    const parsed: unknown = JSON.parse(text);
    if (typeof parsed !== "object" || parsed === null) throw new Error();
    return parsed as Record<string, unknown>;
  } catch {
    throw new BadRequest("invalid json");
  }
}

/** TypeScript の型は実行時に消えるので、外部入力はここで実際にチェックする */
function validateEndpoint(value: unknown): string {
  if (typeof value !== "string") throw new BadRequest("endpoint must be a string");
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new BadRequest("endpoint must be a URL");
  }
  if (url.protocol !== "https:") throw new BadRequest("endpoint must be https");
  return value;
}

function validateSubscription(value: unknown): Pick<StoredSubscription, "endpoint" | "keys"> {
  const sub = value as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | undefined;
  const endpoint = validateEndpoint(sub?.endpoint);
  const { p256dh, auth } = sub?.keys ?? {};
  if (typeof p256dh !== "string" || typeof auth !== "string" || !p256dh || !auth) {
    throw new BadRequest("keys.p256dh and keys.auth are required");
  }
  return { endpoint, keys: { p256dh, auth } };
}

export async function handler(event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> {
  const route = `${event.requestContext.http.method} ${event.rawPath}`;
  try {
    switch (route) {
      case "GET /api/push/public-key": {
        const { publicKey } = await getVapidKeys();
        return json(200, { publicKey });
      }
      case "POST /api/subscriptions": {
        const { endpoint, keys } = validateSubscription(parseBody(event).subscription);
        const item: StoredSubscription = {
          id: subscriptionId(endpoint),
          endpoint,
          keys,
          createdAt: new Date().toISOString(),
        };
        await doc.send(new PutCommand({ TableName: TABLE_NAME, Item: item }));
        return json(201, { id: item.id });
      }
      case "DELETE /api/subscriptions": {
        const endpoint = validateEndpoint(parseBody(event).endpoint);
        await doc.send(new DeleteCommand({ TableName: TABLE_NAME, Key: { id: subscriptionId(endpoint) } }));
        return { statusCode: 204 };
      }
      default:
        return json(404, { message: "not found" });
    }
  } catch (err) {
    if (err instanceof BadRequest) return json(400, { message: err.message });
    // 想定外のエラーは構造化ログに出して 500 を返す（CloudWatch Logs Insights で検索しやすい）
    console.error(JSON.stringify({ level: "error", route, message: (err as Error).message, stack: (err as Error).stack }));
    return json(500, { message: "internal error" });
  }
}
