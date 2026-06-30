import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';

export interface ContactInfo {
  email: string;
  name: string;
  title: string;
  phone: string; // E.164 format, e.g. +84-xxx-xxx-xxxx
}

export interface AccountContactsStackProps extends cdk.StackProps {
  billing: ContactInfo;
  operations: ContactInfo;
  security: ContactInfo;
}

export class AccountContactsStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: AccountContactsStackProps) {
    super(scope, id, props);

    const contacts: Array<{ type: string; info: ContactInfo }> = [
      { type: 'BILLING', info: props.billing },
      { type: 'OPERATIONS', info: props.operations },
      { type: 'SECURITY', info: props.security },
    ];

    for (const { type, info } of contacts) {
      // AWS::Account::AlternateContact has no CDK L1 wrapper; use CfnResource directly
      new cdk.CfnResource(this, `${type}AlternateContact`, {
        type: 'AWS::Account::AlternateContact',
        properties: {
          AlternateContactType: type,
          EmailAddress: info.email,
          Name: info.name,
          Title: info.title,
          PhoneNumber: info.phone,
        },
      });
    }
  }
}
