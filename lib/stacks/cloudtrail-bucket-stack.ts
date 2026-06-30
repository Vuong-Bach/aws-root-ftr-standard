import * as cdk from 'aws-cdk-lib';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as iam from 'aws-cdk-lib/aws-iam';
import { Construct } from 'constructs';

export class CloudTrailBucketStack extends cdk.Stack {
  public readonly bucket: s3.Bucket;
  public readonly accessLogsBucket: s3.Bucket;

  constructor(scope: Construct, id: string, props: cdk.StackProps) {
    super(scope, id, props);

    // FIX 4: Separate bucket for S3 server access logs so we can audit who reads the trail
    // No versioning or Object Lock — access logs don't need immutable retention
    this.accessLogsBucket = new s3.Bucket(this, 'CloudTrailAccessLogsBucket', {
      bucketName: `cloudtrail-access-logs-${this.account}`,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      removalPolicy: cdk.RemovalPolicy.RETAIN,
    });

    this.bucket = new s3.Bucket(this, 'CloudTrailBucket', {
      bucketName: `cloudtrail-logs-${this.account}`,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      versioned: true,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      serverAccessLogsBucket: this.accessLogsBucket,
      serverAccessLogsPrefix: 'cloudtrail-bucket/',
      // Compliance mode: even the root account cannot delete/shorten retention within the period
      objectLockEnabled: true,
      objectLockDefaultRetention: s3.ObjectLockRetention.compliance(cdk.Duration.days(90)),
      removalPolicy: cdk.RemovalPolicy.RETAIN,
    });

    // CloudTrail needs to verify it can write before creating a trail
    this.bucket.addToResourcePolicy(new iam.PolicyStatement({
      sid: 'AWSCloudTrailAclCheck',
      effect: iam.Effect.ALLOW,
      principals: [new iam.ServicePrincipal('cloudtrail.amazonaws.com')],
      actions: ['s3:GetBucketAcl'],
      resources: [this.bucket.bucketArn],
      conditions: {
        StringEquals: { 'aws:SourceAccount': this.account },
      },
    }));

    // CloudTrail PutObject — only under AWSLogs/<account-id>/
    this.bucket.addToResourcePolicy(new iam.PolicyStatement({
      sid: 'AWSCloudTrailWrite',
      effect: iam.Effect.ALLOW,
      principals: [new iam.ServicePrincipal('cloudtrail.amazonaws.com')],
      actions: ['s3:PutObject'],
      resources: [`${this.bucket.bucketArn}/AWSLogs/${this.account}/*`],
      conditions: {
        StringEquals: {
          's3:x-amz-acl': 'bucket-owner-full-control',
          'aws:SourceAccount': this.account,
        },
      },
    }));

    // Hard deny on delete for every principal — Object Lock backs this up at the API level too
    this.bucket.addToResourcePolicy(new iam.PolicyStatement({
      sid: 'DenyDeleteObject',
      effect: iam.Effect.DENY,
      principals: [new iam.AnyPrincipal()],
      actions: ['s3:DeleteObject', 's3:DeleteObjectVersion'],
      resources: [`${this.bucket.bucketArn}/*`],
    }));
  }
}
