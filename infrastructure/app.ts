#!/usr/bin/env node
import 'source-map-support/register';
import * as cdk from 'aws-cdk-lib';
import { AppStack } from './app-stack';

const app = new cdk.App();

const tenantId = app.node.tryGetContext('tenantId') || process.env.ENTRAID_TENANT_ID || '';
const clientId = app.node.tryGetContext('clientId') || process.env.ENTRAID_CLIENT_ID || '';
const clientSecret = app.node.tryGetContext('clientSecret') || process.env.ENTRAID_CLIENT_SECRET || '';

// メインスタック（us-east-1で作成）
new AppStack(app, 'AppStack', {
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: 'us-east-1', // Lambda@Edgeのため
  },
  tenantId,
  clientId,
  clientSecret,
});