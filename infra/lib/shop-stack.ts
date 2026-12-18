import { CfnOutput, Duration, Fn, RemovalPolicy, Stack, type StackProps } from 'aws-cdk-lib';
import { HttpApi, HttpStage } from 'aws-cdk-lib/aws-apigatewayv2';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import {
  AllowedMethods,
  CachePolicy,
  Distribution,
  HeadersFrameOption,
  HeadersReferrerPolicy,
  HttpVersion,
  OriginProtocolPolicy,
  OriginRequestPolicy,
  ResponseHeadersPolicy,
  ViewerProtocolPolicy,
} from 'aws-cdk-lib/aws-cloudfront';
import { HttpOrigin, S3BucketOrigin } from 'aws-cdk-lib/aws-cloudfront-origins';
import { AttributeType, BillingMode, Table } from 'aws-cdk-lib/aws-dynamodb';
import { Architecture, Code, Function, Runtime } from 'aws-cdk-lib/aws-lambda';
import { LogGroup, RetentionDays } from 'aws-cdk-lib/aws-logs';
import { BlockPublicAccess, Bucket, BucketEncryption } from 'aws-cdk-lib/aws-s3';
import { BucketDeployment, CacheControl, Source } from 'aws-cdk-lib/aws-s3-deployment';
import { StringParameter } from 'aws-cdk-lib/aws-ssm';
import {
  AwsCustomResource,
  AwsCustomResourcePolicy,
  PhysicalResourceId,
} from 'aws-cdk-lib/custom-resources';
import type { Construct } from 'constructs';
import type { Product } from '../../apps/api/src/products/domain/product.ts';
import { TABLE_KEYS } from '../../apps/api/src/shared/dynamodb-tables.ts';
import type { ShopInputs } from './shop-inputs.ts';

export interface ShopStackProps extends StackProps, ShopInputs {
  /** Written to the products table on every deploy, so each deploy resets the stock. */
  readonly products: readonly Product[];
}

/** SSM SecureStrings the user creates once; the Lambda gets only their names. */
const SECRET_PARAMETERS = {
  PAYMENTS_PROVIDER_PRIVATE_KEY_PARAMETER: '/yuno/payments-provider/private-key',
  PAYMENTS_PROVIDER_INTEGRITY_SECRET_PARAMETER: '/yuno/payments-provider/integrity-secret',
};

export class ShopStack extends Stack {
  constructor(scope: Construct, id: string, props: ShopStackProps) {
    super(scope, id, props);

    const tables = {
      products: this.table('Products', TABLE_KEYS.products),
      customers: this.table('Customers', TABLE_KEYS.customers),
      transactions: this.table('Transactions', TABLE_KEYS.transactions),
      deliveries: this.table('Deliveries', TABLE_KEYS.deliveries),
    };
    this.seed(tables.products, props.products);

    const api = new Function(this, 'Api', {
      runtime: Runtime.NODEJS_24_X,
      architecture: Architecture.ARM_64,
      // More memory means more CPU, which shortens Nest's cold start.
      memorySize: 1024,
      // Covers the provider's 15 s charge, under the HTTP API's 30 s limit.
      timeout: Duration.seconds(25),
      handler: 'index.handler',
      code: Code.fromAsset(props.lambdaCode),
      logGroup: new LogGroup(this, 'ApiLogs', {
        retention: RetentionDays.TWO_WEEKS,
        removalPolicy: RemovalPolicy.DESTROY,
      }),
      environment: {
        NODE_OPTIONS: '--enable-source-maps',
        // Plain log lines in CloudWatch, without terminal colors.
        NO_COLOR: '1',
        PAYMENTS_PROVIDER_API_URL: props.paymentsProviderApiUrl,
        PAYMENTS_PROVIDER_PUBLIC_KEY: props.paymentsProviderPublicKey,
        ...SECRET_PARAMETERS,
        BASE_FEE_IN_CENTS: '300000',
        DELIVERY_FEE_IN_CENTS: '1200000',
        DYNAMODB_TABLE_PRODUCTS: tables.products.tableName,
        DYNAMODB_TABLE_CUSTOMERS: tables.customers.tableName,
        DYNAMODB_TABLE_TRANSACTIONS: tables.transactions.tableName,
        DYNAMODB_TABLE_DELIVERIES: tables.deliveries.tableName,
      },
    });
    Object.values(tables).forEach((table) => table.grantReadWriteData(api));
    Object.entries(SECRET_PARAMETERS).forEach(([id, parameterName]) =>
      StringParameter.fromSecureStringParameterAttributes(this, id, { parameterName }).grantRead(
        api,
      ),
    );

    const httpApi = new HttpApi(this, 'HttpApi', {
      defaultIntegration: new HttpLambdaIntegration('ApiIntegration', api),
      createDefaultStage: false,
    });
    new HttpStage(this, 'HttpApiStage', {
      httpApi,
      stageName: '$default',
      autoDeploy: true,
      // At the account's Lambda concurrency (10 on new accounts): more is a clean 429, not a 503.
      throttle: { rateLimit: 10, burstLimit: 10 },
    });

    const bucket = new Bucket(this, 'Web', {
      blockPublicAccess: BlockPublicAccess.BLOCK_ALL,
      encryption: BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      removalPolicy: RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    });
    const distribution = new Distribution(this, 'Cdn', {
      defaultRootObject: 'index.html',
      httpVersion: HttpVersion.HTTP2_AND_3,
      defaultBehavior: {
        origin: S3BucketOrigin.withOriginAccessControl(bucket),
        viewerProtocolPolicy: ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        cachePolicy: CachePolicy.CACHING_OPTIMIZED,
        responseHeadersPolicy: this.securityHeaders(props.paymentsProviderApiUrl),
        compress: true,
      },
      additionalBehaviors: {
        '/api/*': {
          // apiEndpoint is https://<id>.execute-api.<region>.amazonaws.com: keep the host.
          origin: new HttpOrigin(Fn.select(2, Fn.split('/', httpApi.apiEndpoint)), {
            protocolPolicy: OriginProtocolPolicy.HTTPS_ONLY,
          }),
          viewerProtocolPolicy: ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
          allowedMethods: AllowedMethods.ALLOW_ALL,
          cachePolicy: CachePolicy.CACHING_DISABLED,
          // Idempotency-Key and the rest reach the API; Host must be the API's own.
          originRequestPolicy: OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER,
        },
      },
    });
    // Vite's hashed files never change under one name; index.html and the favicon must be fresh.
    const assets = new BucketDeployment(this, 'WebAssets', {
      sources: [Source.asset(props.webBuild)],
      destinationBucket: bucket,
      exclude: ['*'],
      include: ['assets/*'],
      cacheControl: [CacheControl.fromString('public, max-age=31536000, immutable')],
      memoryLimit: 512,
    });
    const pages = new BucketDeployment(this, 'WebDeployment', {
      sources: [Source.asset(props.webBuild)],
      destinationBucket: bucket,
      exclude: ['assets/*'],
      cacheControl: [CacheControl.noCache()],
      distribution,
      distributionPaths: ['/*'],
      memoryLimit: 512,
    });
    pages.node.addDependency(assets);

    const shopUrl = `https://${distribution.distributionDomainName}`;
    new CfnOutput(this, 'ShopUrl', { value: shopUrl });
    new CfnOutput(this, 'ApiDocsUrl', { value: `${shopUrl}/api/docs` });
  }

