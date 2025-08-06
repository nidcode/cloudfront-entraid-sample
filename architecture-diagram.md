# TODO App Architecture Diagram

## System Architecture

```mermaid
graph TB
    U[User Browser]
    CF[CloudFront]
    LE[Lambda Edge]
    EID[EntraID]
    S3[S3 Bucket]
    APIG[API Gateway]
    LF[Lambda]
    DDB[(DynamoDB)]

    U -->|1.Access| CF
    CF -->|2.Auth Check| LE
    LE -->|3.No Token| EID
    EID -->|4.Login| U
    U -->|5.Callback| CF
    LE -->|6.Token Exchange| EID
    LE -->|7.Set Cookie| U
    CF -->|8.Static Files| S3
    CF -->|9.API| APIG
    APIG --> LF
    LF --> DDB

    style CF fill:#ff9900
    style LE fill:#ff6600
    style S3 fill:#569a31
    style APIG fill:#ff4b00
    style LF fill:#ff9900
    style DDB fill:#3334b9
    style EID fill:#0078d4
```

## Authentication Flow

```mermaid
sequenceDiagram
    participant User
    participant CloudFront
    participant LambdaEdge
    participant EntraID
    participant S3
    participant APIGateway
    participant Lambda
    participant DynamoDB

    User->>CloudFront: 1. Access https://d3buhhosrcok41.cloudfront.net
    CloudFront->>LambdaEdge: 2. Viewer Request Event
    LambdaEdge->>LambdaEdge: 3. Check auth-token cookie
    
    alt No valid token
        LambdaEdge-->>User: 4. Redirect to EntraID login
        User->>EntraID: 5. Login with credentials
        EntraID-->>User: 6. Redirect to /callback?code=xxx
        User->>CloudFront: 7. Access /callback with code
        CloudFront->>LambdaEdge: 8. Process callback
        LambdaEdge->>EntraID: 9. Exchange code for tokens
        EntraID-->>LambdaEdge: 10. Return id_token & access_token
        LambdaEdge->>LambdaEdge: 11. Extract user info from id_token
        LambdaEdge-->>User: 12. Set auth-token cookie & redirect to app
    end

    User->>CloudFront: 13. Access app with valid cookie
    CloudFront->>S3: 14. Fetch static files
    S3-->>User: 15. Return HTML/CSS/JS

    User->>CloudFront: 16. API Request to /api/todos
    CloudFront->>APIGateway: 17. Forward API request
    APIGateway->>Lambda: 18. Invoke Lambda function
    Lambda->>DynamoDB: 19. Query/Update todos
    DynamoDB-->>Lambda: 20. Return data
    Lambda-->>APIGateway: 21. Return response
    APIGateway-->>CloudFront: 22. Forward response
    CloudFront-->>User: 23. Return JSON data
```

## Component Details

### Frontend (S3 + CloudFront)
- **Technology**: HTML, CSS, Vanilla JavaScript
- **Hosting**: S3 Static Website + CloudFront CDN
- **Authentication**: Checks localStorage for user info
- **API Communication**: Direct to API Gateway (temporary)

### Authentication (Lambda Edge)
- **Type**: Viewer Request trigger
- **Runtime**: Node.js 20.x
- **Location**: us-east-1 (Lambda Edge requirement)
- **Functions**:
  - Check authentication cookie
  - Handle OAuth2 callback
  - Token validation
  - User info extraction from JWT

### Backend API (Lambda + API Gateway)
- **Framework**: Hono (lightweight web framework)
- **Runtime**: Node.js 20.x
- **API Gateway**: HTTP API (v2)
- **Endpoints**:
  - GET /api/todos
  - POST /api/todos
  - PUT /api/todos/:id
  - DELETE /api/todos/:id

### Database (DynamoDB)
- **Table Name**: TodoTable
- **Primary Key**: id (todo ID)
- **Global Secondary Index**: userId-index
- **Billing**: Pay per request

### Infrastructure as Code
- **Tool**: AWS CDK (TypeScript)
- **Stack**: Single stack deployed to us-east-1
- **Package Manager**: pnpm
- **Build**: esbuild (no Docker required)

## Security Features
1. **Authentication**: EntraID (Azure AD) OAuth2.0
2. **Cookie Security**: HttpOnly, Secure, SameSite=Strict
3. **HTTPS**: Enforced by CloudFront
4. **User Isolation**: Each user can only access their own todos
5. **Token Validation**: JWT validation in Lambda@Edge

## Deployment Regions
- **Lambda Edge**: us-east-1 (required)
- **Other Resources**: us-east-1
- **CloudFront**: Global