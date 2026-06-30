import * as cdk from 'aws-cdk-lib';

export interface StageConfig {
  env: cdk.Environment;
  stackPrefix: string;
}

export const environments: Record<string, StageConfig> = {
  dev: {
    env: {
      account: process.env.CDK_DEFAULT_ACCOUNT,
      region: process.env.CDK_DEFAULT_REGION ?? 'ap-southeast-1',
    },
    stackPrefix: 'Dev',
  },
  staging: {
    env: {
      account: process.env.CDK_DEFAULT_ACCOUNT,
      region: process.env.CDK_DEFAULT_REGION ?? 'ap-southeast-1',
    },
    stackPrefix: 'Staging',
  },
  prod: {
    env: {
      account: process.env.CDK_DEFAULT_ACCOUNT,
      region: process.env.CDK_DEFAULT_REGION ?? 'ap-southeast-1',
    },
    stackPrefix: 'Prod',
  },
};
