import * as cdk from 'aws-cdk-lib';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as path from 'path';
import { Construct } from 'constructs';

export interface AuthLambdaEdgeProps {
  tenantId: string;
  clientId: string;
  clientSecret: string;
}

/**
 * Lambda@Edge認証関数を作成するConstruct
 * 既存のCloudFront Distributionに簡単にアドオンできます
 * 
 * 使用例:
 * ```typescript
 * const authEdge = new AuthLambdaEdge(this, 'AuthEdge', {
 *   tenantId: props.tenantId,
 *   clientId: props.clientId,
 *   clientSecret: props.clientSecret,
 * });
 * 
 * const distribution = new cloudfront.Distribution(this, 'Distribution', {
 *   defaultBehavior: {
 *     origin: new origins.S3Origin(bucket),
 *     edgeLambdas: [authEdge.authLambda], // ← これだけ！
 *   },
 * });
 * ```
 */
export class AuthLambdaEdge extends Construct {
  public readonly authFunction: lambda.Function;
  public readonly authLambda: cloudfront.EdgeLambda;

  constructor(scope: Construct, id: string, props: AuthLambdaEdgeProps) {
    super(scope, id);

    // Lambda@Edge関数を作成
    this.authFunction = new lambda.Function(this, 'Function', {
      runtime: lambda.Runtime.NODEJS_20_X,
      handler: 'index.handler',
      code: lambda.Code.fromAsset(path.join(__dirname, '../auth'), {
        bundling: {
          image: lambda.Runtime.NODEJS_20_X.bundlingImage,
          command: [],
          local: {
            tryBundle(outputDir: string) {
              const authDir = path.join(__dirname, '../auth');
              const commands = [
                '. ~/.nvm/nvm.sh && nvm use v20',
                `cd ${authDir}`,
                'pnpm install --frozen-lockfile',
                `pnpm exec esbuild lambda-edge.ts --bundle --platform=node --target=node20 --outfile=${outputDir}/index.js --external:aws-sdk --define:process.env.TENANT_ID='"${props.tenantId}"' --define:process.env.CLIENT_ID='"${props.clientId}"' --define:process.env.CLIENT_SECRET='"${props.clientSecret}"'`,
              ];
              
              require('child_process').execSync(commands.join(' && '), {
                stdio: 'inherit',
                shell: '/bin/bash',
              });
              
              return true;
            },
          },
        },
      }),
      timeout: cdk.Duration.seconds(5),
      memorySize: 128,
      description: 'EntraID authentication for CloudFront',
    });

    // CloudFrontで使用できる形式に変換
    this.authLambda = {
      eventType: cloudfront.LambdaEdgeEventType.VIEWER_REQUEST,
      functionVersion: this.authFunction.currentVersion,
      includeBody: false,
    };

    // us-east-1でない場合の警告
    if (cdk.Stack.of(this).region !== 'us-east-1') {
      cdk.Annotations.of(this).addWarning(
        'Lambda@Edge functions must be created in us-east-1. ' +
        'Consider using a separate stack in us-east-1 for the Lambda@Edge function.'
      );
    }
  }

  /**
   * 認証をスキップするパスを定義したビヘイビアを作成
   * 静的アセットやAPIエンドポイント用
   */
  public static createPublicBehavior(
    origin: cloudfront.IOrigin,
    pathPattern: string
  ): cloudfront.BehaviorOptions {
    return {
      origin,
      viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
      allowedMethods: cloudfront.AllowedMethods.ALLOW_ALL,
      cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
      // 認証Lambda@Edgeを付けない
    };
  }

  /**
   * 認証が必要なビヘイビアに簡単に追加できるヘルパー
   */
  public addToDefaultBehavior(behavior: cloudfront.BehaviorOptions): cloudfront.BehaviorOptions {
    return {
      ...behavior,
      edgeLambdas: [
        ...(behavior.edgeLambdas || []),
        this.authLambda,
      ],
    };
  }
}