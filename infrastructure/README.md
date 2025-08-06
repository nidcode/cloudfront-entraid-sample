# Lambda@Edge認証の使い方

## 基本的な使い方

### 1. 既存のCloudFront Distributionに認証を追加

```typescript
import { AuthLambdaEdge } from './auth-lambda-edge';

// 認証コンポーネントを作成
const authEdge = new AuthLambdaEdge(this, 'AuthEdge', {
  tenantId: props.tenantId,
  clientId: props.clientId,
  clientSecret: props.clientSecret,
});

// CloudFront Distributionに追加（1行追加するだけ！）
const distribution = new cloudfront.Distribution(this, 'Distribution', {
  defaultBehavior: {
    origin: new origins.S3Origin(bucket),
    viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
    edgeLambdas: [authEdge.authLambda], // ← これだけ！
  },
});
```

### 2. 特定のパスを認証から除外

```typescript
const distribution = new cloudfront.Distribution(this, 'Distribution', {
  defaultBehavior: {
    origin: new origins.S3Origin(bucket),
    edgeLambdas: [authEdge.authLambda], // デフォルトは認証あり
  },
  additionalBehaviors: {
    // 静的アセットは認証なし
    'assets/*': AuthLambdaEdge.createPublicBehavior(
      new origins.S3Origin(bucket),
      'assets/*'
    ),
    // APIも認証なし（APIで独自認証する場合）
    'api/*': {
      origin: new origins.HttpOrigin(apiDomain),
      viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
      // edgeLambdasを指定しないので認証なし
    },
  },
});
```

### 3. 既存のビヘイビアに認証を追加

```typescript
const myBehavior: cloudfront.BehaviorOptions = {
  origin: new origins.S3Origin(bucket),
  cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
};

// 認証を追加
const protectedBehavior = authEdge.addToDefaultBehavior(myBehavior);
```

## 注意事項

### Lambda@Edgeの制限
- **リージョン**: Lambda@Edgeは`us-east-1`でのみ作成可能
- **実行時間**: 最大5秒（Viewer Request）
- **メモリ**: 128MB〜3008MB
- **パッケージサイズ**: 1MB（圧縮後）

### us-east-1での作成が必要な場合

```typescript
// 別スタックとして作成
export class EdgeStack extends cdk.Stack {
  public readonly authFunction: lambda.Function;
  
  constructor(scope: Construct, id: string, props: cdk.StackProps) {
    super(scope, id, {
      ...props,
      env: { region: 'us-east-1' }, // 必須
    });
    
    const authEdge = new AuthLambdaEdge(this, 'AuthEdge', {
      tenantId: props.tenantId,
      clientId: props.clientId,
      clientSecret: props.clientSecret,
    });
    
    this.authFunction = authEdge.authFunction;
  }
}

// メインスタックで参照
const edgeStack = new EdgeStack(app, 'EdgeStack', { ... });
const mainStack = new AppStack(app, 'AppStack', {
  authFunction: edgeStack.authFunction,
  ...
});
```

## カスタマイズ

### 認証をスキップするパスを追加

`lambda-edge-unified.ts`の以下の部分を編集：

```typescript
// 静的アセットとAPIは認証をスキップ
if (uri.startsWith('/api/') || 
    uri.startsWith('/public/') || // ← 追加
    uri.endsWith('.js') || uri.endsWith('.css') || uri.endsWith('.png') || 
    uri.endsWith('.jpg') || uri.endsWith('.ico') || uri.endsWith('.svg')) {
  return request;
}
```

### セッション時間の変更

```typescript
'set-cookie': [{
  key: 'Set-Cookie',
  value: `auth-token=${id_token}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=7200` // 2時間
}]
```