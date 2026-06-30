import * as cdk from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';
import { AccountContactsStack } from '../../lib/stacks/account-contacts-stack';

const sharedContact = {
  email: 'tram.nth@techxcorp.com',
  name: 'TechXCorp Team',
  title: 'Contact',
  phone: '+84-000-000-0000',
};

describe('AccountContactsStack', () => {
  const app = new cdk.App();
  const stack = new AccountContactsStack(app, 'TestAccountContactsStack', {
    env: { account: '123456789012', region: 'ap-southeast-1' },
    billing: { ...sharedContact, name: 'TechXCorp Billing', title: 'Billing' },
    operations: { ...sharedContact, name: 'TechXCorp Operations', title: 'Operations' },
    security: { ...sharedContact, name: 'TechXCorp Security', title: 'Security' },
  });
  const template = Template.fromStack(stack);

  test('creates exactly 3 alternate contacts', () => {
    template.resourceCountIs('AWS::Account::AlternateContact', 3);
  });

  test('billing contact is configured', () => {
    template.hasResourceProperties('AWS::Account::AlternateContact', {
      AlternateContactType: 'BILLING',
      EmailAddress: 'tram.nth@techxcorp.com',
    });
  });

  test('operations contact is configured', () => {
    template.hasResourceProperties('AWS::Account::AlternateContact', {
      AlternateContactType: 'OPERATIONS',
      EmailAddress: 'tram.nth@techxcorp.com',
    });
  });

  test('security contact is configured', () => {
    template.hasResourceProperties('AWS::Account::AlternateContact', {
      AlternateContactType: 'SECURITY',
      EmailAddress: 'tram.nth@techxcorp.com',
    });
  });
});
