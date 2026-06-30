import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';

export class IamPasswordPolicyStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: cdk.StackProps) {
    super(scope, id, props);

    // CIS AWS Benchmark Level 1 — IAM Account Password Policy
    new cdk.CfnResource(this, 'PasswordPolicy', {
      type: 'AWS::IAM::AccountPasswordPolicy',
      properties: {
        MinimumPasswordLength: 14,
        RequireUppercaseCharacters: true,
        RequireLowercaseCharacters: true,
        RequireNumbers: true,
        RequireSymbols: true,
        MaxPasswordAge: 90,
        PasswordReusePrevention: 24,
        AllowUsersToChangePassword: true,
        HardExpiry: false,
      },
    });
  }
}
