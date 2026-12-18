# Spec 004: Ship it

| Author | Spec ID | Status | Branch | Last Updated |
| --- | --- | --- | --- | --- |
| Camilo C. Pacheco | 004 | In progress | `feature/004-ship-it` | 2026-12-18 |

## Summary

Puts the shop on the internet. DynamoDB adapters replace the in-memory ones behind the same ports, with conditional writes so stock, idempotency keys and settlements stay correct under concurrent requests. AWS CDK describes the whole stack in `us-east-1`: DynamoDB tables with the seed, the NestJS API on Lambda behind a throttled HTTP API, and the SPA on S3 behind CloudFront with security headers. Every merge to `main` deploys by itself through GitHub OIDC, then Playwright smoke tests buy in Chromium, WebKit and Firefox against the live URL.

## Implementation details

### Architecture

```mermaid
flowchart LR
  B[Browser] -->|HTTPS| CF[CloudFront<br/>d…cloudfront.net]
  CF -->|default: static files, OAC| S3[(S3: SPA build)]
  CF -->|/api/*: no cache| GW[API Gateway HTTP API<br/>throttled]
  GW --> L[Lambda: NestJS<br/>Node 24, arm64]
  L --> DB[(DynamoDB<br/>products, customers,<br/>transactions, deliveries)]
  L -->|cold start| SSM[(SSM SecureString:<br/>private key, integrity secret)]
  L -->|charge, read| P[Payments provider sandbox]
  B -->|card tokenization| P
```

| Choice | Why |
| --- | --- |
| One origin: CloudFront serves the SPA and forwards `/api/*` to the HTTP API | The app already calls `/api/v1` on its own origin, so CORS stays off, exactly as in dev with the Vite proxy |
| Region `us-east-1` | Every service and the always-free tier; CloudFront serves pages and photos from an edge near Colombia either way |
| CloudFront's default domain (`d….cloudfront.net`) | HTTPS with nothing to buy or verify |
| Lambda on Node 24, arm64, 1024 MB, 25 s timeout | Cheaper per ms on arm64; more memory shortens the Nest cold start; 25 s covers the 15 s charge and stays under the HTTP API's 30 s limit |
| Bundle: esbuild over the `nest build` output, not over the TypeScript sources | esbuild can't emit decorator metadata, which Nest's injection and `class-validator` need; `tsc` already emitted it. `@aws-sdk/*` stays external (it ships with the runtime). `swagger-ui-dist` ships as a package in `dist-lambda/node_modules/`: `@nestjs/swagger` finds it with a runtime `require()` and reads its files from disk |
| No SPA fallback | The app has no router: it always loads at `/`, so CloudFront's default root object is enough. A distribution-wide error page would also turn the API's real `404`s into `index.html` |
| DynamoDB on demand | No capacity to tune; at a reviewer's traffic it costs cents. `TransactWriteItems` consumes double writes, which would throttle small provisioned tables |
| Tables destroyed with the stack | An assessment: `cdk destroy` leaves nothing behind |

### DynamoDB adapters

Each port gets a DynamoDB adapter next to its in-memory one. `app.module` picks DynamoDB when the table names are in the env (Lambda), and in-memory otherwise (local dev and unit tests), so nothing changes for `npm run dev`.

| Table | Key | Notes |
| --- | --- | --- |
| `products` | `id` | Plus a `position` attribute from the seed's order, used to sort the scan; it isn't part of the domain `Product`. The list is a strongly consistent `Scan`, so "Back to the shop" never shows stale stock |
| `customers` | `pk` | Two kinds of item: the customer (`pk` = its id) and its email (`pk` = `email#<email>`, pointing to the id). The upsert reads the email item; if it's missing, one `TransactWriteItems` puts both items with `attribute_not_exists(pk)`, and losing that race falls back to an update, so two requests with the same new email can't create two customers. Reads are strongly consistent `GetItem`s: a GSI could miss a customer created a moment before Pay |
| `transactions` | `pk` | Two kinds of item: the transaction (`pk` = its id) and its key (`pk` = `key#<Idempotency-Key>`, pointing to the transaction id). Reads by id and by key are strongly consistent `GetItem`s |
| `deliveries` | `id` | Written only by a settlement |

Conditional writes replace the in-memory adapters' "check and write in one synchronous step":

- **Placing an order** is one `TransactWriteItems`: the key item (`attribute_not_exists(pk)`), the stock decrement (`stock >= :quantity`) and the `PENDING` transaction. If the key exists, the existing transaction is returned (or `422` for another order); if the stock is short, `409`. This closes spec 003's shortcut where two requests with one new key at the same instant could both place the order, and the compensating stock release when saving fails disappears.
- **Settling** is one `TransactWriteItems`: the status change (`status = PENDING`) plus either the delivery or the stock release. This closes spec 003's shortcut where a failed side effect left a settled transaction without its delivery or released units.

