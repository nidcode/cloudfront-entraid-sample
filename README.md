# TODO App with Entra ID Authentication

このプロジェクトは、AWS上で動作するサーバーレスTODOアプリケーションです。Entra ID（旧Azure AD）を使用した認証機能を備えています。

## アーキテクチャ

- **フロントエンド**: 静的ファイル（HTML/CSS/JavaScript）をS3でホスティング
- **バックエンド**: Hono frameworkを使用したLambda関数
- **データベース**: DynamoDB
- **認証**: Entra IDとCloudFront Functionsを使用
- **CDN**: CloudFrontで配信

## 構成要素

```
todo-app/
├── backend/          # Hono APIバックエンド
├── frontend/         # 静的フロントエンド
├── auth/             # 認証関連のコード
├── infrastructure/   # CDKインフラストラクチャコード
├── deploy.sh         # デプロイスクリプト
└── README.md         # このファイル
```

## 前提条件

- Node.js 20.x以上
- AWS CLI設定済み
- AWS CDK CLI (`pnpm install -g aws-cdk`)
- Entra IDアプリケーション登録

## Entra IDアプリケーションの設定

1. Azure PortalでEntra IDにアプリケーションを登録
2. 以下の設定を行う：
   - **アプリケーションの種類**: Web
   - **リダイレクトURI**: デプロイ後に表示されるCloudFront URLに`/callback`を追加
   - **サポートされるアカウントの種類**: 任意の組織ディレクトリ内のアカウント
3. クライアントシークレットを作成
4. 以下の値をメモ：
   - テナントID
   - クライアントID
   - クライアントシークレット

## デプロイ手順

1. 環境変数を設定（以下のいずれかの方法）：

   **方法1: .envファイルを使用（推奨）**
   ```bash
   cp .env.example .env
   # .envファイルを編集して値を設定
   ```

   **方法2: 環境変数を直接設定**
   ```bash
   export ENTRAID_TENANT_ID="your-tenant-id"
   export ENTRAID_CLIENT_ID="your-client-id"
   export ENTRAID_CLIENT_SECRET="your-client-secret"
   ```

2. デプロイを実行：
```bash
./deploy.sh
```

3. デプロイ完了後、CloudFormationの出力に表示されるURLを確認

4. Entra IDアプリケーションのリダイレクトURIに、CloudFront URL + `/callback`を追加

**注意**: EntraID認証を有効化するには、以下の環境変数を設定してください：
```bash
export ENTRAID_TENANT_ID="your-tenant-id"
export ENTRAID_CLIENT_ID="your-client-id" 
export ENTRAID_CLIENT_SECRET="your-client-secret"
```

## 使用方法

1. CloudFront URLにアクセス
2. Entra IDでログイン
3. TODOアイテムの作成、更新、削除が可能

## API エンドポイント

- `GET /api/todos` - すべてのTODOを取得
- `GET /api/todos/:id` - 特定のTODOを取得
- `POST /api/todos` - 新しいTODOを作成
- `PUT /api/todos/:id` - TODOを更新
- `DELETE /api/todos/:id` - TODOを削除

## セキュリティ

- CloudFront Functionsで認証をチェック
- 各ユーザーは自分のTODOのみアクセス可能
- HTTPSでの通信を強制
- API GatewayとLambda Function URLは直接アクセス不可（CloudFront経由のみ）
- CloudFrontからのリクエストのみを許可するカスタムヘッダー認証

## トラブルシューティング

### ログイン後にリダイレクトされない
- Entra IDアプリケーションのリダイレクトURIが正しく設定されているか確認

### 認証エラーが発生する
- 環境変数が正しく設定されているか確認
- クライアントシークレットの有効期限を確認

### TODOが表示されない
- CloudWatchログでLambda関数のエラーを確認
- DynamoDBテーブルへのアクセス権限を確認

## クリーンアップ

リソースを削除する場合：
```bash
pnpm exec cdk destroy TodoAppStack
```

## ライセンス

MIT