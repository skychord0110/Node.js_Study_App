import * as fs from "node:fs";
import * as cdk from "aws-cdk-lib";
import { Construct } from "constructs";
import * as apigw from "aws-cdk-lib/aws-apigatewayv2";
import { HttpLambdaIntegration } from "aws-cdk-lib/aws-apigatewayv2-integrations";
import * as cloudfront from "aws-cdk-lib/aws-cloudfront";
import * as origins from "aws-cdk-lib/aws-cloudfront-origins";
import * as dynamodb from "aws-cdk-lib/aws-dynamodb";
import * as lambda from "aws-cdk-lib/aws-lambda";
import { NodejsFunction, OutputFormat } from "aws-cdk-lib/aws-lambda-nodejs";
import * as logs from "aws-cdk-lib/aws-logs";
import * as s3 from "aws-cdk-lib/aws-s3";
import * as s3deploy from "aws-cdk-lib/aws-s3-deployment";
import * as scheduler from "aws-cdk-lib/aws-scheduler";
import * as targets from "aws-cdk-lib/aws-scheduler-targets";
import * as secretsmanager from "aws-cdk-lib/aws-secretsmanager";

export interface LearningAppStackProps extends cdk.StackProps {
  /** VAPID 鍵（JSON: publicKey / privateKey / subject）を入れた Secrets Manager のシークレット名 */
  vapidSecretName: string;
  /** next build で出力された静的ファイルのディレクトリ（web/out） */
  webAssetPath: string;
}

export class LearningAppStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: LearningAppStackProps) {
    super(scope, id, props);

    // ---------- データ：通知の購読情報 ----------
    const table = new dynamodb.TableV2(this, "Subscriptions", {
      partitionKey: { name: "id", type: dynamodb.AttributeType.STRING },
      billing: dynamodb.Billing.onDemand(),
      removalPolicy: cdk.RemovalPolicy.DESTROY, // 学習用。本番なら RETAIN
    });

    const vapidSecret = secretsmanager.Secret.fromSecretNameV2(this, "VapidSecret", props.vapidSecretName);

    // ---------- Lambda（Node.js 22 / arm64） ----------
    const commonFnProps = {
      runtime: lambda.Runtime.NODEJS_22_X,
      architecture: lambda.Architecture.ARM_64,
      memorySize: 256,
      environment: {
        TABLE_NAME: table.tableName,
        VAPID_SECRET_NAME: props.vapidSecretName,
      },
      bundling: {
        format: OutputFormat.ESM,
        minify: true,
        sourceMap: true,
        // ESM で CommonJS ライブラリ（web-push）を使うための定番の回避策
        banner: "import { createRequire } from 'module';const require = createRequire(import.meta.url);",
        externalModules: ["@aws-sdk/*"], // Lambda ランタイム同梱の SDK v3 を使う
      },
    };

    const apiFn = new NodejsFunction(this, "ApiFunction", {
      ...commonFnProps,
      entry: new URL("../lambda/api.ts", import.meta.url).pathname,
      timeout: cdk.Duration.seconds(10),
      logGroup: new logs.LogGroup(this, "ApiLogs", {
        retention: logs.RetentionDays.ONE_MONTH,
        removalPolicy: cdk.RemovalPolicy.DESTROY,
      }),
    });
    table.grantReadWriteData(apiFn);
    vapidSecret.grantRead(apiFn);

    const sendFn = new NodejsFunction(this, "SendReminderFunction", {
      ...commonFnProps,
      entry: new URL("../lambda/send-reminder.ts", import.meta.url).pathname,
      timeout: cdk.Duration.minutes(2),
      logGroup: new logs.LogGroup(this, "SendReminderLogs", {
        retention: logs.RetentionDays.ONE_MONTH,
        removalPolicy: cdk.RemovalPolicy.DESTROY,
      }),
    });
    table.grantReadWriteData(sendFn);
    vapidSecret.grantRead(sendFn);

