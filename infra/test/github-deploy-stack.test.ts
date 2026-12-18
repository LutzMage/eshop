import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { App } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { GithubDeployStack } from '../lib/github-deploy-stack.ts';

const template = Template.fromStack(
  new GithubDeployStack(new App(), 'Deploy', { repository: 'owner@1/repo@2' }),
);

describe('GithubDeployStack', () => {
  it("trusts GitHub's OIDC provider", () => {
    template.hasResourceProperties('AWS::IAM::OIDCProvider', {
      Url: 'https://token.actions.githubusercontent.com',
      ClientIdList: ['sts.amazonaws.com'],
    });
  });

  it('lets only the main branch of the repository assume the role', () => {
    template.hasResourceProperties('AWS::IAM::Role', {
      AssumeRolePolicyDocument: {
        Statement: [
          Match.objectLike({
            Action: 'sts:AssumeRoleWithWebIdentity',
            Condition: {
              StringEquals: {
                'token.actions.githubusercontent.com:aud': 'sts.amazonaws.com',
                'token.actions.githubusercontent.com:sub':
                  'repo:owner@1/repo@2:ref:refs/heads/main',
              },
            },
          }),
        ],
      },
    });
  });

  it("allows nothing but assuming the CDK bootstrap's roles", () => {
    const policies = Object.values(template.findResources('AWS::IAM::Policy'));
    assert.equal(policies.length, 1);
    const statements = policies[0].Properties.PolicyDocument.Statement;
    assert.equal(statements.length, 1);
    assert.equal(statements[0].Action, 'sts:AssumeRole');
    assert.match(JSON.stringify(statements[0].Resource), /:role\/cdk-\*/);
  });

  it('outputs the role ARN for the GitHub variable', () => {
    assert.ok(template.findOutputs('DeployRoleArn').DeployRoleArn);
  });
});
