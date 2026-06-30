import * as cdk from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';
import { IamPasswordPolicyStack } from '../../lib/stacks/iam-password-policy-stack';

describe('IamPasswordPolicyStack', () => {
  const app = new cdk.App();
  const stack = new IamPasswordPolicyStack(app, 'TestIamPasswordPolicyStack', {
    env: { account: '123456789012', region: 'ap-southeast-1' },
  });
  const template = Template.fromStack(stack);

  test('creates account password policy', () => {
    template.hasResourceProperties('AWS::IAM::AccountPasswordPolicy', {
      MinimumPasswordLength: 14,
      RequireUppercaseCharacters: true,
      RequireLowercaseCharacters: true,
      RequireNumbers: true,
      RequireSymbols: true,
      MaxPasswordAge: 90,
      PasswordReusePrevention: 24,
      AllowUsersToChangePassword: true,
      HardExpiry: false,
    });
    template.resourceCountIs('AWS::IAM::AccountPasswordPolicy', 1);
  });
});
