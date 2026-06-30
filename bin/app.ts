#!/usr/bin/env node
import * as cdk from 'aws-cdk-lib';
import * as dotenv from 'dotenv';
import { IamPasswordPolicyStack } from '../lib/stacks/iam-password-policy-stack';
import { S3BlockPublicAccessStack } from '../lib/stacks/s3-block-public-access-stack';
import { CloudTrailBucketStack } from '../lib/stacks/cloudtrail-bucket-stack';
import { CloudTrailStack } from '../lib/stacks/cloudtrail-stack';
import { BillingBudgetStack } from '../lib/stacks/billing-budget-stack';
import { AccountContactsStack } from '../lib/stacks/account-contacts-stack';
import { environments } from '../lib/config/environments';

dotenv.config();

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}. See .env.example`);
  return value;
}

const app = new cdk.App();

// Global tags — applied to every resource in every stack
cdk.Tags.of(app).add('Creator', requireEnv('CREATOR_EMAIL'));
cdk.Tags.of(app).add('CreatedAt', '30:06:2026');

const stage = app.node.tryGetContext('stage') ?? 'dev';
const config = environments[stage];

if (!config) {
  throw new Error(`Unknown stage: "${stage}". Valid stages: ${Object.keys(environments).join(', ')}`);
}

// ── Deployment order ────────────────────────────────────────────────────────
//
//  1. IamPasswordPolicyStack          — IAM baseline, no deps
//  2. S3BlockPublicAccessStack         — account-level S3 guard must exist before any bucket
//  3. CloudTrailBucketStack            — depends on (2) via addDependency
//  4. CloudTrailStack                  — depends on (3) via cross-stack bucket reference (CDK auto-tracks)
//  5. BillingBudgetStack               — no deps
//  6. AccountContactsStack             — no deps

const iamPasswordPolicyStack = new IamPasswordPolicyStack(app, `${config.stackPrefix}-IamPasswordPolicyStack`, {
  env: config.env,
  tags: { Stage: stage, Project: 'cdk-templates' },
});

const s3BlockPublicAccessStack = new S3BlockPublicAccessStack(app, `${config.stackPrefix}-S3BlockPublicAccessStack`, {
  env: config.env,
  tags: { Stage: stage, Project: 'cdk-templates' },
});
// IAM password policy and S3 block public access are independent baseline controls;
// enforce IAM first so it is active before any role/user resources are created
s3BlockPublicAccessStack.addDependency(iamPasswordPolicyStack);

const cloudTrailBucketStack = new CloudTrailBucketStack(app, `${config.stackPrefix}-CloudTrailBucketStack`, {
  env: config.env,
  tags: { Stage: stage, Project: 'cdk-templates' },
});
// Bucket must not be created until the account-level S3 block public access is in place
cloudTrailBucketStack.addDependency(s3BlockPublicAccessStack);

const cloudTrailStack = new CloudTrailStack(app, `${config.stackPrefix}-CloudTrailStack`, {
  env: config.env,
  tags: { Stage: stage, Project: 'cdk-templates' },
  cloudTrailBucket: cloudTrailBucketStack.bucket,
  // CDK automatically adds a DependsOn from this stack to CloudTrailBucketStack
  // via the cross-stack bucket reference — no explicit addDependency needed
});

new BillingBudgetStack(app, `${config.stackPrefix}-BillingBudgetStack`, {
  env: config.env,
  tags: { Stage: stage, Project: 'cdk-templates' },
  monthlyLimitUsd: 100,
  alertEmail: requireEnv('ALERT_EMAIL'),
});

const sharedContact = {
  email: requireEnv('CONTACT_EMAIL'),
  phone: requireEnv('CONTACT_PHONE'),
};

new AccountContactsStack(app, `${config.stackPrefix}-AccountContactsStack`, {
  env: config.env,
  tags: { Stage: stage, Project: 'cdk-templates' },
  billing: { ...sharedContact, name: 'TechXCorp Billing', title: 'Billing' },
  operations: { ...sharedContact, name: 'TechXCorp Operations', title: 'Operations' },
  security: { ...sharedContact, name: 'TechXCorp Security', title: 'Security' },
});

// Suppress unused-variable lint warning — cloudTrailStack is kept for future cross-stack references
void cloudTrailStack;
