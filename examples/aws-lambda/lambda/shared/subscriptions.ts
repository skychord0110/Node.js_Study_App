import { createHash } from "node:crypto";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";

// ハンドラの外で1回だけ作る（実行環境が再利用されると使い回される）
export const doc = DynamoDBDocumentClient.from(new DynamoDBClient({}));
export const TABLE_NAME = process.env.TABLE_NAME ?? "";

export type StoredSubscription = {
  id: string;
  endpoint: string;
  keys: { p256dh: string; auth: string };
  createdAt: string;
};

/** endpoint は長いので、ハッシュをパーティションキーにする */
export const subscriptionId = (endpoint: string): string =>
  createHash("sha256").update(endpoint).digest("hex");
