# Yuno

[![CI](https://github.com/LutzMage/eshop/actions/workflows/ci.yml/badge.svg)](https://github.com/LutzMage/eshop/actions/workflows/ci.yml)

Yuno is a small online shop for handmade amigurumi and chenille pieces. A customer picks a product and a quantity, and pays by credit card through a payments provider's sandbox.

- **Shop:** https://dzq2z0zm9wys1.cloudfront.net
- **API docs (Swagger UI):** https://dzq2z0zm9wys1.cloudfront.net/api/docs

To buy, use any future expiry, any 3-digit CVC and any name: `4242 4242 4242 4242` is approved, `4111 1111 1111 1111` is declined. Every deploy puts the stock back to the seed.

| Spec                          | Scope                                    | Status      |
| ----------------------------- | ---------------------------------------- | ----------- |
| [001](docs/specs/001/SPEC.md) | Monorepo, products API, product page, CI | Done        |
| [002](docs/specs/002/SPEC.md) | Card, delivery and summary               | Done        |
| [003](docs/specs/003/SPEC.md) | Payment and fulfillment                  | Done        |
| [004](docs/specs/004/SPEC.md) | Deployment to AWS, deploy on every merge | In progress |

## Stack

| Part    | Technology                                                                                                                                           |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| API     | NestJS 12, TypeScript, hexagonal layers, `neverthrow` for Railway Oriented Programming, Swagger, helmet                                              |
| Web     | React 19, Vite 8, Redux Toolkit with RTK Query, CSS Modules with design tokens                                                                       |
| Images  | `vite-imagetools`: AVIF and WebP at 1× and 2× for each hoop size                                                                                     |
| Data    | DynamoDB (on demand), with in-memory adapters behind the same ports for local dev and unit tests                                                     |
| Infra   | AWS CDK: Lambda (Node 24, arm64) behind an API Gateway HTTP API, S3 + CloudFront, SSM, in `us-east-1`                                                |
| Tests   | Jest 30 on both apps (Testing Library on the web app), Node's test runner on `infra`, 80% coverage minimum; Playwright smoke tests in three browsers |
| CI / CD | GitHub Actions: audit, lint, tests, build, DynamoDB adapter tests; on `main`, deploy through OIDC and smoke tests                                    |

## Getting started

Needs Node 24 or later (npm 11 comes with it).

```bash
npm ci
cp apps/api/.env.example apps/api/.env
npm run dev
```

Before `npm run dev`, fill in four values in `apps/api/.env` from the assessment brief: `PAYMENTS_PROVIDER_API_URL` (the provider's sandbox API), `PAYMENTS_PROVIDER_PUBLIC_KEY` (`pub_test_…`), `PAYMENTS_PROVIDER_PRIVATE_KEY` (`prv_test_…`) and `PAYMENTS_PROVIDER_INTEGRITY_SECRET`. The API checks its settings at startup and refuses to start, naming each bad one: the placeholder URL fails that check. The placeholder keys and secret pass it (it only checks the `pub_` and `prv_` prefixes), so fill in all four. The fees already have their values.

| Variable                             | Example              | Used for                                                     |
| ------------------------------------ | -------------------- | ------------------------------------------------------------ |
| `PORT`                               | `3000`               | The API's port                                               |
| `PAYMENTS_PROVIDER_API_URL`          | `https://…/v1`       | The provider's sandbox: its documents and card tokens        |
| `PAYMENTS_PROVIDER_PUBLIC_KEY`       | `pub_test_…`         | Sent to the browser to tokenize cards; never a private key   |
| `PAYMENTS_PROVIDER_PRIVATE_KEY`      | `prv_test_…`         | Charging cards and reading charges; stays in the API         |
| `PAYMENTS_PROVIDER_INTEGRITY_SECRET` | `test_integrity_…`   | Signing each charge's reference and amount; stays in the API |
| `BASE_FEE_IN_CENTS`                  | `300000` ($ 3.000)   | Base fee on every order                                      |
| `DELIVERY_FEE_IN_CENTS`              | `1200000` ($ 12.000) | Flat delivery fee anywhere in Colombia                       |

To try a payment, use any future expiry, any 3-digit CVC and any name with one of the provider's VISA test cards: `4242 4242 4242 4242` is approved, `4111 1111 1111 1111` is declined. The sandbox turns its Mastercard test numbers away.

- Shop: http://localhost:5173
- API: http://localhost:3000/api/v1/products
- Swagger UI: http://localhost:3000/api/docs

In development, Vite forwards `/api` to the API, so the browser talks to one origin and the API needs no CORS.

## Scripts

Run from the repo root.

| Script                                                                      | What it does                                                                                    |
| --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `npm run dev`                                                               | Starts the API (port 3000) and the web app (port 5173), both reloading on changes               |
| `npm test`                                                                  | Runs both apps' tests with coverage; fails below 80%                                            |
| `npm run lint`                                                              | ESLint, then Prettier's format check                                                            |
| `npm run format`                                                            | Formats every file with Prettier                                                                |
| `npm run build`                                                             | Builds both apps and type-checks `infra`                                                        |
| `npm run dynamodb:local`                                                    | Starts DynamoDB Local on port 8000 (needs Java and the jar in `.dynamodb-local/`)               |
| `DYNAMODB_ENDPOINT=http://localhost:8000 npm run test:dynamodb -w apps/api` | Runs the repository contract tests against DynamoDB Local, 80% minimum on the DynamoDB adapters |
| `npm run bundle -w apps/api`                                                | Bundles the built API for Lambda into `apps/api/dist-lambda`                                    |
| `E2E_BASE_URL=<shop URL> npm run e2e -w apps/web`                           | Playwright smoke tests (`npx -w apps/web playwright install --with-deps` once). Buys one unit   |

## Project structure

```
apps/
  api/src/
    products/          Catalog and stock (each module has the same four layers):
      domain/            Product, ProductError
      application/       ProductRepository port; ListProducts, GetProduct, GetProductStock
      infrastructure/    In-memory and DynamoDB repositories, and the product seed
      interface/         ProductsController, response DTOs (Swagger schemas)
    checkout/          Checkout settings: fees plus the provider's documents and card token URL
    customers/         Customers, created or updated by email
    transactions/      Orders: stock reserved, the card charged, settled once with the provider
    deliveries/        The delivery created for each approved order
    shared/            Domain error to HTTP response mapping, DynamoDB client and table keys
    config.ts          Env validation at startup
    configure-app.ts   Route prefix, versioning, helmet, validation, Swagger
    lambda.ts          Lambda entry point; load-secrets.ts reads the SSM secrets at cold start
  api/test/contracts/  One test suite per repository port, run against both adapters
  web/src/
    app/               Redux store, RTK Query base API, header
    features/catalog/  Product page: featured product, stock tally, quantity, list
    features/checkout/ Checkout state and saved progress, the modal (card and delivery steps), the summary,
                       placing the order and its status screen
    shared/            Button, price formatting, config, product image map
    styles/            Design tokens and global styles
    assets/products/   One photo per product, named by slug
  web/e2e/             Playwright smoke tests
infra/
  bin/app.ts           The two stacks
  lib/                 YunoGithubDeploy (OIDC deploy role) and YunoShop (everything else)
  test/                Template assertions
docs/
  INTENT.md            The assessment brief, condensed
  ROADMAP.md           The four specs
  DECISIONS.md         Technical decisions and why
  specs/001/ to 004/   Spec, plan and checklist for each spec
scripts/               Coverage summary for CI and this README
```

## Architecture

```mermaid
flowchart LR
  B[Browser] -->|HTTPS| CF[CloudFront]
  CF -->|default: static files, OAC| S3[(S3: SPA build)]
  CF -->|/api/*: no cache| GW[API Gateway HTTP API<br/>10 req/s, burst 10]
  GW --> L[Lambda: NestJS<br/>Node 24, arm64]
  L --> DB[(DynamoDB<br/>products, customers,<br/>transactions, deliveries)]
  L -->|cold start| SSM[(SSM SecureString:<br/>private key, integrity secret)]
  L -->|charge, read| P[Payments provider sandbox]
  B -->|card tokenization| P
```

- **One origin.** CloudFront serves the SPA from S3 and forwards `/api/*` to the HTTP API, so the browser never calls the API cross-origin and CORS stays off, as with Vite's proxy in development.
- **The API on Lambda.** `apps/api/src/lambda.ts` wraps the same Nest app with `@codegenie/serverless-express`. esbuild bundles the `nest build` output (which keeps the decorator metadata Nest needs); the AWS SDK comes with the runtime.
- **Adapters by environment.** With the `DYNAMODB_TABLE_*` variables set (on Lambda), each module uses its DynamoDB repository; without them (`npm run dev`, unit tests), the in-memory one. Both pass the same contract tests.
- **No SPA fallback.** The app has no router and always loads at `/`, and a distribution-wide error page would turn the API's real `404`s into HTML.

## API

Every route is under `/api/v1`. Full documentation, with schemas and error responses, is in Swagger UI at `/api/docs`: https://dzq2z0zm9wys1.cloudfront.net/api/docs live, http://localhost:3000/api/docs locally.

| Method | Path                          | Success                                                                  | Errors                                                                                                                         |
| ------ | ----------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| GET    | `/api/v1/products`            | `200` every product, in catalog order                                    | —                                                                                                                              |
| GET    | `/api/v1/products/{id}`       | `200` the product                                                        | `400` id is not a UUID, `404` no such product                                                                                  |
| GET    | `/api/v1/products/{id}/stock` | `200` `{ productId, available }`                                         | `400`, `404` as above                                                                                                          |
| GET    | `/api/v1/checkout/settings`   | `200` the checkout settings                                              | `503` the provider can't be reached                                                                                            |
| POST   | `/api/v1/customers`           | `201` new customer, `200` updated one                                    | `400` names each invalid field, `503`                                                                                          |
| POST   | `/api/v1/transactions`        | `201` new order, `200` the same order again for a used `Idempotency-Key` | `400` invalid body or key, `409` not enough stock, `422` unknown product or customer, or the key used for another order, `503` |
| GET    | `/api/v1/transactions/{id}`   | `200` the transaction, settled with the provider if it was pending       | `400` id is not a UUID, `404`                                                                                                  |
| GET    | `/api/v1/deliveries/{id}`     | `200` the delivery                                                       | `400`, `404` as above                                                                                                          |

Errors use Nest's JSON shape (`statusCode`, `error`, `message`) and never include stack traces. If a store or the provider fails, the API answers `503` with a generic message and logs the details on the server.

## Data model

```ts
type Product = {
  id: string; // UUID v4, fixed so it never changes between restarts
  slug: string; // kebab-case and unique; also names the product's photo
  name: string;
  description: string; // the owner's text, in Spanish
  priceInCents: number; // integer COP cents: 13_000_000 is $ 130.000
  currency: 'COP';
  stock: number; // units available, 0 or more
};
```

- Money is always an integer number of cents, so there is no floating-point rounding.
- Stock: 0 is sold out, 1 or 2 is low, 3 or more is normal. Sold-out products stay visible but can't be bought.
- Products are read-only for customers; only orders change their stock. Both stores are filled from [`seed/products.ts`](apps/api/src/products/infrastructure/seed/products.ts), and every deploy writes the seed again, so stock goes back to it.

```ts
type Customer = {
  id: string; // UUID v4
  fullName: string; // 3–80 characters
  email: string; // stored trimmed and lowercased: one customer per email
  phone: string; // Colombian mobile: 10 digits starting with 3
};

type CheckoutSettings = {
  currency: 'COP';
  baseFeeInCents: number;
  deliveryFeeInCents: number;
  paymentsProvider: {
    publicKey: string; // the sandbox public key, for tokenizing cards in the browser
    cardTokensUrl: string;
    acceptance: { token: string; url: string }; // end-user policy: token to send, PDF to read
    personalData: { token: string; url: string }; // personal-data authorization
  };
};
```

- `POST /api/v1/customers` creates a customer, or updates the name and mobile of the one with the same email. There are no accounts, so anyone who knows an email can change those two fields, and the `200` or `201` tells them whether that email is already a customer, with its id. Accepted for the assessment; spec 003 must not treat a customer id sent by the browser as proof of who is paying.

```ts
type Transaction = {
  id: string; // UUID v4, used in the URL
  reference: string; // the order number the customer sees, like YUNO-7F3K9Q2M
  status: 'PENDING' | 'APPROVED' | 'DECLINED' | 'VOIDED' | 'ERROR';
  productId: string;
  quantity: number;
  customerId: string;
  currency: 'COP';
  amounts: {
    productInCents: number;
    baseFeeInCents: number;
    deliveryFeeInCents: number;
    totalInCents: number;
  };
  deliveryId: string | null; // set when approved
  createdAt: string; // ISO 8601
  updatedAt: string;
};

type Delivery = {
  id: string; // UUID v4
  transactionId: string;
  productId: string;
  quantity: number;
  customerId: string;
  address: string;
  addressNotes: string;
  city: string;
  department: string; // one of Colombia's 33
  status: 'PREPARING';
  createdAt: string;
};
```

- `POST /api/v1/transactions` needs an `Idempotency-Key` header (a UUID v4). The body has the product, quantity, customer id, the card token, both acceptance tokens and the shipping address, but no prices: the API computes the amounts from the product and its own fees, and signs the charge.
- The order reserves its units at once, so two buyers can't both get the last one. An approved order keeps them and gets a delivery; a declined, voided or failed one releases them.
- A pending transaction is settled when it's read: the API asks the provider, and only the first read that settles it creates the delivery or releases the stock.
- Anyone with a transaction's or delivery's id can read it (there are no accounts); responses never include the customer's email or phone.

### DynamoDB tables

Four tables, on demand, created and destroyed with the stack:

| Table          | Partition key | Items                                                                                                                 |
| -------------- | ------------- | --------------------------------------------------------------------------------------------------------------------- |
| `products`     | `id`          | One per product, plus a `position` from the seed that orders the list. Listed with a strongly consistent `Scan`       |
| `customers`    | `pk`          | The customer (`pk` = its id) and its email (`pk` = `email#<email>`, pointing to the id), so one email is one customer |
| `transactions` | `pk`          | The transaction (`pk` = its id) and its idempotency key (`pk` = `key#<Idempotency-Key>`, pointing to the id)          |
| `deliveries`   | `id`          | One per approved order                                                                                                |

Every read is a strongly consistent `GetItem` or `Scan`; there are no indexes. The writes that must not race are single `TransactWriteItems` calls:

- **Placing an order:** the key item (`attribute_not_exists(pk)`), the stock decrement (`stock >= :quantity`) and the `PENDING` transaction. A used key returns its transaction; short stock is a `409`.
- **Settling:** the status change (only from `PENDING`) together with either the delivery or the stock release.
- **A new customer:** both items with `attribute_not_exists(pk)`; losing that race becomes an update.

How the four records relate:

```mermaid
erDiagram
  PRODUCT ||--o{ TRANSACTION : "is ordered in"
  CUSTOMER ||--o{ TRANSACTION : places
  TRANSACTION ||--o| DELIVERY : "gets, when approved"
```

## Checkout flow

1. **Product:** "Pay with credit card" opens the checkout with the featured product and quantity.
2. **Card:** the form checks the number (checksum, VISA or Mastercard), expiry, CVC and name, then sends the card straight from the browser to the provider, which returns a token. Only the token, brand and last four digits are kept.
3. **Delivery:** name, email, mobile and the address in Colombia. Only name, email and mobile go to `POST /api/v1/customers`.
4. **Summary:** the product amount, base fee, delivery fee and total, the card and the address. The customer accepts the provider's two documents and presses Pay.
5. **Payment:** the web app creates an idempotency key and sends the order to `POST /api/v1/transactions`, which reserves the stock and charges the card token. It then checks the transaction every 2 seconds and shows the result on a receipt tag:
   - **Approved:** the order number, product and quantity, total and delivery address, and "Back to the shop", which shows the lower stock.
   - **Declined or failed:** no money was taken; "Try another card" goes back to the card step with the delivery details kept.
   - **No answer after 60 seconds:** the order number and "Check again".

```mermaid
sequenceDiagram
  participant W as Web app
  participant A as Our API
  participant P as Payments provider
  W->>A: POST /transactions (Idempotency-Key)
  A->>A: reserve stock, save PENDING
  A->>P: charge the card token (signed)
  A-->>W: 201 transaction, order number
  loop every 2 s, up to 60 s
    W->>A: GET /transactions/:id
    A->>P: read the charge while PENDING
    A-->>W: status (delivery on approval, stock released otherwise)
  end
```

The progress is saved in `localStorage` (`yuno:checkout`) on every change, so a refresh comes back to the same step for 30 minutes. During a payment that includes its key and transaction id: a refresh before the reply resends the same key and gets the same order back, and a refresh on the result shows it again. Closing the checkout, or leaving a result, clears it. Consent to the documents is never saved. The 30-minute limit is checked when the shop opens, so a tab left open or a closed browser keeps the delivery details in storage until the shop is opened again.

## Deploying

Every merge to `main` deploys by itself. The first deploy is by hand, once.

**Prerequisites:** an AWS account, the AWS CLI signed in as an admin user or SSO profile, and `apps/api/.env` filled in.

**First deploy**, from the repo root:

```bash
npm ci && npm run build && npm run bundle -w apps/api
set -a; . apps/api/.env; set +a
cd infra
npx cdk bootstrap aws://<account id>/us-east-1
aws ssm put-parameter --name /yuno/payments-provider/private-key --type SecureString --value "$PAYMENTS_PROVIDER_PRIVATE_KEY"
aws ssm put-parameter --name /yuno/payments-provider/integrity-secret --type SecureString --value "$PAYMENTS_PROVIDER_INTEGRITY_SECRET"
npx cdk deploy YunoGithubDeploy
npx cdk deploy YunoShop -c paymentsProviderApiUrl="$PAYMENTS_PROVIDER_API_URL" -c paymentsProviderPublicKey="$PAYMENTS_PROVIDER_PUBLIC_KEY"
```

`YunoShop` prints the shop and API docs URLs. Then add three GitHub repository variables (Settings → Secrets and variables → Actions → Variables): `AWS_DEPLOY_ROLE_ARN` (the `DeployRoleArn` output of `YunoGithubDeploy`), `PAYMENTS_PROVIDER_API_URL` and `PAYMENTS_PROVIDER_PUBLIC_KEY`. They're public values; GitHub holds no AWS keys and no provider secrets.

**On every merge to `main`**, after `verify` and `dynamodb` pass:

1. `deploy` assumes the deploy role through GitHub OIDC (only `refs/heads/main` of this repo can), builds, bundles and runs `cdk deploy YunoShop`. Deploys run one at a time and are never cancelled.
2. `smoke` runs the Playwright tests against the new URL in Chromium, WebKit and Firefox, and keeps the report for a week if they fail.

`npx cdk destroy YunoShop YunoGithubDeploy` removes everything, tables included.

## Tests and coverage

`npm test` runs every workspace's unit tests; each fails if any coverage metric drops below 80%. CI runs the same command on every pull request and every push to `main`, and posts the apps' table in the run's summary (`node scripts/coverage-summary.mjs` prints it locally).

Latest run, 2026-12-18:

| Workspace                                  | Tests | Statements | Branches | Functions | Lines  |
| ------------------------------------------ | ----- | ---------- | -------- | --------- | ------ |
| api                                        | 168   | 99.79%     | 93.49%   | 100%      | 100%   |
| web                                        | 228   | 99.86%     | 96.68%   | 100%      | 100%   |
| infra                                      | 17    | —          | 100%     | 100%      | 100%   |
| DynamoDB adapters (against DynamoDB Local) | 25    | 95.78%     | 86.53%   | 97.82%    | 97.59% |

Node's test runner, used by `infra`, reports lines, branches and functions only.

Lighthouse 13.9 (mobile) on the live shop: performance 100, accessibility 100, CLS 0.001, LCP 1.8 s.

- **DynamoDB adapters:** the repository contract tests run against both adapters. The in-memory run is part of `npm test`; the DynamoDB run needs DynamoDB Local (a service container in CI), races two orders for the last unit, two requests with one key and two upserts of one new email, and enforces 80% on the DynamoDB adapters.
- **Smoke tests:** after each deploy, against the live URL. A declined purchase in Chromium, WebKit and Firefox at 375 × 667, an approved one in Chromium, and no sideways scroll at 320 × 568 and 1280 × 800.

## Security

- HTTPS only: CloudFront redirects `http://` to `https://`, with HSTS for two years. Mozilla Observatory grades the shop A+ (115, 12 of 12 tests passed).
- CloudFront adds these headers to the shop's pages and files:

  | Header                      | Value                                                                                                                                                                                                                                             |
  | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | `Content-Security-Policy`   | `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self' <provider origin>; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests` |
  | `Strict-Transport-Security` | `max-age=63072000; includeSubDomains`                                                                                                                                                                                                             |
  | `X-Content-Type-Options`    | `nosniff`                                                                                                                                                                                                                                         |
  | `X-Frame-Options`           | `DENY`                                                                                                                                                                                                                                            |
  | `Referrer-Policy`           | `strict-origin-when-cross-origin`                                                                                                                                                                                                                 |
  | `Permissions-Policy`        | `camera=(), microphone=(), geolocation=(), payment=()`                                                                                                                                                                                            |

- helmet's headers on every API response, and no `X-Powered-By`.
- API Gateway throttles the API at 10 requests per second with bursts of 10; above that, `429`. That matches a new account's Lambda concurrency, so a burst gets a clean `429` rather than a `503`.
- The S3 bucket is private and encrypted, readable only by CloudFront (OAC). The Lambda can only read and write its four tables and read its two SSM parameters.
- One origin for the shop and the API, so CORS stays off.
- Every id is validated as a UUID before it reaches the application layer.
- `npm audit` in CI fails the build on high or critical vulnerabilities.
- Card number and CVC go only from the browser to the payments provider. They never enter Redux, the saved progress or a request to our API, and a test runs the whole checkout to check it.
- The API checks every request body against its DTOs and rejects unknown fields.
- No secrets are in the repo, GitHub or the CloudFormation template. The private key and integrity secret live in the gitignored `.env` locally and in SSM SecureStrings in AWS; the Lambda's environment holds only the parameter names and reads the values at cold start. The browser only ever gets the public key.
- CD signs in to AWS through GitHub OIDC with a role only `main` of this repo can assume, allowed only to assume CDK's own deploy roles.
- The API computes and signs every amount, so the browser can't change a price.
- Every payment carries an idempotency key, and the order number is the provider's one-use reference, so double clicks, retries and refreshes never charge twice.
- Stock is reserved with a conditional decrement, and a transaction settles only once, so units aren't oversold or released twice.