  private table(id: string, partitionKey: string): Table {
    return new Table(this, id, {
      partitionKey: { name: partitionKey, type: AttributeType.STRING },
      billingMode: BillingMode.PAY_PER_REQUEST,
      removalPolicy: RemovalPolicy.DESTROY,
    });
  }

  // A new physical id each synth makes CloudFormation run the write again on every deploy.
  private seed(table: Table, products: readonly Product[]): void {
    const attribute = (value: string | number) =>
      typeof value === 'number' ? { N: String(value) } : { S: value };
    const items = products.map((product, position) => ({
      PutRequest: {
        Item: Object.fromEntries(
          Object.entries({ ...product, position }).map(([key, value]) => [key, attribute(value)]),
        ),
      },
    }));
    const call = {
      service: 'DynamoDB',
      action: 'batchWriteItem',
      parameters: { RequestItems: { [table.tableName]: items } },
      physicalResourceId: PhysicalResourceId.of(`seed-${Date.now()}`),
    };
    new AwsCustomResource(this, 'Seed', {
      onCreate: call,
      onUpdate: call,
      policy: AwsCustomResourcePolicy.fromSdkCalls({ resources: [table.tableArn] }),
      installLatestAwsSdk: false,
    });
  }

  private securityHeaders(paymentsProviderApiUrl: string): ResponseHeadersPolicy {
    // The browser sends the card straight to the provider, so its origin is the one exception.
    const csp = [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self'",
      "img-src 'self' data:",
      "font-src 'self'",
      `connect-src 'self' ${new URL(paymentsProviderApiUrl).origin}`,
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
      'upgrade-insecure-requests',
    ].join('; ');
    return new ResponseHeadersPolicy(this, 'SecurityHeaders', {
      securityHeadersBehavior: {
        contentSecurityPolicy: { contentSecurityPolicy: csp, override: true },
        strictTransportSecurity: {
          accessControlMaxAge: Duration.seconds(63_072_000),
          includeSubdomains: true,
          override: true,
        },
        contentTypeOptions: { override: true },
        frameOptions: { frameOption: HeadersFrameOption.DENY, override: true },
        referrerPolicy: {
          referrerPolicy: HeadersReferrerPolicy.STRICT_ORIGIN_WHEN_CROSS_ORIGIN,
          override: true,
        },
      },
      customHeadersBehavior: {
        customHeaders: [
          {
            header: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=(), payment=()',
            override: true,
          },
        ],
      },
    });
  }
}
