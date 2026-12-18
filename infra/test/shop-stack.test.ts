import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { App } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { PRODUCT_SEED } from '../../apps/api/src/products/infrastructure/seed/products.ts';
import { TABLE_KEYS } from '../../apps/api/src/shared/dynamodb-tables.ts';
import { ShopStack } from '../lib/shop-stack.ts';
import { buildFolders, PROVIDER } from './helpers.ts';

const stack = new ShopStack(new App(), 'Shop', {
  ...PROVIDER,
  ...buildFolders(),
  products: PRODUCT_SEED,
});
const template = Template.fromStack(stack);
const only = (type: string) => {
  const found = Object.values(template.findResources(type));
  assert.equal(found.length, 1, `one ${type}`);
  return found[0].Properties;
};

describe('ShopStack tables and seed', () => {
  it('creates the four tables on demand with the keys the adapters use, destroyed with the stack', () => {
    const tables = template.findResources('AWS::DynamoDB::Table');
    const keys = Object.values(tables)
      .map((table) => table.Properties.KeySchema[0].AttributeName)
      .sort();
    assert.deepEqual(keys, Object.values(TABLE_KEYS).sort());
    for (const table of Object.values(tables)) {
      assert.equal(table.Properties.BillingMode, 'PAY_PER_REQUEST');
      assert.equal(table.DeletionPolicy, 'Delete');
    }
  });

  it('seeds the six products with their position on every deploy', () => {
    const seed = only('Custom::AWS');
    // The call is JSON joined with the table name's token, so it's read as text.
    const call = JSON.stringify(seed.Create);
    assert.equal(call.match(/PutRequest/g)?.length, 6);
    assert.ok(call.includes(PRODUCT_SEED[0].name));
    assert.ok(call.includes('position'));
    assert.deepEqual(seed.Create, seed.Update);
  });
});

describe('ShopStack API', () => {
  const lambda = () =>
    Object.values(template.findResources('AWS::Lambda::Function')).find(
      // CDK's own helper functions also use index.handler; the API is the one with the tables.
      (fn) => fn.Properties.Environment?.Variables?.DYNAMODB_TABLE_PRODUCTS,
    )!.Properties;

  it('runs the API on Node 24, arm64, 1024 MB and 25 s', () => {
    const fn = lambda();
    assert.equal(fn.Runtime, 'nodejs24.x');
    assert.deepEqual(fn.Architectures, ['arm64']);
    assert.equal(fn.MemorySize, 1024);
    assert.equal(fn.Timeout, 25);
  });

  it('gives the Lambda the parameter names, never the secrets', () => {
    const env = lambda().Environment.Variables;
    assert.equal(
      env.PAYMENTS_PROVIDER_PRIVATE_KEY_PARAMETER,
      '/yuno/payments-provider/private-key',
    );
    assert.equal(
      env.PAYMENTS_PROVIDER_INTEGRITY_SECRET_PARAMETER,
      '/yuno/payments-provider/integrity-secret',
    );
    assert.equal(env.PAYMENTS_PROVIDER_PRIVATE_KEY, undefined);
    assert.equal(env.PAYMENTS_PROVIDER_INTEGRITY_SECRET, undefined);
    assert.equal(env.PAYMENTS_PROVIDER_API_URL, PROVIDER.paymentsProviderApiUrl);
    assert.equal(env.PAYMENTS_PROVIDER_PUBLIC_KEY, PROVIDER.paymentsProviderPublicKey);
    for (const table of ['PRODUCTS', 'CUSTOMERS', 'TRANSACTIONS', 'DELIVERIES']) {
      assert.ok(env[`DYNAMODB_TABLE_${table}`], table);
    }
  });

  it('lets the Lambda read the two parameters and use the tables', () => {
    const statements = JSON.stringify(template.findResources('AWS::IAM::Policy'));
    assert.match(statements, /ssm:GetParameters/);
    assert.match(statements, /parameter\/yuno\/payments-provider\/private-key/);
    assert.match(statements, /parameter\/yuno\/payments-provider\/integrity-secret/);
    assert.match(statements, /dynamodb:PutItem/);
  });

  it('throttles the HTTP API at 10 requests a second, bursts of 10', () => {
    template.hasResourceProperties('AWS::ApiGatewayV2::Stage', {
      StageName: '$default',
      AutoDeploy: true,
      DefaultRouteSettings: { ThrottlingRateLimit: 10, ThrottlingBurstLimit: 10 },
    });
  });
});

