import * as cdk from 'aws-cdk-lib';
import * as cloudtrail from 'aws-cdk-lib/aws-cloudtrail';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as kms from 'aws-cdk-lib/aws-kms';
import * as logs from 'aws-cdk-lib/aws-logs';
import { Construct } from 'constructs';

export interface CloudTrailStackProps extends cdk.StackProps {
  cloudTrailBucket: s3.IBucket;
}

export class CloudTrailStack extends cdk.Stack {
  public readonly trail: cloudtrail.Trail;
  public readonly trailKey: kms.Key;
  public readonly logGroup: logs.LogGroup;

  constructor(scope: Construct, id: string, props: CloudTrailStackProps) {
    super(scope, id, props);

    // Dedicated KMS key for CloudTrail log-file encryption (SSE-KMS)
    // CDK auto-adds the GenerateDataKey* policy statement for the CloudTrail service principal
    this.trailKey = new kms.Key(this, 'CloudTrailKey', {
      alias: 'alias/cloudtrail-management',
      description: 'KMS key for CloudTrail log file encryption',
      enableKeyRotation: true,
      removalPolicy: cdk.RemovalPolicy.RETAIN,
    });

    // FIX 3: Encrypt log group with the same KMS key — CDK auto-adds the logs service key policy
    this.logGroup = new logs.LogGroup(this, 'CloudTrailLogGroup', {
      logGroupName: '/aws/cloudtrail/management',
      retention: logs.RetentionDays.ONE_YEAR,
      encryptionKey: this.trailKey,
      removalPolicy: cdk.RemovalPolicy.RETAIN,
    });

    // Multi-region management trail
    // isMultiRegionTrail: shadow trails are created in every region automatically
    // enableFileValidation: SHA-256 digest file lets you detect tampering
    // sendToCloudWatchLogs: CDK creates the delivery IAM role automatically
    this.trail = new cloudtrail.Trail(this, 'ManagementTrail', {
      trailName: 'account-management-trail',
      bucket: props.cloudTrailBucket,
      isMultiRegionTrail: true,
      includeGlobalServiceEvents: true,
      encryptionKey: this.trailKey,
      enableFileValidation: true,
      sendToCloudWatchLogs: true,
      cloudWatchLogGroup: this.logGroup,
      managementEvents: cloudtrail.ReadWriteType.ALL,
    });
  }
}
