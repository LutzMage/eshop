# Plan 004: Ship it

| Spec | Checklist | Branch |
| --- | --- | --- |
| [SPEC.md](SPEC.md) | [CHECKLIST.md](CHECKLIST.md) | `feature/004-ship-it` |

## Context

Spec 003 left a shop that works end to end on one machine, with everything in memory. This plan puts it on AWS:
- **API:** DynamoDB adapters behind the existing ports, with the two atomic writes (placing an order, settling it) moved into the repository; a Lambda entry point that reads the secrets from SSM.
- **Infra:** a new `infra` workspace with the CDK stacks and their tests.
- **Delivery:** the user's first deploy, then CD on every merge to `main` and Playwright smoke tests in three browsers against the live URL.

Each phase leaves the repo runnable and tested, and ends with a commit the user makes. Agents never deploy and never use the user's AWS credentials: every `cdk deploy`, `cdk bootstrap` and `aws` command is the user's. Agents check the live site only through its public URL.

New dependencies:

| Workspace | Package | Why |
| --- | --- | --- |
| `apps/api` | `@aws-sdk/client-dynamodb`, `@aws-sdk/lib-dynamodb`, `@aws-sdk/client-ssm` | The adapters and the secrets; marked external in the bundle, since the Lambda runtime ships them |
| `apps/api` | `@codegenie/serverless-express` | Runs the Nest app inside Lambda |
| `apps/api` (dev) | `esbuild` | Bundles the `nest build` output for Lambda |
| `infra` | `aws-cdk-lib`, `constructs`; dev: `aws-cdk`, `jest`, `ts-jest` | The stacks and their tests |
| `apps/web` (dev) | `@playwright/test` | Smoke tests |

| Phase | Delivers | Acceptance criteria |
| --- | --- | --- |
| 0. Prerequisites | Branch, spec committed, DynamoDB Local for development, the AWS account | — |
| 1. DynamoDB groundwork | Config, table definitions, the contract-test harness, products and deliveries on DynamoDB, the CI job | AC-10 (part) |
| 2. Atomic orders | Ports for placing and settling in one write, customer upsert, the transactions and customers adapters | AC-07 (local), AC-10 |
| 3. Lambda entry point | SSM secrets at cold start, the handler, the bundle | AC-09 (part) |
| 4. Infrastructure | The `infra` workspace: both stacks and their tests | AC-03, AC-05, AC-06 (template) |
| 5. First deploy | The user's bootstrap, secrets, deploy role and first deploy; checks on the live URL | AC-02 to AC-09 |
| 6. CD and smoke tests | The `deploy` and `smoke` jobs, Playwright tests | AC-01, AC-11 |
| 7. Documentation | README, decisions, roadmap, spec and plan up to date | AC-14 |
| 8. Quality gates | Lint, coverage on three workspaces, audit, naming, secrets, Lighthouse and Observatory on the live URL | AC-05, AC-12, AC-15 |
| 9. Manual acceptance | The user verifies every criterion, including on a real iPhone | AC-01 to AC-15 |

Documentation and quality gates also run at the end of every phase; phases 7 and 8 hold their final pass.

## Phase 0: Prerequisites

