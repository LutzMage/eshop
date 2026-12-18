import { CfnOutput, Stack, type StackProps } from 'aws-cdk-lib';
import {
  OidcProviderNative,
  PolicyStatement,
  Role,
  WebIdentityPrincipal,
} from 'aws-cdk-lib/aws-iam';
import type { Construct } from 'constructs';

export interface GithubDeployStackProps extends StackProps {
  /** `owner/name` of the GitHub repository whose main branch may deploy. */
  readonly repository: string;
}

/** Deployed once by hand: lets GitHub Actions on main deploy through the CDK bootstrap's roles. */
export class GithubDeployStack extends Stack {
  constructor(scope: Construct, id: string, props: GithubDeployStackProps) {
    super(scope, id, props);
    const github = 'token.actions.githubusercontent.com';
    const provider = new OidcProviderNative(this, 'GithubOidc', {
      url: `https://${github}`,
      clientIds: ['sts.amazonaws.com'],
    });
    const role = new Role(this, 'DeployRole', {
      description: `GitHub Actions deploys from ${props.repository}@main`,
      assumedBy: new WebIdentityPrincipal(provider.oidcProviderArn, {
        StringEquals: {
          [`${github}:aud`]: 'sts.amazonaws.com',
          [`${github}:sub`]: `repo:${props.repository}:ref:refs/heads/main`,
        },
      }),
    });
    // The bootstrap's roles do the deploying; this role may only step into them.
    role.addToPolicy(
      new PolicyStatement({
        actions: ['sts:AssumeRole'],
        resources: [`arn:aws:iam::${this.account}:role/cdk-*`],
      }),
    );
    new CfnOutput(this, 'DeployRoleArn', { value: role.roleArn });
  }
}
