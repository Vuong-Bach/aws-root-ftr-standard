import * as cdk from 'aws-cdk-lib';
import * as budgets from 'aws-cdk-lib/aws-budgets';
import * as sns from 'aws-cdk-lib/aws-sns';
import * as kms from 'aws-cdk-lib/aws-kms';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as ce from 'aws-cdk-lib/aws-ce';
import { Construct } from 'constructs';

export interface BillingBudgetStackProps extends cdk.StackProps {
  monthlyLimitUsd: number;
  alertEmail: string;
}

export class BillingBudgetStack extends cdk.Stack {
  public readonly alertTopic: sns.Topic;

  constructor(scope: Construct, id: string, props: BillingBudgetStackProps) {
    super(scope, id, props);

    // FIX 1+2: KMS key for SNS at-rest encryption; Budget service needs GenerateDataKey to publish
    const alertKey = new kms.Key(this, 'AlertTopicKey', {
      alias: 'alias/budget-alert-topic',
      description: 'KMS key for budget alert SNS topic',
      enableKeyRotation: true,
      removalPolicy: cdk.RemovalPolicy.RETAIN,
    });

    alertKey.addToResourcePolicy(new iam.PolicyStatement({
      sid: 'AllowBudgetsKmsAccess',
      effect: iam.Effect.ALLOW,
      principals: [new iam.ServicePrincipal('budgets.amazonaws.com')],
      actions: ['kms:GenerateDataKey*', 'kms:Decrypt'],
      resources: ['*'],
      conditions: {
        StringEquals: { 'aws:SourceAccount': this.account },
      },
    }));

    this.alertTopic = new sns.Topic(this, 'BudgetAlertTopic', {
      topicName: 'monthly-budget-alerts',
      displayName: 'Monthly Budget Alerts',
      masterKey: alertKey,
    });

    // FIX 1: Scope Budgets service publish to this account only
    this.alertTopic.addToResourcePolicy(new iam.PolicyStatement({
      sid: 'AllowBudgetsPublish',
      effect: iam.Effect.ALLOW,
      principals: [new iam.ServicePrincipal('budgets.amazonaws.com')],
      actions: ['SNS:Publish'],
      resources: [this.alertTopic.topicArn],
      conditions: {
        StringEquals: { 'aws:SourceAccount': this.account },
      },
    }));

    // Note: AWS will send a confirmation email — subscription is inactive until confirmed
    new sns.CfnSubscription(this, 'BudgetAlertEmailSub', {
      topicArn: this.alertTopic.topicArn,
      protocol: 'email',
      endpoint: props.alertEmail,
    });

    const emailSubscriber: budgets.CfnBudget.SubscriberProperty = {
      subscriptionType: 'EMAIL',
      address: props.alertEmail,
    };
    const snsSubscriber: budgets.CfnBudget.SubscriberProperty = {
      subscriptionType: 'SNS',
      address: this.alertTopic.topicArn,
    };

    new budgets.CfnBudget(this, 'MonthlyBudget', {
      budget: {
        budgetName: 'monthly-account-budget',
        budgetType: 'COST',
        timeUnit: 'MONTHLY',
        budgetLimit: {
          amount: props.monthlyLimitUsd,
          unit: 'USD',
        },
      },
      notificationsWithSubscribers: [
        {
          // Alert 1 — early warning at 80%
          notification: {
            notificationType: 'ACTUAL',
            comparisonOperator: 'GREATER_THAN',
            threshold: 80,
            thresholdType: 'PERCENTAGE',
          },
          subscribers: [emailSubscriber],
        },
        {
          // Alert 2 — threshold reached, email + SNS
          notification: {
            notificationType: 'ACTUAL',
            comparisonOperator: 'GREATER_THAN',
            threshold: 100,
            thresholdType: 'PERCENTAGE',
          },
          subscribers: [emailSubscriber, snsSubscriber],
        },
        {
          // Alert 3 — forecasted to exceed budget
          notification: {
            notificationType: 'FORECASTED',
            comparisonOperator: 'GREATER_THAN',
            threshold: 100,
            thresholdType: 'PERCENTAGE',
          },
          subscribers: [emailSubscriber],
        },
      ],
    });

    // ── Cost Anomaly Detection ──────────────────────────────────────────────
    const anomalyMonitor = new ce.CfnAnomalyMonitor(this, 'AnomalyMonitor', {
      monitorName: 'aws-services-anomaly-monitor',
      monitorType: 'DIMENSIONAL',
      monitorDimension: 'SERVICE',
    });

    // Alert when anomaly impact >= $50 OR >= 20% of normal spend
    new ce.CfnAnomalySubscription(this, 'AnomalySubscription', {
      subscriptionName: 'cost-anomaly-alerts',
      monitorArnList: [anomalyMonitor.attrMonitorArn],
      frequency: 'IMMEDIATE',
      subscribers: [
        { type: 'EMAIL', address: props.alertEmail },
      ],
      thresholdExpression: JSON.stringify({
        Or: [
          {
            Dimensions: {
              Key: 'ANOMALY_TOTAL_IMPACT_ABSOLUTE',
              MatchOptions: ['GREATER_THAN_OR_EQUAL'],
              Values: ['50'],
            },
          },
          {
            Dimensions: {
              Key: 'ANOMALY_TOTAL_IMPACT_PERCENTAGE',
              MatchOptions: ['GREATER_THAN_OR_EQUAL'],
              Values: ['20'],
            },
          },
        ],
      }),
    });
  }
}