describe('ShopStack web', () => {
  it('keeps the bucket private, reachable only through origin access control', () => {
    template.hasResourceProperties('AWS::S3::Bucket', {
      PublicAccessBlockConfiguration: {
        BlockPublicAcls: true,
        BlockPublicPolicy: true,
        IgnorePublicAcls: true,
        RestrictPublicBuckets: true,
      },
    });
    template.resourceCountIs('AWS::CloudFront::OriginAccessControl', 1);
  });

  it('redirects to HTTPS, serves the SPA cached and /api/* uncached with every header but Host', () => {
    const config = only('AWS::CloudFront::Distribution').DistributionConfig;
    assert.equal(config.DefaultRootObject, 'index.html');
    assert.equal(config.HttpVersion, 'http2and3');
    assert.equal(config.DefaultCacheBehavior.ViewerProtocolPolicy, 'redirect-to-https');
    assert.ok(config.DefaultCacheBehavior.ResponseHeadersPolicyId);
    const [api] = config.CacheBehaviors;
    assert.equal(api.PathPattern, '/api/*');
    assert.equal(api.ViewerProtocolPolicy, 'redirect-to-https');
    assert.equal(api.AllowedMethods.length, 7);
    // AWS's managed CachingDisabled and AllViewerExceptHostHeader policies.
    assert.equal(api.CachePolicyId, '4135ea2d-6df8-44a3-9df3-4b5a84be39ad');
    assert.equal(api.OriginRequestPolicyId, 'b689b0a8-53d0-40ab-baf2-68738e2966ac');
  });

  it('sends every security header, with the provider in connect-src', () => {
    template.hasResourceProperties('AWS::CloudFront::ResponseHeadersPolicy', {
      ResponseHeadersPolicyConfig: Match.objectLike({
        SecurityHeadersConfig: {
          ContentSecurityPolicy: {
            ContentSecurityPolicy:
              "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; " +
              "font-src 'self'; connect-src 'self' https://provider.example.test; object-src 'none'; " +
              "base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests",
            Override: true,
          },
          StrictTransportSecurity: {
            AccessControlMaxAgeSec: 63072000,
            IncludeSubdomains: true,
            Override: true,
          },
          ContentTypeOptions: { Override: true },
          FrameOptions: { FrameOption: 'DENY', Override: true },
          ReferrerPolicy: { ReferrerPolicy: 'strict-origin-when-cross-origin', Override: true },
        },
        CustomHeadersConfig: {
          Items: [
            {
              Header: 'Permissions-Policy',
              Value: 'camera=(), microphone=(), geolocation=(), payment=()',
              Override: true,
            },
          ],
        },
      }),
    });
  });

  it('deploys the hashed assets cached for a year, before the rest', () => {
    const deployments = template.findResources('Custom::CDKBucketDeployment');
    assert.equal(Object.keys(deployments).length, 2);
    const [assetsId] = Object.entries(deployments).find(
      ([, d]) => d.Properties.Include?.[0] === 'assets/*',
    )!;
    const assets = deployments[assetsId].Properties;
    assert.deepEqual(assets.Exclude, ['*']);
    assert.deepEqual(assets.SystemMetadata, {
      'cache-control': 'public, max-age=31536000, immutable',
    });
    assert.equal(assets.DistributionPaths, undefined);

    const [, rest] = Object.entries(deployments).find(([id]) => id !== assetsId)!;
    assert.deepEqual(rest.Properties.Exclude, ['assets/*']);
    assert.deepEqual(rest.Properties.SystemMetadata, { 'cache-control': 'no-cache' });
    assert.deepEqual(rest.Properties.DistributionPaths, ['/*']);
    assert.ok(rest.DependsOn?.includes(assetsId), 'index.html goes up after its assets');
  });

  it('outputs the shop and API docs URLs', () => {
    assert.deepEqual(Object.keys(template.findOutputs('*')).sort(), ['ApiDocsUrl', 'ShopUrl']);
  });
});
