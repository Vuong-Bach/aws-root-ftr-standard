import * as cdk from 'aws-cdk-lib';
import { Template, Match } from 'aws-cdk-lib/assertions';
import { CloudTrailBucketStack } from '../../lib/stacks/cloudtrail-bucket-stack';
import { CloudTrailStack } from '../../lib/stacks/cloudtrail-stack';

describe('CloudTrailStack', () => {
  const app = new cdk.App();
  const env = { account: '123456789012', region: 'ap-southeast-1' };

  const bucketStack = new CloudTrailBucketStack(app, 'TestBucketStack', { env });
  const stack = new CloudTrailStack(app, 'TestCloudTrailStack', {
    env,
    cloudTrailBucket: bucketStack.bucket,
  });
  const template = Template.fromStack(stack);

  test('creates trail with correct name', () => {
    template.hasResourceProperties('AWS::CloudTrail::Trail', {
      TrailName: 'account-management-trail',
    });
  });

  test('trail is multi-region, logging, and includes global service events', () => {
    template.hasResourceProperties('AWS::CloudTrail::Trail', {
      IsMultiRegionTrail: true,
      IsLogging: true,
      IncludeGlobalServiceEvents: true,
    });
  });

  test('log file validation is enabled', () => {
    template.hasResourceProperties('AWS::CloudTrail::Trail', {
      EnableLogFileValidation: true,
    });
  });

  test('trail uses KMS encryption', () => {
    template.hasResourceProperties('AWS::CloudTrail::Trail', {
      KMSKeyId: Match.anyValue(),
    });
  });

  test('trail delivers events to CloudWatch Logs', () => {
    template.hasResourceProperties('AWS::CloudTrail::Trail', {
      CloudWatchLogsLogGroupArn: Match.anyValue(),
      CloudWatchLogsRoleArn: Match.anyValue(),
    });
  });

  test('KMS key has rotation enabled', () => {
    template.hasResourceProperties('AWS::KMS::Key', {
      EnableKeyRotation: true,
      Description: 'KMS key for CloudTrail log file encryption',
    });
  });

  test('CloudWatch log group is KMS-encrypted', () => {
    template.hasResourceProperties('AWS::Logs::LogGroup', {
      LogGroupName: '/aws/cloudtrail/management',
      RetentionInDays: 365,
      KmsKeyId: Match.anyValue(),
    });
  });

  test('management events capture All (Read & Write)', () => {
    template.hasResourceProperties('AWS::CloudTrail::Trail', {
      EventSelectors: Match.arrayWith([
        Match.objectLike({
          IncludeManagementEvents: true,
          ReadWriteType: 'All',
        }),
      ]),
    });
  });
});
