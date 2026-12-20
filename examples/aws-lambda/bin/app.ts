import * as cdk from "aws-cdk-lib";
import { LearningAppStack } from "../lib/learning-app-stack.js";

const app = new cdk.App();
new LearningAppStack(app, "NodejsLearningApp", {
  env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: process.env.CDK_DEFAULT_REGION ?? "ap-northeast-1" },
  vapidSecretName: app.node.tryGetContext("vapidSecretName"),
  webAssetPath: new URL("../../../web/out", import.meta.url).pathname,
});
