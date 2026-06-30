# CLAUDE.md — AWS Root Account Baseline CDK

This file is auto-loaded by Claude Code in every session inside this directory.

## Project purpose

Infrastructure-as-code for bootstrapping an AWS root (management) account to satisfy
AWS Foundational Technical Review (FTR) requirements. Built with AWS CDK v2 + TypeScript,
targeting `ap-southeast-1` by default.

## Stack inventory & dependency order

```
1. IamPasswordPolicyStack          — CIS L1 IAM password policy
        │ addDependency
        ▼
2. S3BlockPublicAccessStack        — account-level S3 block (all 4 flags)
        │ addDependency
        ▼
3. CloudTrailBucketStack           — access-logs bucket + trail bucket (Object Lock)
        │ cross-stack ref (CDK auto DependsOn)
        ▼
4. CloudTrailStack                 — KMS key, CWL group, multi-region trail

5. BillingBudgetStack   ─┐ independent, no deps
6. AccountContactsStack ─┘
```

Stack IDs follow `${stackPrefix}-${StackName}` where `stackPrefix` ∈ `Dev | Staging | Prod`.
Example: `Dev-IamPasswordPolicyStack`.

## Source layout

```
bin/app.ts                        — CDK entry point; loads dotenv, wires deps, applies tags
lib/config/environments.ts        — dev / staging / prod stage configs (region + prefix)
lib/stacks/
  iam-password-policy-stack.ts
  s3-block-public-access-stack.ts
  cloudtrail-bucket-stack.ts
  cloudtrail-stack.ts
  billing-budget-stack.ts
  account-contacts-stack.ts
test/stacks/                      — Jest + @aws-cdk/assertions tests (34 tests, all green)
.githooks/pre-commit              — blocks commits if GPG signing is not configured
.github/workflows/validate.yml   — CI: lint → tsc → test → synth
```

## Environment variables

Sensitive / PII values live in `.env` (gitignored — never commit).
Copy `.env.example` and fill in real values before deploying.

| Variable | Used for |
|---|---|
| `CREATOR_EMAIL` | `Creator` tag on every resource |
| `ALERT_EMAIL` | SNS budget alert recipient |
| `CONTACT_EMAIL` | AWS Alternate Contact email (all 3 types) |
| `CONTACT_PHONE` | AWS Alternate Contact phone (E.164, placeholder `+84-000-000-0000`) |

`dotenv.config()` does **not** override already-set env vars — CI env vars in
`.github/workflows/validate.yml` therefore take precedence over any `.env` file.

## Development commands

```bash
npm install          # also sets core.hooksPath → .githooks via prepare script
npm run lint         # ESLint 10 flat config (eslint.config.mjs)
npm run lint:fix     # auto-fix lint errors
npx tsc --noEmit     # type-check without emitting
npm test             # Jest unit tests
npm run synth        # cdk synth (dev stage)
npx cdk synth --context stage=prod   # synth for a specific stage
npm run deploy:dev   # deploy dev stage
```

## Key design decisions

- **`cdk.CfnResource` for missing L1 wrappers** — CDK has no L1 classes for
  `AWS::IAM::AccountPasswordPolicy`, `AWS::S3::AccountPublicAccessBlock`, or
  `AWS::Account::AlternateContact`. Use `cdk.CfnResource` with the raw CloudFormation
  type string. Do not try to import non-existent classes like `iam.CfnAccountPasswordPolicy`.

- **Cross-stack bucket reference** — `cloudTrailBucketStack.bucket` is passed directly to
  `CloudTrailStack`. CDK auto-generates a CFn Export/Import and a `DependsOn`, so no
  `addDependency` is needed between those two stacks.

- **`void cloudTrailStack`** in `bin/app.ts` suppresses the `@typescript-eslint/no-unused-vars`
  warning. `no-void: 'off'` in `eslint.config.mjs` allows this pattern.

- **SNS + KMS for budget alerts** — `AllowBudgetsPublish` SNS policy and `AllowBudgetsKmsAccess`
  KMS policy both use `aws:SourceAccount` conditions to prevent cross-account abuse.

- **All sensitive resources use `RemovalPolicy.RETAIN`** — S3 buckets, KMS keys, CWL log group,
  CloudTrail trail. Never change to DESTROY on prod.

- **Global tags** via `cdk.Tags.of(app)` — `Creator`, `CreatedAt`. Per-stack tags `Stage` and
  `Project` are passed in the stack's `tags` prop from `bin/app.ts`.

## GPG commit signing (required)

Every commit must be GPG-signed. The pre-commit hook will reject unsigned commits.

```bash
gpg --full-generate-key
gpg --list-secret-keys --keyid-format=long   # copy KEY_ID
git config --global user.signingkey <KEY_ID>
git config --global commit.gpgsign true
git config --global gpg.program gpg
```

## CI / GitHub Actions

`.github/workflows/validate.yml` runs on push/PR to `main`/`master`:
lint → tsc --noEmit → npm test → cdk synth --context stage=dev

Uses dummy env vars (`ci@placeholder.local`, `+00-000-000-0000`) — no real PII in CI.
Account ID is hardcoded as `123456789012` for synth-only validation.

## Hard constraints

- **Never commit `.env`** — it contains PII (email + phone). It is gitignored.
- **Never use `RemovalPolicy.DESTROY`** on CloudTrail buckets or KMS keys in production.
- **`CONTACT_PHONE` is a placeholder** — must be replaced with a real E.164 number before deploying `AccountContactsStack`.
- **Do not skip the pre-commit hook** (`--no-verify`) unless the user explicitly requests it.
- **Target region: `ap-southeast-1`** — hardcoded as default in `lib/config/environments.ts`.
