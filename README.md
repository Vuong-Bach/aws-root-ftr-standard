# AWS Root Account Baseline — CDK TypeScript

Infrastructure-as-code for bootstrapping an AWS root (management) account to meet
[AWS Foundational Technical Review (FTR)](https://aws.amazon.com/partners/foundational-technical-review/)
requirements. Built with [AWS CDK](https://docs.aws.amazon.com/cdk/v2/guide/home.html) v2 + TypeScript.

---

## Prerequisites

| Requirement | Version |
|---|---|
| Node.js | ≥ 18 |
| AWS CDK CLI | 2.x (`npm i -g aws-cdk`) |
| AWS CLI | configured with root/admin credentials |

---

## Setup

```bash
npm install            # also runs `prepare`, which sets core.hooksPath → .githooks
cp .env.example .env   # fill in real values before deploying
```

### GPG commit signing (required)

This repository manages AWS root account infrastructure. Every commit must be
GPG-signed so changes are traceable to a verified identity. The pre-commit hook
will block any commit where signing is not configured.

**One-time setup per developer machine:**

```bash
# 1. Generate a GPG key (choose RSA 4096 or Ed25519)
gpg --full-generate-key

# 2. List the key ID
gpg --list-secret-keys --keyid-format=long

# 3. Configure git to use it
git config --global user.signingkey <KEY_ID>
git config --global commit.gpgsign true
git config --global gpg.program gpg

# 4. (Optional) Upload the public key to GitHub so commits show "Verified"
gpg --armor --export <KEY_ID> | pbcopy   # macOS — paste into GitHub → Settings → SSH and GPG keys
```

Commits made without a valid signing key will be rejected by `.githooks/pre-commit`.

Required environment variables (see `.env.example`):

| Variable | Used for |
|---|---|
| `CREATOR_EMAIL` | `Creator` tag applied to every resource |
| `ALERT_EMAIL` | Budget & SNS alert recipient |
| `CONTACT_EMAIL` | AWS Alternate Contact email (all 3 types) |
| `CONTACT_PHONE` | AWS Alternate Contact phone (E.164 format) |

---

## Useful commands

| Command | Description |
|---|---|
| `npm run build` | Compile TypeScript |
| `npm run watch` | Watch and recompile |
| `npm run test` | Run Jest unit tests |
| `npm run synth` | Synthesise CloudFormation templates |
| `npm run deploy:dev` | Deploy all stacks to the **dev** stage |
| `npm run deploy:staging` | Deploy all stacks to the **staging** stage |
| `npm run deploy:prod` | Deploy all stacks to the **prod** stage |
| `npx cdk diff` | Compare deployed stack with current state |
| `npx cdk synth --context stage=dev` | Synthesise for a specific stage |

---

## Deployment order

CDK resolves the dependency graph automatically. Explicit `addDependency()` calls enforce
the logical order for stacks that have no cross-stack references:

```
1. IamPasswordPolicyStack
        │ addDependency
        ▼
2. S3BlockPublicAccessStack
        │ addDependency
        ▼
3. CloudTrailBucketStack
        │ cross-stack ref (CDK auto DependsOn)
        ▼
4. CloudTrailStack

5. BillingBudgetStack      ──┐
                              ├── independent, deploy in parallel
6. AccountContactsStack    ──┘
```

---

## Resources table

All AWS resources created by `cdk deploy`. Names containing `<account>` are resolved to the
deploying AWS account ID at synth time.

### Stack 1 — `IamPasswordPolicyStack`

| Resource type | Name / ID | Key settings |
|---|---|---|
| `AWS::IAM::AccountPasswordPolicy` | *(account singleton)* | Min 14 chars · upper/lower/numbers/symbols · 90-day expiry · 24-password history · CIS AWS Benchmark Level 1 |

---

### Stack 2 — `S3BlockPublicAccessStack`

| Resource type | Name / ID | Key settings |
|---|---|---|
| `AWS::S3::AccountPublicAccessBlock` | *(account singleton)* | All 4 flags enabled — blocks new & existing public ACLs and bucket policies |

---

### Stack 3 — `CloudTrailBucketStack`

| Resource type | Name / ID | Key settings |
|---|---|---|
| `AWS::S3::Bucket` | `cloudtrail-access-logs-<account>` | Access logs destination for the trail bucket · SSE-S3 · SSL-only · RETAIN |
| `AWS::S3::BucketPolicy` | *(on access logs bucket)* | CDK-generated SSL-enforcement policy |
| `AWS::S3::Bucket` | `cloudtrail-logs-<account>` | Trail log storage · Object Lock Compliance 90 days · versioning · SSE-S3 · server access logging · SSL-only · RETAIN |
| `AWS::S3::BucketPolicy` | *(on trail bucket)* | CloudTrail `GetBucketAcl` + `PutObject` (scoped to account) · `DenyDeleteObject` for all principals |

---

### Stack 4 — `CloudTrailStack`

| Resource type | Name / ID | Key settings |
|---|---|---|
| `AWS::KMS::Key` | *(key ID)* | Encrypts CloudTrail log files and CloudWatch Logs group · annual key rotation · RETAIN |
| `AWS::KMS::Alias` | `alias/cloudtrail-management` | Friendly name for the CloudTrail KMS key |
| `AWS::Logs::LogGroup` | `/aws/cloudtrail/management` | Near-real-time trail delivery · 1-year retention · KMS-encrypted · RETAIN |
| `AWS::IAM::Role` | *(CDK-generated)* | Allows `cloudtrail.amazonaws.com` to deliver events to CloudWatch Logs |
| `AWS::CloudTrail::Trail` | `account-management-trail` | Multi-region · all management events (Read + Write) · global service events · SSE-KMS · log file validation (SHA-256) |

---

### Stack 5 — `BillingBudgetStack`

| Resource type | Name / ID | Key settings |
|---|---|---|
| `AWS::KMS::Key` | *(key ID)* | Encrypts SNS topic at rest · annual key rotation · RETAIN |
| `AWS::KMS::Alias` | `alias/budget-alert-topic` | Friendly name for the budget SNS KMS key |
| `AWS::SNS::Topic` | `monthly-budget-alerts` | KMS-encrypted · `budgets.amazonaws.com` publish scoped to account |
| `AWS::SNS::TopicPolicy` | *(on topic)* | `AllowBudgetsPublish` with `aws:SourceAccount` condition |
| `AWS::SNS::Subscription` | `ALERT_EMAIL` (email) | Email subscription — requires manual confirmation after deploy |
| `AWS::Budgets::Budget` | `monthly-account-budget` | $100/month · alert at 80% actual (email) · 100% actual (email + SNS) · 100% forecasted (email) |
| `AWS::CE::AnomalyMonitor` | `aws-services-anomaly-monitor` | Dimensional monitor across all AWS services |
| `AWS::CE::AnomalySubscription` | `cost-anomaly-alerts` | Immediate alert when anomaly ≥ $50 **or** ≥ 20% of normal spend |

---

### Stack 6 — `AccountContactsStack`

| Resource type | Name / ID | Key settings |
|---|---|---|
| `AWS::Account::AlternateContact` | `BILLING` | Receives invoices and billing alerts |
| `AWS::Account::AlternateContact` | `OPERATIONS` | Receives maintenance windows and EC2 retirement notices |
| `AWS::Account::AlternateContact` | `SECURITY` | Receives abuse reports and AWS security bulletins |

---

## Global tags

Every resource in every stack receives these tags automatically via `cdk.Tags.of(app)`:

| Tag key | Value |
|---|---|
| `Creator` | `CREATOR_EMAIL` env var |
| `CreatedAt` | `30:06:2026` |
| `Stage` | `dev` / `staging` / `prod` |
| `Project` | `cdk-templates` |

---

## Post-deploy checklist

- [ ] Confirm SNS email subscription (`ALERT_EMAIL` inbox → click confirmation link)
- [ ] Update `CONTACT_PHONE` in `.env` with a real phone number and redeploy `AccountContactsStack`
- [ ] Verify CloudTrail trail status shows **Logging** in the console
- [ ] Confirm Cost Anomaly Detection monitor is active in AWS Cost Management console
