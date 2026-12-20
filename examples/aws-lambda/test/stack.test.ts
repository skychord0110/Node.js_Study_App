import { describe, expect, it } from "vitest";
import * as cdk from "aws-cdk-lib";
import { Match, Template } from "aws-cdk-lib/assertions";
import { LearningAppStack } from "../lib/learning-app-stack.js";

const app = new cdk.App();
const stack = new LearningAppStack(app, "Test", {
  env: { account: "123456789012", region: "ap-northeast-1" },
  vapidSecretName: "nodejs-learning-app/vapid",
  webAssetPath: new URL("../../../web/out", import.meta.url).pathname,
});
const template = Template.fromStack(stack);

describe("LearningAppStack", () => {
  it("8:10 と 18:10 (Asia/Tokyo) のスケジュールがある", () => {
    const schedules = template.findResources("AWS::Scheduler::Schedule");
    const exprs = Object.values(schedules).map((r) => ({
      expr: r.Properties.ScheduleExpression,
      tz: r.Properties.ScheduleExpressionTimezone,
      input: JSON.parse(r.Properties.Target.Input),
    }));
    expect(exprs).toEqual(
      expect.arrayContaining([
        { expr: "cron(10 8 * * ? *)", tz: "Asia/Tokyo", input: { slot: "morning" } },
        { expr: "cron(10 18 * * ? *)", tz: "Asia/Tokyo", input: { slot: "evening" } },
      ]),
    );
  });

  it("Lambda は Node.js 22 / arm64", () => {
    const fns = Object.values(template.findResources("AWS::Lambda::Function", {
      Properties: { Environment: { Variables: { TABLE_NAME: Match.anyValue() } } },
    }));
    expect(fns).toHaveLength(2);
    for (const f of fns) {
      expect(f.Properties.Runtime).toBe("nodejs22.x");
      expect(f.Properties.Architectures).toEqual(["arm64"]);
    }
  });

  it("S3 は非公開で、CloudFront は /api/* を API Gateway に流す", () => {
    template.hasResourceProperties("AWS::S3::Bucket", {
      PublicAccessBlockConfiguration: Match.objectLike({ BlockPublicAcls: true, RestrictPublicBuckets: true }),
    });
    template.hasResourceProperties("AWS::CloudFront::Distribution", {
      DistributionConfig: Match.objectLike({
        CacheBehaviors: Match.arrayWith([Match.objectLike({ PathPattern: "/api/*" })]),
      }),
    });
  });
});