1. The user creates `feature/004-ship-it` from `main` (with spec 003 merged) and commits the spec, plan and checklist.
2. **DynamoDB Local for development**, so the contract tests run before CI does. There's no Docker here, so it runs as AWS's own jar: an agent installs a Java runtime (`openjdk-21-jre-headless`, which needs the user's `sudo`) and downloads DynamoDB Local from AWS's official URL into a gitignored `.dynamodb-local/` folder, after the user approves both. `npm run dynamodb:local` (root script) starts it in memory on port 8000 with `-sharedDb`, so every client sees the same tables whatever dummy credentials it uses. Its JVM and a full Jest run together can exhaust the VM's memory: stop it before the unit tests.
3. **AWS account** (needed from Phase 5): the user creates it, turns on MFA for the root user, creates an admin user or IAM Identity Center profile, installs the AWS CLI v2 and signs in. Setting an AWS Budgets alert (for example USD 5) in the console is recommended.

## Phase 1: DynamoDB groundwork

Goal: the simple adapters on DynamoDB, and the harness every later adapter uses.

1. **Config** (`src/config.ts`): an optional `dynamodb` block, `{ endpoint?, tables: { products, customers, transactions, deliveries } }`, read from `DYNAMODB_ENDPOINT` and `DYNAMODB_TABLE_PRODUCTS` (and so on). All four table names or none; a partial set stops the API naming the missing ones. Without it, every module keeps its in-memory adapter.
2. **Client** (`src/shared/dynamodb-client.ts`): `documentClient(config)` builds one `DynamoDBDocumentClient` per config and reuses it; with an endpoint it uses DynamoDB Local's dummy credentials. Each adapter wraps SDK calls in `ResultAsync.fromPromise` with its module's existing repository error, which the shared HTTP mapper already logs, so no extra helper was needed.
3. **Table definitions** (`apps/api/test/dynamodb.ts`): the four tables' key schemas, used by the test harness to create a fresh table per test and delete them afterwards on DynamoDB Local. The CDK tests in Phase 4 assert the same key names, so the two can't drift silently.
4. **Contract tests**: for each port, a `<port>Contract(name, make)` in `apps/api/test/contracts/` (outside `src`, so it's never built or counted), run by two specs: `in-memory-*.spec.ts` (unit tests) and `dynamodb-*.dynamodb.spec.ts` (skipped unless `DYNAMODB_ENDPOINT` is set). The existing in-memory adapter specs move into the contracts where they test port behavior.
5. **Adapters**:
   - `DynamoDbProductRepository`: `findAll` is a strongly consistent `Scan` sorted by `position`; `findById` a consistent `GetItem`; `reserve` and `release` are conditional `UpdateItem`s, so the port works in full until Phase 2 removes them.
   - `DynamoDbDeliveryRepository`: `findById` and `save`; Phase 2 moves the write into settling.
6. **Wiring**: `ProductsModule` and `DeliveriesModule` pick the adapter by config with a factory provider.
7. **Jest**: the unit run's `collectCoverageFrom` leaves out `**/dynamodb-*.ts`; a second config, `jest.dynamodb.config.js`, runs only `*.dynamodb.spec.ts` with its own 80% threshold on those files. Root script `npm run test:dynamodb -w apps/api`.
8. **CI**: a `dynamodb` job with `amazon/dynamodb-local` as a service container on port 8000, running `npm run test:dynamodb -w apps/api` with `DYNAMODB_ENDPOINT=http://localhost:8000`, in parallel with `verify`.

Done when: both contracts pass against both adapters locally, and API coverage stays at 80% or more.
Commit: `feat(api): add DynamoDB adapters for products and deliveries`

## Phase 2: Atomic orders

Goal: an order and its settlement each happen in one write, in memory and on DynamoDB.

1. **Ports**:
   - `TransactionRepository.placeOrder(transaction)`: claims the key, takes the stock and saves the `PENDING` transaction together. Returns `{ transaction, placed: true }`, or `{ transaction: existing, placed: false }` when the key was already used, or fails with `insufficient_stock`. Replaces `save` and the separate `reserve`.
   - `TransactionRepository.settle(id, status, effect)`: `effect` is `{ delivery }` on approval or `{ release: { productId, quantity } }` otherwise; the status change and the effect happen together, only from `PENDING`. Replaces the separate `deliveries.save` and `products.release` calls.
   - `CustomerRepository.upsert(details)`: returns `{ customer, created }`, race-safe. Replaces `findByEmail` + `save`.
   - `ProductRepository.reserve` and `release` go away, since nothing else calls them; `DeliveryRepository.save` too.
2. **Use cases**: `CreateTransaction`, `SettleTransaction` and `UpsertCustomer` call the new port methods; the compensating release in `CreateTransaction` and its `shortcut:` comments disappear. The order comparison for a reused key stays in the use case.
3. **In-memory adapters**: `InMemoryTransactionRepository` receives the in-memory product and delivery repositories, so one store backs all three and the outcomes match DynamoDB's. Every existing unit and HTTP test passes unchanged apart from the moved calls.
4. **DynamoDB adapters**:
   - Transactions: `placeOrder` is one `TransactWriteItems` (key item with `attribute_not_exists(pk)`, product update with `attribute_exists(id) AND stock >= :q`, transaction put). On `TransactionCanceledException`, the cancellation reasons say which condition failed: the key (read the existing transaction) or the stock (`insufficient_stock`). `settle` is one `TransactWriteItems` with the status condition plus the delivery put or the stock increment. `findById`, `findByIdempotencyKey` and `setProviderTransactionId` (condition `status = PENDING`) are single items.
   - Customers: `upsert` and `findById` as in the spec's table.
5. **Contract tests for concurrency**, run on both adapters: two simultaneous orders for the last unit give one placed order and one `insufficient_stock`; two simultaneous orders with one key give one transaction; two simultaneous upserts of one new email give one customer; two simultaneous settles give one effect.
6. **Wiring**: `TransactionsModule` and `CustomersModule` pick the adapter by config.

Done when: the contracts pass on both adapters locally, a purchase through `npm run dev` still works against the sandbox, and API coverage stays at 80% or more.
Commit: `feat(api): place and settle orders in one atomic write`

As built:
- `setProviderTransactionId` only requires the transaction to exist (`attribute_exists(pk)`), not `PENDING`: as in spec 003, a settle that lands first keeps its status and the provider id is still recorded.
- DynamoDB cancels a transaction that collides with another on the same item even when both could succeed in turn, so both adapters retry `TransactionConflict` up to five times (`retryOnConflict` in `shared/dynamodb-client.ts`); the conditions, not the timing, decide.
- The in-memory product and delivery repositories keep two methods outside their ports, `adjustStock` and `add`, which only the in-memory transaction repository and tests call.
- The sandbox purchase ran on the built API against DynamoDB Local, the path AWS uses; the in-memory path is covered by the unit and HTTP tests.
- A delivery's `createdAt` is the moment settling starts, not the transaction's new `updatedAt`; they differ by milliseconds.

## Phase 3: Lambda entry point

Goal: the API runs as a Lambda function with its secrets from SSM.

1. **Secrets** (`src/load-secrets.ts`): given an env with `PAYMENTS_PROVIDER_PRIVATE_KEY_PARAMETER` and `PAYMENTS_PROVIDER_INTEGRITY_SECRET_PARAMETER`, reads both with one `GetParameters` call (`WithDecryption`) and returns the env with the two values filled in, before `loadConfig` runs. Missing parameters fail naming the parameter, never a value. Without the `_PARAMETER` names it returns the env unchanged, so local runs keep using `.env`.
2. **Handler** (`src/lambda.ts`): on cold start, loads the secrets, builds the app with `configureApp`, and wraps it with `@codegenie/serverless-express`; warm calls reuse it. Left out of coverage like `main.ts`; `load-secrets.ts` is unit-tested with a fake SSM client.
3. **Bundle** (`apps/api/scripts/bundle-lambda.mjs`, `npm run bundle -w apps/api`): esbuild over `dist/lambda.js` to `dist-lambda/index.mjs` (ESM, Node 24, minified, source maps). `@aws-sdk/*` external; Nest's optional packages (`@nestjs/microservices`, `@nestjs/websockets`, `class-transformer/storage` and others esbuild reports) marked external since they're never loaded. `swagger-ui-dist`'s files copied next to it.
4. **Check**: a scratch script imports the bundle's handler and calls it with API Gateway v2 events for `GET /api/v1/products`, `GET /api/docs` and a `POST /api/v1/transactions` without a key, with the secrets passed as plain env vars. Each must answer like the dev server.

Done when: the bundle answers those three events correctly, and API coverage stays at 80% or more.
Commit: `feat(api): run on Lambda with secrets from SSM`

As built:
- The handler uses serverless-express's named `configure` export: the package is CommonJS, so its default import isn't callable from ESM. Its types still ask for a callback, but the handler it returns is `async (event, context)`, so it's cast once.
- A failed cold start isn't cached: the next call builds the app again.
- External besides `@aws-sdk/*`: `@nestjs/microservices` (and its subpaths), `@nestjs/websockets/*` and `@fastify/static`, the only ones esbuild reported. `keepNames` keeps class names through minification, since Nest's logger and Swagger's schemas read them.
- A banner defines `require`, `__filename` and `__dirname` for the bundled CommonJS packages.
- `@nestjs/swagger` finds Swagger UI with a `require()` it makes at runtime, which esbuild can't follow, so `swagger-ui-dist` ships as a real package in `dist-lambda/node_modules/` (without its source maps). The first deploy found this: the Phase 3 check ran inside the repo, where `node_modules` hid the missing package. A faithful local check copies `dist-lambda` to an empty folder whose parent holds only the AWS SDK, as on Lambda.
- `dist-lambda/` is ignored by git, ESLint and Prettier.

## Phase 4: Infrastructure

Goal: both stacks described and tested, without deploying anything.

1. **Workspace**: `infra/` joins the npm workspaces, with `bin/app.ts`, `lib/github-deploy-stack.ts`, `lib/shop-stack.ts`, `cdk.json` (`app` runs `bin/app.ts` with Node's built-in type stripping, so `tsconfig` sets `erasableSyntaxOnly`) and its own Jest config at 80%. Root `npm test` and `npm run lint` cover it.
2. **`YunoGithubDeploy`**: the OIDC provider for `token.actions.githubusercontent.com` and the role trusted only for `repo:LutzMage/eshop:ref:refs/heads/main`, allowed only `sts:AssumeRole` on the bootstrap's `cdk-*` roles. Output: the role ARN.
3. **`YunoShop`**, as the spec describes:
   - `ShopStack` takes its inputs as props: the seed products, the Lambda bundle folder and the web build folder. `bin/app.ts` passes the real ones (the seed from the built `apps/api/dist/.../seed/products.js`, so the six products have one source); tests pass small fixtures, so `npm test` needs no build first.
   - Tables (on demand, destroyed with the stack) and the seed custom resource, each product with its `position`.
   - Lambda from `apps/api/dist-lambda`, its env (table names, fees, provider URL and public key from context, the two parameter names), grants on the tables and the two parameters.
   - HTTP API with the default route's throttling.
   - Bucket, `BucketDeployment` of `apps/web/dist` with the distribution invalidated, CloudFront with both behaviors and the response-headers policy. The provider's origin for `connect-src` comes from the context URL.
   - Synth fails with a clear message when the context values are missing or `apps/web/dist` or `apps/api/dist-lambda` don't exist.
4. **Tests** (`Template.fromStack`): the trust condition; table keys matching `apps/api/test/dynamodb-tables.ts`; throttling values; HTTPS redirect; OAC on the bucket and Block Public Access; every security header; `/api/*` not cached and forwarding all viewer headers but `Host`; the Lambda's env holding parameter names, not secrets; the seed resource holding six products.
5. **CI**: `verify` also runs `cdk synth` with dummy context values after the build, so a broken stack fails the PR.

Done when: `cdk synth` succeeds, the infra tests pass at 80% or more, and lint is clean.
Commit: `feat(infra): describe the shop and deploy role with CDK`

As built:
- The infra tests run on Node's built-in test runner, not Jest: Node strips the types of the same `.ts` files `cdk` runs, so there's no transform or config; `--test-coverage-*` enforces 80% on `lib/`.
- The table keys moved to `apps/api/src/shared/dynamodb-tables.ts`, and the stack itself uses them, so there's one source; the DynamoDB test harness imports them from there.
- `bin/app.ts` imports the seed straight from `apps/api/src/products/infrastructure/seed/products.ts` (type stripping), so the seed doesn't need the API's build; the Lambda bundle and the web build still do.
- `infra`'s `build` script is `tsc --noEmit`, so the root `npm run build` type-checks it.
- CDK synthesizes the whole app, so even `cdk deploy YunoGithubDeploy` needs the two context values and both build folders.
- The Lambda's env also sets `NO_COLOR=1`, so Nest's logs reach CloudWatch without terminal colors, and `NODE_OPTIONS=--enable-source-maps`.
- The bucket empties itself on `cdk destroy` (`autoDeleteObjects`), so destroying the stack leaves nothing behind.
- `cdk synth` warns that 87 feature flags aren't configured; the stacks set what they need explicitly.

## Phase 5: First deploy

Goal: the shop live on its CloudFront URL, deployed by hand once.

1. **User** (commands given by the agent, values sourced from `apps/api/.env` without printing them):
   - `npx cdk bootstrap aws://<account>/us-east-1`.
   - `aws ssm put-parameter --type SecureString` for both secrets.
   - `npx cdk deploy YunoGithubDeploy`, then GitHub repository variables: `AWS_DEPLOY_ROLE_ARN`, `PAYMENTS_PROVIDER_API_URL`, `PAYMENTS_PROVIDER_PUBLIC_KEY`.
   - Build, bundle, `npx cdk deploy YunoShop` with the two context values; it prints the shop URL.
2. **Agent, on the public URL**:
   - AC-02 in the browser pane (approved and declined), AC-03 and AC-04 with curl.
   - AC-05 headers with `curl -I`; AC-06 with 60 parallel requests counting `429`s.
   - AC-07: two simultaneous orders for a product's last unit, and two requests with one key, through curl against the live API (a redeploy resets the stock afterwards).
   - AC-08: the user redeploys; stock is back to the seed.
   - AC-09: the template and the Lambda's env checked through `cdk synth` output and the user's `aws lambda get-function-configuration` (agent reads only what the user pastes back); responses checked for the secrets.
3. Anything found is fixed here, redeployed by the user, and noted in the plan.

Done when: AC-02 to AC-09 pass on the live URL.

As found on the first deploy:
- The Lambda crashed on start: `@nestjs/swagger` loads Swagger UI with a runtime `require()` esbuild can't follow. `swagger-ui-dist` now ships in `dist-lambda/node_modules/` (see Phase 3).
- Vite inlined one small font subset as a `data:` URL, which the CSP's `font-src 'self'` blocks. The web build never inlines fonts now.
- New accounts allow 10 concurrent Lambda executions, below the stage's burst of 40, so a burst got `503`s from Lambda; and at 20 requests/s with bursts of 40, 60 requests from `curl` never got a `429`. The stage now throttles at 10 requests/s with bursts of 10, so the excess gets a clean `429`. Raising the account's concurrency quota later doesn't require changing it.
Commit: `fix: adjust the stack after the first deploy` (only if anything changed)

## Phase 6: CD and smoke tests

Goal: merges deploy themselves, and three browsers prove it worked.

1. **Smoke tests** (`apps/web/e2e/`, `playwright.config.ts` with projects `chromium`, `webkit`, `firefox` and the sizes in the spec, `E2E_BASE_URL` required): the declined flow in all three, the approved flow in Chromium with the product that has the most stock, and the no-overflow check at 320 × 568 and 1280 × 800. ESLint covers them; Jest ignores `e2e/`. `npm run e2e -w apps/web`.
2. **Locally**: run them against the live URL. Installing WebKit's and Firefox's system libraries needs the user's `sudo` (`npx playwright install --with-deps`).
3. **Workflow**:
   - `deploy`: on pushes to `main` only, `needs: [verify, dynamodb]`, `permissions: id-token: write, contents: read`, `concurrency: deploy` without cancelling, `environment: production`. Configures credentials from `vars.AWS_DEPLOY_ROLE_ARN`, builds, bundles, `cdk deploy YunoShop --require-approval never` with the context from `vars`, and publishes the shop URL output.
   - `smoke`: `needs: deploy`, installs the three browsers with their dependencies, runs the e2e tests against that URL, and uploads the Playwright report on failure.
   - Actions pinned to commit SHAs, like the existing ones.
4. **Check**: the user merges a small change to `main` (this branch's PR works); the run deploys and the smoke tests pass.

Done when: AC-01 and AC-11 pass on a real merge.

As built:
- `deploy` has no `environment`: with one, the OIDC token's subject becomes `repo:…:environment:production`, which the deploy role (trusting only `ref:refs/heads/main`) refuses.
- The workflow's `cancel-in-progress` is now off on `main`, so a new push can't cancel a run mid-deploy; other branches still cancel.
- The first run on `main` found that this repository uses GitHub's immutable OIDC subjects: the token's `sub` is `repo:LutzMage@25846295/eshop@1499408045:ref:refs/heads/main`, so the role (trusting `repo:LutzMage/eshop:…`) refused it. `YunoGithubDeploy` now trusts the immutable form, redeployed by hand.
- Tests are `e2e/*.e2e.ts`, so ESLint's Jest globals for `*.spec.ts` don't apply. No retries: a retried purchase would charge again.
- Agents run them only against `localhost`; the live run is the user's and CI's, since it types card numbers into a public site.
- The first local run found that the summary's stitched consent box sat on top of the real checkbox and took its clicks (people never noticed: it's inside the label). It now has `pointer-events: none`. Against `localhost` with the sandbox: 10 passed, 2 skipped (the approved flow outside Chromium).
Commit: `ci: deploy on merge to main and run smoke tests`

## Phase 7: Documentation

1. **README**: the live shop URL and API docs URL at the top; the architecture diagram; the data model with the DynamoDB keys; how to deploy (prerequisites, first deploy, CD); how to run the DynamoDB and e2e tests; the coverage table for `api`, `web` and `infra`; the security section with the headers, throttling and secret handling.
2. **DECISIONS.md**: the rows the spec lists.
3. **ROADMAP.md**: spec 4 as built.
4. **SPEC.md and PLAN.md**: anything that changed during development.

Commit: `docs: document the deployment and the AWS architecture`

## Phase 8: Quality gates

Run one at a time (running them together has restarted the machine's VM):

1. Lint; unit tests at 80% or more on `api`, `web` and `infra`; the DynamoDB tests at 80% on the adapters; build and bundle.
2. `npm audit --audit-level=high`.
3. Naming, local-only and secrets checks; the secrets also absent from `apps/web/dist`, `apps/api/dist-lambda` and `infra/cdk.out`.
4. On the live URL: Lighthouse (mobile) performance 90+ and CLS below 0.1; Mozilla Observatory A+ (or A); no sideways scroll at 320, 375 and 1280px.
5. CI green on the PR, the `dynamodb` job included.

As found:
- Lighthouse 13.9 (mobile, two runs on the live URL): performance 100, accessibility 100, CLS 0.001. Best practices was 96: the page declared no icon, so browsers asked for `/favicon.ico` and S3 answered `403`. The web app now ships `favicon.svg` (a stitched X).
- Lighthouse also found no `Cache-Control` on the hashed files. The web build now goes up in two `BucketDeployment`s: `assets/*` with `public, max-age=31536000, immutable`, then the rest (`index.html`, the favicon) with `no-cache`, which invalidates CloudFront. Both fixes go live with the next deploy.
- PageSpeed Insights' shared quota was used up, so Lighthouse ran locally with Playwright's Chromium.

## Phase 9: Manual acceptance

The user checks every acceptance criterion, AC-13 on a real iPhone in Safari. Agents don't do this phase.
