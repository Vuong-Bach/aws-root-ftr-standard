import * as cdk from 'aws-cdk-lib';
import { Template, Match } from 'aws-cdk-lib/assertions';
import { CloudTrailBucketStack } from '../../lib/stacks/cloudtrail-bucket-stack';

describe('CloudTrailBucketStack', () => {
  const app = new cdk.App();
  const stack = new CloudTrailBucketStack(app, 'TestCloudTrailBucketStack', {
    env: { account: '123456789012', region: 'ap-southeast-1' },
  });
  const template = Template.fromStack(stack);

  test('creates two buckets — main trail bucket and access logs bucket', () => {
    template.resourceCountIs('AWS::S3::Bucket', 2);
  });

  test('access logs bucket blocks all public access', () => {
    template.hasResourceProperties('AWS::S3::Bucket', {
      BucketName: 'cloudtrail-access-logs-123456789012',
      PublicAccessBlockConfiguration: {
        BlockPublicAcls: true,
        BlockPublicPolicy: true,
        IgnorePublicAcls: true,
        RestrictPublicBuckets: true,
      },
    });
  });

  test('main bucket name includes account id', () => {
    template.hasResourceProperties('AWS::S3::Bucket', {
      BucketName: 'cloudtrail-logs-123456789012',
    });
  });

  test('main bucket has server access logging enabled', () => {
    template.hasResourceProperties('AWS::S3::Bucket', {
      BucketName: 'cloudtrail-logs-123456789012',
      LoggingConfiguration: {
        DestinationBucketName: Match.anyValue(),
        LogFilePrefix: 'cloudtrail-bucket/',
      },
    });
  });

  test('blocks all public access on main bucket', () => {
    template.hasResourceProperties('AWS::S3::Bucket', {
      BucketName: 'cloudtrail-logs-123456789012',
      PublicAccessBlockConfiguration: {
        BlockPublicAcls: true,
        BlockPublicPolicy: true,
        IgnorePublicAcls: true,
        RestrictPublicBuckets: true,
      },
    });
  });

  test('enables versioning and SSE-S3 encryption on main bucket', () => {
    template.hasResourceProperties('AWS::S3::Bucket', {
      BucketName: 'cloudtrail-logs-123456789012',
      VersioningConfiguration: { Status: 'Enabled' },
      BucketEncryption: {
        ServerSideEncryptionConfiguration: [
          { ServerSideEncryptionByDefault: { SSEAlgorithm: 'AES256' } },
        ],
      },
    });
  });

  test('enables object lock in compliance mode for 90 days', () => {
    template.hasResourceProperties('AWS::S3::Bucket', {
      BucketName: 'cloudtrail-logs-123456789012',
      ObjectLockEnabled: true,
      ObjectLockConfiguration: {
        ObjectLockEnabled: 'Enabled',
        Rule: {
          DefaultRetention: { Mode: 'COMPLIANCE', Days: 90 },
        },
      },
    });
  });

  test('bucket policy allows CloudTrail PutObject scoped to this account', () => {
    template.hasResourceProperties('AWS::S3::BucketPolicy', {
      PolicyDocument: {
        Statement: Match.arrayWith([
          Match.objectLike({
            Sid: 'AWSCloudTrailWrite',
            Effect: 'Allow',
            Principal: { Service: 'cloudtrail.amazonaws.com' },
            Action: 's3:PutObject',
            Condition: Match.objectLike({
              StringEquals: Match.objectLike({ 'aws:SourceAccount': '123456789012' }),
            }),
          }),
        ]),
      },
    });
  });

  test('bucket policy denies DeleteObject for all principals', () => {
    template.hasResourceProperties('AWS::S3::BucketPolicy', {
      PolicyDocument: {
        Statement: Match.arrayWith([
          Match.objectLike({
            Sid: 'DenyDeleteObject',
            Effect: 'Deny',
            Action: Match.arrayWith(['s3:DeleteObject', 's3:DeleteObjectVersion']),
          }),
        ]),
      },
    });
  });
});
