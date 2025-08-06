# TODO App Architecture (Simple Version)

## System Architecture

```
┌─────────────────┐
│  User Browser   │
└────────┬────────┘
         │ 1. Access https://d3buhhosrcok41.cloudfront.net
         ▼
┌─────────────────────────────────────────────────┐
│            CloudFront Distribution              │
│  ┌───────────────────────────────────────────┐  │
│  │         Lambda@Edge (us-east-1)           │  │
│  │  - Authentication check                   │  │
│  │  - EntraID OAuth2.0 integration          │  │
│  │  - Token validation                      │  │
│  └───────────────────────────────────────────┘  │
└────────┬────────────────────────┬───────────────┘
         │                        │
         │ 2. If not authenticated│ 3. If authenticated
         ▼                        ▼
┌─────────────────┐      ┌─────────────────┐
│  Microsoft      │      │   S3 Bucket     │
│  EntraID        │      │  - index.html   │
│  (Login)        │      │  - styles.css   │
└─────────────────┘      │  - app.js       │
                         └────────┬────────┘
                                  │
                         4. API calls /api/*
                                  ▼
                         ┌─────────────────┐
                         │ API Gateway v2  │
                         │   (HTTP API)    │
                         └────────┬────────┘
                                  │
                                  ▼
                         ┌─────────────────┐
                         │ Lambda Function │
                         │ (Hono Framework)│
                         └────────┬────────┘
                                  │
                                  ▼
                         ┌─────────────────┐
                         │    DynamoDB     │
                         │   TodoTable     │
                         │ PK: id          │
                         │ SK: userId      │
                         └─────────────────┘
```

## Authentication Flow

```
1. User accesses CloudFront URL
   │
   ├─> No auth cookie?
   │   └─> Redirect to EntraID login
   │       └─> User logs in
   │           └─> Redirect back with code
   │               └─> Lambda@Edge exchanges code for token
   │                   └─> Set cookie & redirect to app
   │
   └─> Has valid auth cookie?
       └─> Serve application from S3
           └─> App makes API calls with user context
```

## Key Components

### Frontend
- **Hosting**: S3 + CloudFront
- **Technology**: HTML, CSS, JavaScript (Vanilla)
- **Authentication**: Checks localStorage for user info

### Authentication Layer
- **Lambda@Edge**: Runs at CloudFront edge locations
- **Location**: Must be deployed in us-east-1
- **Function**: Handles OAuth2.0 flow with EntraID

### Backend API
- **API Gateway**: HTTP API (v2)
- **Lambda**: Node.js 20.x with Hono framework
- **Database**: DynamoDB with composite key (id + userId)

### Infrastructure
- **IaC**: AWS CDK (TypeScript)
- **Build**: esbuild (no Docker required)
- **Package Manager**: pnpm

## Deployment Notes

1. **Region Requirements**:
   - Lambda@Edge: us-east-1 (required)
   - Other resources: Any region (ap-northeast-1)

2. **EntraID Configuration**:
   - Redirect URI: https://[cloudfront-domain]/callback
   - Required scopes: openid, profile, email

3. **Security Features**:
   - HTTPS enforced
   - HttpOnly cookies
   - User isolation in DynamoDB
   - JWT token validation