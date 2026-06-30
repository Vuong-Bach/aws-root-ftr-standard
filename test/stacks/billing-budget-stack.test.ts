import * as cdk from 'aws-cdk-lib';
import { Template, Match } from 'aws-cdk-lib/assertions';
import { BillingBudgetStack } from '../../lib/stacks/billing-budget-stack';

describe('BillingBudgetStack', () => {
  const app = new cdk.App();
  const stack = new BillingBudgetStack(app, 'TestBillingBudgetStack', {
    env: { account: '123456789012', region: 'ap-southeast-1' },
    monthlyLimitUsd: 100,
    alertEmail: 'vuong.bach@techxcorp.com',
  });
  const template = Template.fromStack(stack);

  test('SNS topic is KMS-encrypted at rest', () => {
    template.hasResourceProperties('AWS::SNS::Topic', {
      KmsMasterKeyId: Match.anyValue(),
    });
  });

  test('SNS policy scopes Budgets publish to this account only', () => {
    template.hasResourceProperties('AWS::SNS::TopicPolicy', {
      PolicyDocument: {
        Statement: Match.arrayWith([
          Match.objectLike({
            Sid: 'AllowBudgetsPublish',
            Effect: 'Allow',
            Principal: { Service: 'budgets.amazonaws.com' },
            Action: 'SNS:Publish',
            Condition: { StringEquals: { 'aws:SourceAccount': '123456789012' } },
          }),
        ]),
      },
    });
  });

  test('KMS key for SNS has rotation enabled', () => {
    template.hasResourceProperties('AWS::KMS::Key', {
      EnableKeyRotation: true,
      Description: 'KMS key for budget alert SNS topic',
    });
  });

  test('Budget service can use the SNS KMS key', () => {
    template.hasResourceProperties('AWS::KMS::Key', {
      KeyPolicy: Match.objectLike({
        Statement: Match.arrayWith([
          Match.objectLike({
            Sid: 'AllowBudgetsKmsAccess',
            Principal: { Service: 'budgets.amazonaws.com' },
            Action: Match.arrayWith(['kms:GenerateDataKey*', 'kms:Decrypt']),
            Condition: { StringEquals: { 'aws:SourceAccount': '123456789012' } },
          }),
        ]),
      }),
    });
  });

  test('creates one monthly cost budget at $100', () => {
    template.hasResourceProperties('AWS::Budgets::Budget', {
      Budget: {
        BudgetName: 'monthly-account-budget',
        BudgetType: 'COST',
        TimeUnit: 'MONTHLY',
        BudgetLimit: { Amount: 100, Unit: 'USD' },
      },
    });
  });

  test('alert 1 — actual >= 80% sends to email', () => {
    template.hasResourceProperties('AWS::Budgets::Budget', {
      NotificationsWithSubscribers: Match.arrayWith([
        Match.objectLike({
          Notification: Match.objectLike({ NotificationType: 'ACTUAL', Threshold: 80 }),
          Subscribers: Match.arrayWith([
            Match.objectLike({ SubscriptionType: 'EMAIL' }),
          ]),
        }),
      ]),
    });
  });

  test('alert 2 — actual >= 100% sends to email + SNS', () => {
    template.hasResourceProperties('AWS::Budgets::Budget', {
      NotificationsWithSubscribers: Match.arrayWith([
        Match.objectLike({
          Notification: Match.objectLike({ NotificationType: 'ACTUAL', Threshold: 100 }),
          Subscribers: Match.arrayWith([
            Match.objectLike({ SubscriptionType: 'EMAIL' }),
            Match.objectLike({ SubscriptionType: 'SNS' }),
          ]),
        }),
      ]),
    });
  });

  test('alert 3 — forecasted >= 100% sends to email', () => {
    template.hasResourceProperties('AWS::Budgets::Budget', {
      NotificationsWithSubscribers: Match.arrayWith([
        Match.objectLike({
          Notification: Match.objectLike({ NotificationType: 'FORECASTED', Threshold: 100 }),
          Subscribers: Match.arrayWith([Match.objectLike({ SubscriptionType: 'EMAIL' })]),
        }),
      ]),
    });
  });

  test('creates anomaly monitor for AWS services', () => {
    template.hasResourceProperties('AWS::CE::AnomalyMonitor', {
      MonitorName: 'aws-services-anomaly-monitor',
      MonitorType: 'DIMENSIONAL',
      MonitorDimension: 'SERVICE',
    });
  });

  test('creates anomaly subscription with immediate frequency', () => {
    template.hasResourceProperties('AWS::CE::AnomalySubscription', {
      SubscriptionName: 'cost-anomaly-alerts',
      Frequency: 'IMMEDIATE',
      Subscribers: Match.arrayWith([
        Match.objectLike({ Type: 'EMAIL' }),
      ]),
    });
  });
});
