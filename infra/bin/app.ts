import { fileURLToPath } from 'node:url';
import { App } from 'aws-cdk-lib';
import { PRODUCT_SEED } from '../../apps/api/src/products/infrastructure/seed/products.ts';
import { GithubDeployStack } from '../lib/github-deploy-stack.ts';
import { readShopInputs } from '../lib/shop-inputs.ts';
import { ShopStack } from '../lib/shop-stack.ts';

const app = new App();
const env = { region: 'us-east-1' };

// The repo uses GitHub's immutable OIDC subjects: owner and name carry their numeric ids.
new GithubDeployStack(app, 'YunoGithubDeploy', {
  env,
  repository: 'LutzMage@25846295/eshop@1499408045',
});

const folder = (path: string) => fileURLToPath(new URL(path, import.meta.url));
new ShopStack(app, 'YunoShop', {
  env,
  products: PRODUCT_SEED,
  ...readShopInputs((key) => app.node.tryGetContext(key), {
    lambdaCode: folder('../../apps/api/dist-lambda'),
    webBuild: folder('../../apps/web/dist'),
  }),
});
