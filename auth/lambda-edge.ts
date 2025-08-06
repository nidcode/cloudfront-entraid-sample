import { CloudFrontRequestHandler } from 'aws-lambda';
import axios from 'axios';
import * as jwt from 'jsonwebtoken';

// 環境変数（Lambda@Edgeでは直接使えないため、ビルド時に埋め込む）
const TENANT_ID = process.env.TENANT_ID!;
const CLIENT_ID = process.env.CLIENT_ID!;
const CLIENT_SECRET = process.env.CLIENT_SECRET!;

export const handler: CloudFrontRequestHandler = async (event) => {
  const request = event.Records[0].cf.request;
  const uri = request.uri;
  const headers = request.headers;
  const querystring = request.querystring || '';
  
  // 静的アセットとAPIは認証をスキップ
  if (uri.startsWith('/api/') || 
      uri.endsWith('.js') || uri.endsWith('.css') || uri.endsWith('.png') || 
      uri.endsWith('.jpg') || uri.endsWith('.ico') || uri.endsWith('.svg')) {
    return request;
  }
  
  // ログアウト処理
  if (uri === '/logout') {
    return {
      status: '302',
      statusDescription: 'Found',
      headers: {
        location: [{
          key: 'Location',
          value: `https://login.microsoftonline.com/${TENANT_ID}/oauth2/v2.0/logout`
        }],
        'set-cookie': [{
          key: 'Set-Cookie',
          value: 'auth-token=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT'
        }]
      }
    } as any;
  }
  
  // コールバック処理
  if (uri === '/callback') {
    const params = new URLSearchParams(querystring);
    const code = params.get('code');
    const state = params.get('state') || '/';
    
    if (!code) {
      return {
        status: '302',
        statusDescription: 'Found',
        headers: {
          location: [{
            key: 'Location',
            value: '/'
          }]
        }
      } as any;
    }
    
    try {
      // トークン交換
      const tokenResponse = await axios.post(
        `https://login.microsoftonline.com/${TENANT_ID}/oauth2/v2.0/token`,
        new URLSearchParams({
          client_id: CLIENT_ID,
          client_secret: CLIENT_SECRET,
          code: code,
          redirect_uri: `https://${headers.host[0].value}/callback`,
          grant_type: 'authorization_code',
          scope: 'openid profile email'
        }),
        {
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded'
          }
        }
      );
      
      const { id_token } = tokenResponse.data;
      
      // id_tokenから直接ユーザー情報を取得
      const decodedToken = jwt.decode(id_token) as any;
      
      const userInfo = {
        sub: decodedToken.oid || decodedToken.sub,
        email: decodedToken.email || decodedToken.preferred_username || decodedToken.unique_name,
        name: decodedToken.name || decodedToken.given_name + ' ' + decodedToken.family_name
      };
      
      // リダイレクト用HTML
      const html = `
        <!DOCTYPE html>
        <html>
        <head>
          <title>ログイン中...</title>
          <script>
            localStorage.setItem('userInfo', '${JSON.stringify(userInfo)}');
            window.location.href = '${state}';
          </script>
        </head>
        <body>ログイン処理中...</body>
        </html>
      `;
      
      return {
        status: '200',
        statusDescription: 'OK',
        headers: {
          'content-type': [{
            key: 'Content-Type',
            value: 'text/html'
          }],
          'cache-control': [{
            key: 'Cache-Control',
            value: 'no-store'
          }],
          'set-cookie': [{
            key: 'Set-Cookie',
            value: `auth-token=${id_token}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=3600`
          }]
        },
        body: html
      } as any;
      
    } catch (error) {
      console.error('Authentication error:', error);
      return {
        status: '302',
        statusDescription: 'Found',
        headers: {
          location: [{
            key: 'Location',
            value: '/?error=authentication_failed'
          }]
        }
      } as any;
    }
  }
  
  // 通常のリクエスト - 認証チェック
  const cookies = parseCookies(headers.cookie || []);
  const token = cookies['auth-token'];
  
  if (!token) {
    // 未認証 - ログインページへリダイレクト
    const redirectUri = encodeURIComponent(`https://${headers.host[0].value}/callback`);
    const state = encodeURIComponent(uri);
    const loginUrl = `https://login.microsoftonline.com/${TENANT_ID}/oauth2/v2.0/authorize?` +
      `client_id=${CLIENT_ID}&` +
      `response_type=code&` +
      `redirect_uri=${redirectUri}&` +
      `response_mode=query&` +
      `scope=openid%20profile%20email&` +
      `state=${state}`;
    
    return {
      status: '302',
      statusDescription: 'Found',
      headers: {
        location: [{
          key: 'Location',
          value: loginUrl
        }],
        'cache-control': [{
          key: 'Cache-Control',
          value: 'no-store'
        }]
      }
    } as any;
  }
  
  // トークン検証（簡易版）
  try {
    const decoded = jwt.decode(token) as any;
    const now = Math.floor(Date.now() / 1000);
    
    if (decoded.exp && decoded.exp < now) {
      // トークン期限切れ
      throw new Error('Token expired');
    }
    
    // ユーザー情報をヘッダーに追加
    request.headers['x-user-id'] = [{
      key: 'X-User-Id',
      value: decoded.sub || decoded.oid || 'unknown'
    }];
    request.headers['x-user-email'] = [{
      key: 'X-User-Email', 
      value: decoded.email || decoded.preferred_username || 'unknown'
    }];
    
    return request;
    
  } catch (error) {
    // トークンが無効 - ログインページへ
    const redirectUri = encodeURIComponent(`https://${headers.host[0].value}/callback`);
    const loginUrl = `https://login.microsoftonline.com/${TENANT_ID}/oauth2/v2.0/authorize?` +
      `client_id=${CLIENT_ID}&` +
      `response_type=code&` +
      `redirect_uri=${redirectUri}&` +
      `response_mode=query&` +
      `scope=openid%20profile%20email`;
    
    return {
      status: '302',
      statusDescription: 'Found',
      headers: {
        location: [{
          key: 'Location',
          value: loginUrl
        }]
      }
    } as any;
  }
};

function parseCookies(cookieHeaders: any[]): Record<string, string> {
  const cookies: Record<string, string> = {};
  
  cookieHeaders.forEach(header => {
    if (header.value) {
      header.value.split(';').forEach((cookie: string) => {
        const parts = cookie.trim().split('=');
        if (parts.length === 2) {
          cookies[parts[0]] = parts[1];
        }
      });
    }
  });
  
  return cookies;
}