Both need a port change: `TransactionRepository` gains `placeOrder(transaction)` and `settle(...)` takes the side effect, so `CreateTransaction` and `SettleTransaction` lose their separate reserve, release and delivery calls. The in-memory adapters implement the same ports with the same outcomes, sharing one store.

**Contract tests:** each port has one test suite that runs against both adapters. The in-memory run is part of the unit tests. The DynamoDB run needs DynamoDB Local and is skipped without `DYNAMODB_ENDPOINT`; in CI a separate job starts DynamoDB Local as a service container, creates the tables and runs the suites, including two concurrent orders for the last unit, two concurrent requests with one key, and two concurrent upserts of one new email. Unit coverage leaves the DynamoDB adapters out; that job enforces 80% on them.

### Infrastructure (CDK)

A new `infra` workspace with two stacks:

- **`YunoGithubDeploy`**, deployed once by hand: GitHub's OIDC provider and a role that only `LutzMage/eshop` on `refs/heads/main` can assume, allowed only to assume the CDK bootstrap roles.
- **`YunoShop`**, deployed by CD:
  - The four tables, and the seed: an `AwsCustomResource` that runs `BatchWriteItem` with the six products on every deploy (its input includes the deploy time), so **every deploy resets stock to the seed**.
  - The Lambda, its log group (two weeks), and read access to the tables and the two SSM parameters.
  - The HTTP API with default-route throttling (10 requests/s, burst 10, the account's Lambda concurrency); above it, `429`.
  - The S3 bucket (private, encrypted, Block Public Access, OAC only) with the web build deployed by `BucketDeployment`, which also invalidates CloudFront's cache so a deploy shows at once.
  - CloudFront: HTTP redirected to HTTPS, HTTP/2 and 3, compression. Default behavior: S3, cached, with the response-headers policy below. `/api/*`: the HTTP API, no cache, all methods, every viewer header except `Host` (so `Idempotency-Key` arrives).
  - Outputs: the shop URL and the API docs URL.

CDK tests use `Template.fromStack` assertions (throttling, headers, OAC, HTTPS redirect, the role's trust condition) with the same 80% threshold as the apps.

### Configuration and secrets

| Value | Where it lives | How the Lambda gets it |
| --- | --- | --- |
| Private key, integrity secret | SSM SecureString `/yuno/payments-provider/private-key` and `/yuno/payments-provider/integrity-secret`, created once by the user with the AWS CLI (CloudFormation can't create SecureStrings) | Read with decryption at cold start, before `loadConfig`; the env only holds the parameter names |
| Provider API URL, public key | GitHub Actions repository variables, passed to `cdk deploy` as context | Lambda env; the URL's origin also goes into the CSP's `connect-src` |
| Fees, table names | CDK | Lambda env |
| Deploy role ARN | GitHub Actions variable | Used by `aws-actions/configure-aws-credentials` |

The provider's URL never appears in the repo: CDK reads it from context at deploy time, so the CSP and the Lambda env are built without the company name in any committed file.

### Security headers

CloudFront's response-headers policy on the SPA:

| Header | Value |
| --- | --- |
| `Content-Security-Policy` | `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self' <provider origin>; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests` |
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains` |
| `X-Content-Type-Options` | `nosniff` |
| `X-Frame-Options` | `DENY` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=(), payment=()` |

API responses keep helmet's headers (Swagger UI needs its own CSP). Target: Mozilla Observatory grade A+ on the shop URL.

### CI and CD

The existing workflow gains three jobs:

```mermaid
flowchart LR
  V[verify: audit, lint,<br/>unit tests, build] --> D
  DL[dynamodb: contract tests<br/>vs DynamoDB Local] --> D
  D[deploy: cdk deploy<br/>main only, OIDC] --> S[smoke: Playwright<br/>3 browsers vs live URL]
```

- `dynamodb` runs on every PR and push, in parallel with `verify`.
- `deploy` runs only on pushes to `main`, after both pass, one at a time (`concurrency`, no cancelling a running deploy; runs on `main` are never cancelled either). It assumes the role through OIDC (`id-token: write`) with no GitHub environment, since one would change the token's subject the role trusts; GitHub stores no AWS keys.
- `smoke` runs the Playwright tests against the stack's URL output.

### Smoke tests

`apps/web/e2e/`, with `@playwright/test`, outside Jest. Against `E2E_BASE_URL` (the live URL in CI; any URL locally):

| Test | Browsers and size | Effect on stock |
| --- | --- | --- |
| Full flow with 4111 1111 1111 1111 to "Card declined", then "Back to the shop" | Chromium, WebKit, Firefox at 375 × 667 | None: a decline releases the units |
| Full flow with 4242 4242 4242 4242 to "Payment approved" | Chromium at 375 × 667 | One unit, put back by the next deploy |
| Product page and checkout with no horizontal scroll | All three at 320 × 568 and 1280 × 800 | None |

The approved run uses the product with the most stock, so a reviewer always finds units left.

### Prerequisites (user only)

1. An AWS account, and the AWS CLI signed in as an admin user or SSO profile.
2. `cdk bootstrap aws://<account>/us-east-1`.
3. The two SSM SecureStrings, from the values in `apps/api/.env`.
4. `cdk deploy YunoGithubDeploy`, then the GitHub variables: role ARN, provider API URL, public key.

The spec's plan gives the exact commands. Agents never run them with the user's credentials, and never deploy.

### Changes to DECISIONS.md

| Row | Change |
| --- | --- |
| Database | On demand; the key design above |
| Infra | Two stacks; no SPA fallback; Lambda bundle from the `nest build` output |
| Secrets | Parameter names; provider URL and public key as GitHub variables |
| Security | The header values above |
| CI / CD | The `dynamodb`, `deploy` and `smoke` jobs |
| Tests | Contract tests on both adapters; Playwright smoke tests; `infra` at 80% |

## Acceptance criteria

| Code | Criterion |
| --- | --- |
| AC-01 | Merging a PR to `main` runs `verify`, `dynamodb`, `deploy` and `smoke` with no manual step, and the live site shows the change. The repo's GitHub settings hold no AWS access keys, only the role ARN and the two public provider values as variables. |
| AC-02 | On the shop URL, over HTTPS, a purchase with 4242 4242 4242 4242 is approved, shows the order number, and "Back to the shop" shows the stock lowered. A purchase with 4111 1111 1111 1111 is declined and leaves the stock unchanged. |
| AC-03 | `http://` on the shop URL redirects to `https://`. |
| AC-04 | `<shop URL>/api/docs` shows Swagger with every endpoint, and `GET <shop URL>/api/v1/products` returns the six products in the seed's order. |
| AC-05 | Mozilla Observatory gives the shop URL A+ (A at least), and the response carries every header in the security-headers table. |
| AC-06 | 60 requests at once to `<shop URL>/api/v1/products` get some `429` responses. |
| AC-07 | Against the live API: two simultaneous orders for the last unit of a product give one `201` and one `409`, and two simultaneous requests with the same `Idempotency-Key` give one transaction and one charge. |
| AC-08 | A redeploy puts every product's stock back to the seed. |
| AC-09 | The private key and integrity secret appear nowhere in the repo, the GitHub settings, the Lambda's environment variables (only the SSM names), the CloudFormation template or the CloudWatch logs of a full purchase. |
| AC-10 | In CI, the DynamoDB job passes the same contract tests the in-memory adapters pass, with 80% or more coverage of the DynamoDB adapters. |
| AC-11 | After a deploy, the smoke tests pass in Chromium, WebKit and Firefox. |
| AC-12 | Lighthouse (mobile) on the shop URL: performance 90 or more and CLS below 0.1; nothing scrolls sideways at 320px, 375px or desktop width. |
| AC-13 | On a real iPhone in Safari, the full purchase works, nothing overflows, and a refresh mid-checkout keeps the progress. |
| AC-14 | The README covers setup, the architecture diagram, the data model (DynamoDB keys included), the API docs link, coverage for `api`, `web` and `infra`, how to deploy, and the shop and API docs URLs. |
| AC-15 | Lint is clean, unit tests pass at 80% or more on `api`, `web` and `infra`, and CI is green on the PR. |

## Out of scope

- A custom domain, and with it a minimum TLS version (CloudFront's default certificate fixes its own), WAF, multiple environments or PR preview deploys.
- Alarms, dashboards and budgets: CloudWatch logs only. An AWS Budgets alert is worth setting by hand in the console.
- Backups and point-in-time recovery: the products are rebuilt from the seed on every deploy. A deploy while an order is `PENDING` resets its product's stock, so a later decline releases units on top of the seed (accepted).
- A Docker image of the app (Docker only runs DynamoDB Local in CI).
- Provider webhooks, accounts, and everything else spec 003 left out of scope, except what this spec takes over: DynamoDB adapters, atomic settlement, rate limiting and deployment.
- Expiring `PENDING` transactions in the background: a read still settles them.
