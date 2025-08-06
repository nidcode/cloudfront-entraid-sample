# Entra ID (Azure AD) セットアップガイド

## 1. Entra IDアプリケーションの登録

1. [Azure Portal](https://portal.azure.com) にログイン
2. **Azure Active Directory** → **アプリの登録** → **新規登録**
3. 以下の情報を入力：
   - **名前**: TODO App
   - **サポートされているアカウントの種類**: 任意の組織ディレクトリ内のアカウント
   - **リダイレクトURI**: 
     - 種類: `Web`
     - URI: `https://[CloudFront URL]/callback`

## 2. クライアントシークレットの作成

1. 登録したアプリケーションを開く
2. **証明書とシークレット** → **新しいクライアント シークレット**
3. 説明を入力して作成
4. **値**をコピー（一度しか表示されません）

## 3. 必要な情報の確認

- **テナントID**: 概要ページの「ディレクトリ (テナント) ID」
- **クライアントID**: 概要ページの「アプリケーション (クライアント) ID」
- **クライアントシークレット**: 上記で作成した値

## 4. APIのアクセス許可

1. **APIのアクセス許可** → **アクセス許可の追加**
2. **Microsoft Graph** → **委任されたアクセス許可**
3. 以下を選択：
   - `openid`
   - `profile`
   - `email`
   - `User.Read`

## 5. 環境変数の設定

```bash
export ENTRAID_TENANT_ID="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
export ENTRAID_CLIENT_ID="yyyyyyyy-yyyy-yyyy-yyyy-yyyyyyyyyyyy"
export ENTRAID_CLIENT_SECRET="your-client-secret"
```

## 6. デプロイ

```bash
./deploy.sh
```

## 7. リダイレクトURIの更新

デプロイ完了後、CloudFormationの出力に表示されるURLを使用して、
Entra IDアプリケーションのリダイレクトURIを更新：

1. Azure Portalでアプリケーションを開く
2. **認証** → **Web** → **リダイレクトURI**
3. `https://[実際のCloudFront URL]/callback` を追加

## トラブルシューティング

### ログインループが発生する場合
- リダイレクトURIが正しく設定されているか確認
- CloudFront URLがHTTPSであることを確認

### 認証エラーが発生する場合
- クライアントシークレットの有効期限を確認
- テナントIDとクライアントIDが正しいか確認

### アクセス拒否エラーが発生する場合
- APIのアクセス許可が正しく設定されているか確認
- 管理者の同意が必要な場合は、管理者に依頼