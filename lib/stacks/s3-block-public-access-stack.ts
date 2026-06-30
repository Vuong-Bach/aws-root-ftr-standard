import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';

export class S3BlockPublicAccessStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: cdk.StackProps) {
    super(scope, id, props);

    // Account-level S3 Block Public Access — overrides any per-bucket setting
    // AWS::S3::AccountPublicAccessBlock has no CDK L1 wrapper in this version; use CfnResource directly
    new cdk.CfnResource(this, 'AccountPublicAccessBlock', {
      type: 'AWS::S3::AccountPublicAccessBlock',
      properties: {
        // Block new and existing ACLs that grant public access
        BlockPublicAcls: true,
        IgnorePublicAcls: true,
        // Block new and existing bucket policies that grant public access
        BlockPublicPolicy: true,
        RestrictPublicBuckets: true,
      },
    });
  }
}
