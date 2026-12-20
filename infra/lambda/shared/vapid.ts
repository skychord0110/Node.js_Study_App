import { GetSecretValueCommand, SecretsManagerClient } from "@aws-sdk/client-secrets-manager";

export type VapidKeys = { publicKey: string; privateKey: string; subject: string };

const sm = new SecretsManagerClient({});
let cached: Promise<VapidKeys> | undefined;

/**
 * VAPID 鍵を Secrets Manager から取得する。
 * Promise をモジュール変数にキャッシュするので、同じ実行環境では2回目以降 API を呼ばない。
 */
export function getVapidKeys(): Promise<VapidKeys> {
  cached ??= sm
    .send(new GetSecretValueCommand({ SecretId: process.env.VAPID_SECRET_NAME }))
    .then((res) => {
      const keys = JSON.parse(res.SecretString ?? "{}") as Partial<VapidKeys>;
      if (!keys.publicKey || !keys.privateKey || !keys.subject) {
        throw new Error("VAPID secret must contain publicKey, privateKey and subject");
      }
      return keys as VapidKeys;
    })
    .catch((err) => {
      cached = undefined; // 失敗は次回リトライできるようにキャッシュしない
      throw err;
    });
  return cached;
}

/** テスト用 */
export function resetVapidCache(): void {
  cached = undefined;
}