    // ---------- API Gateway（HTTP API） ----------
    const httpApi = new apigw.HttpApi(this, "Api", { createDefaultStage: false });
    httpApi.addStage("DefaultStage", {
      stageName: "$default",
      autoDeploy: true,
      throttle: { rateLimit: 5, burstLimit: 10 }, // 個人用なので低めに制限
    });
    const integration = new HttpLambdaIntegration("ApiIntegration", apiFn);
    httpApi.addRoutes({ path: "/api/push/public-key", methods: [apigw.HttpMethod.GET], integration });
    httpApi.addRoutes({
      path: "/api/subscriptions",
      methods: [apigw.HttpMethod.POST, apigw.HttpMethod.DELETE],
      integration,
    });

    // ---------- 通知スケジュール：毎日 8:10 / 18:10 JST ----------
    const schedules = [
      { id: "MorningReminder", hour: "8", slot: "morning" },
      { id: "EveningReminder", hour: "18", slot: "evening" },
    ];
    for (const s of schedules) {
      new scheduler.Schedule(this, s.id, {
        schedule: scheduler.ScheduleExpression.cron({
          minute: "10",
          hour: s.hour,
          timeZone: cdk.TimeZone.ASIA_TOKYO,
        }),
        target: new targets.LambdaInvoke(sendFn, {
          input: scheduler.ScheduleTargetInput.fromObject({ slot: s.slot }),
          retryAttempts: 2,
          maxEventAge: cdk.Duration.minutes(30),
        }),
        description: `学習リマインダー (${s.slot})`,
      });
    }

    // ---------- フロント：S3 + CloudFront ----------
    const siteBucket = new s3.Bucket(this, "SiteBucket", {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      enforceSSL: true,
      encryption: s3.BucketEncryption.S3_MANAGED,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    });

    // /lessons/xxx/ → /lessons/xxx/index.html に書き換える（静的エクスポート用）
    const rewriteFn = new cloudfront.Function(this, "IndexRewrite", {
      runtime: cloudfront.FunctionRuntime.JS_2_0,
      code: cloudfront.FunctionCode.fromInline(`
function handler(event) {
  var req = event.request;
  if (req.uri.endsWith('/')) req.uri += 'index.html';
  else if (!req.uri.split('/').pop().includes('.')) req.uri += '/index.html';
  return req;
}`),
    });

    const distribution = new cloudfront.Distribution(this, "Distribution", {
      defaultRootObject: "index.html",
      httpVersion: cloudfront.HttpVersion.HTTP2_AND_3,
      priceClass: cloudfront.PriceClass.PRICE_CLASS_200,
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(siteBucket),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
        functionAssociations: [{ function: rewriteFn, eventType: cloudfront.FunctionEventType.VIEWER_REQUEST }],
      },
      additionalBehaviors: {
        // API も同じドメインで配信する → CORS 設定が不要になる
        "/api/*": {
          origin: new origins.HttpOrigin(cdk.Fn.select(2, cdk.Fn.split("/", httpApi.apiEndpoint))),
          viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.HTTPS_ONLY,
          allowedMethods: cloudfront.AllowedMethods.ALLOW_ALL,
          cachePolicy: cloudfront.CachePolicy.CACHING_DISABLED,
          originRequestPolicy: cloudfront.OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER,
        },
      },
      // OAC 経由で存在しないキーを読むと S3 は 403 を返すので、404 ページに寄せる
      errorResponses: [403, 404].map((httpStatus) => ({
        httpStatus,
        responseHttpStatus: 404,
        responsePagePath: "/404.html",
      })),
    });

    if (fs.existsSync(props.webAssetPath)) {
      new s3deploy.BucketDeployment(this, "DeploySite", {
        sources: [s3deploy.Source.asset(props.webAssetPath)],
        destinationBucket: siteBucket,
        distribution, // デプロイ後に CloudFront のキャッシュを無効化
        distributionPaths: ["/*"],
        memoryLimit: 512,
      });
    } else {
      cdk.Annotations.of(this).addWarning(
        `${props.webAssetPath} がありません。先に web で npm run build を実行してください（サイトはデプロイされません）`,
      );
    }

    new cdk.CfnOutput(this, "SiteUrl", { value: `https://${distribution.distributionDomainName}` });
    new cdk.CfnOutput(this, "SendReminderFunctionName", { value: sendFn.functionName });
  }
}
