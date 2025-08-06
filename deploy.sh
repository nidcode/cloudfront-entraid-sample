#!/bin/bash

set -e

echo "TODO App Deployment Script"
echo "========================="

# Load environment variables from .env file if it exists
if [ -f .env ]; then
    echo "Loading environment variables from .env file..."
    source .env
fi

# Check for required environment variables
if [ -z "$ENTRAID_TENANT_ID" ] || [ -z "$ENTRAID_CLIENT_ID" ] || [ -z "$ENTRAID_CLIENT_SECRET" ]; then
    echo "Error: Required environment variables are not set."
    echo "Please set the following environment variables in .env file or environment:"
    echo "  - ENTRAID_TENANT_ID"
    echo "  - ENTRAID_CLIENT_ID"
    echo "  - ENTRAID_CLIENT_SECRET"
    exit 1
fi

# Install dependencies
echo "Installing dependencies..."
pnpm install

# Build backend
echo "Building backend..."
cd backend
pnpm install
pnpm exec esbuild index.ts --bundle --platform=node --target=node20 --outfile=dist/index.js
cd ..

# Build auth handler
echo "Building auth handler..."
cd auth
pnpm install
pnpm exec esbuild callback-handler.ts --bundle --platform=node --target=node20 --outfile=dist/index.js
cd ..

# Bootstrap CDK (if needed)
echo "Bootstrapping CDK..."
pnpm exec cdk bootstrap

# Deploy the stack
echo "Deploying TODO App stack..."
pnpm exec cdk deploy TodoAppStack \
    --context tenantId=$ENTRAID_TENANT_ID \
    --context clientId=$ENTRAID_CLIENT_ID \
    --context clientSecret=$ENTRAID_CLIENT_SECRET \
    --require-approval never

echo "Deployment complete!"
echo ""
echo "Next steps:"
echo "1. Check the CloudFormation outputs for the application URL"
echo "2. Add the callback URL to your Entra ID app registration"
echo "3. Test the application by accessing the CloudFront URL"