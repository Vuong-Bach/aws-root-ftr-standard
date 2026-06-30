import * as cdk from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';
import { S3BlockPublicAccessStack } from '../../lib/stacks/s3-block-public-access-stack';

describe('S3BlockPublicAccessStack', () => {
  const app = new cdk.App();
  const stack = new S3BlockPublicAccessStack(app, 'TestS3BlockPublicAccessStack', {
    env: { account: '123456789012', region: 'ap-southeast-1' },
  });
  const template = Template.fromStack(stack);

  test('creates exactly one account-level public access block', () => {
    template.resourceCountIs('AWS::S3::AccountPublicAccessBlock', 1);
  });

  test('all four block public access options are enabled', () => {
    template.hasResourceProperties('AWS::S3::AccountPublicAccessBlock', {
      BlockPublicAcls: true,
      IgnorePublicAcls: true,
      BlockPublicPolicy: true,
      RestrictPublicBuckets: true,
    });
  });
});
