# Checklist 004: Ship it

| Spec | Plan | Branch |
| --- | --- | --- |
| [SPEC.md](SPEC.md) | [PLAN.md](PLAN.md) | `feature/004-ship-it` |

Checking the first item moves the spec to `In progress`. When the last item is checked and everything is committed, the spec becomes `Done`. Agents check items as they finish them; only the user checks Phase 9. Agents never deploy or use the user's AWS credentials.

## Phase 0: Prerequisites

- [x] User creates `feature/004-ship-it` from `main` (spec 003 merged) and commits the spec, plan and checklist
- [x] Java runtime and DynamoDB Local in the gitignored `.dynamodb-local/`, after the user approves; `npm run dynamodb:local` starts it
- [x] User: AWS account with root MFA, an admin user or Identity Center profile, AWS CLI v2 signed in (needed from Phase 5)

## Phase 1: DynamoDB groundwork

- [x] `config.ts` reads the optional `dynamodb` block; a partial set of table names stops the API naming the missing ones
- [x] Shared document client; SDK errors become each module's repository error, the cause only in the server log
- [x] `test/dynamodb.ts` with the four key schemas; harness creates and deletes tables
- [x] Contract suites for the product and delivery ports, run on both adapters
- [x] `DynamoDbProductRepository` (consistent scan sorted by `position`, conditional stock updates) and `DynamoDbDeliveryRepository`
- [x] Modules pick the adapter by config
- [x] `jest.dynamodb.config.js` at 80% on the DynamoDB adapters; unit coverage leaves them out
- [x] CI `dynamodb` job with DynamoDB Local as a service container
- [x] API coverage at 80% or more (161 unit tests; 13 DynamoDB tests at 100%)
- [x] User commits: `feat(api): add DynamoDB adapters for products and deliveries`

## Phase 2: Atomic orders

- [x] Ports: `placeOrder`, `settle` with its effect, `CustomerRepository.upsert`; `reserve`, `release` and `DeliveryRepository.save` removed
- [x] Use cases call the new methods; the compensating release and its `shortcut:` comments are gone
- [x] In-memory adapters share one store; existing tests pass
- [x] DynamoDB transactions adapter: `placeOrder` and `settle` as single `TransactWriteItems`, cancellation reasons mapped
- [x] DynamoDB customers adapter: race-safe `upsert`, consistent `findById`
- [x] Concurrency contracts on both adapters: last unit, one key, one new email, two settles
- [x] A sandbox purchase still works (built API on DynamoDB Local: 201, same key 200, APPROVED, delivery PREPARING, stock 3 → 2)
- [x] API coverage at 80% or more; DynamoDB tests at 80% or more (164 unit tests at 99.78%; 25 DynamoDB tests at 95.74%)
- [x] User commits: `feat(api): place and settle orders in one atomic write`

## Phase 3: Lambda entry point

- [x] `load-secrets.ts` reads both parameters in one call; errors name the parameter, never a value; unit-tested
- [x] `lambda.ts` builds the app once per cold start with `@codegenie/serverless-express`
- [x] `npm run bundle -w apps/api` produces `dist-lambda/index.mjs` with Swagger UI's files
- [x] Scratch check: the bundle answers products, docs and a keyless `POST /transactions` like the dev server (200, 200 with its CSS, 400; unknown path 404)
- [x] API coverage at 80% or more (168 unit tests at 99.79%)
- [x] User commits: `feat(api): run on Lambda with secrets from SSM`

## Phase 4: Infrastructure

- [x] `infra` workspace in root `npm test` and `npm run lint`
- [x] `YunoGithubDeploy`: OIDC provider and a role trusted only for `main` of this repo
- [x] `YunoShop`: tables and seed, Lambda and grants, throttled HTTP API, bucket with OAC, CloudFront with both behaviors and the headers policy
- [x] Synth fails clearly without the context values or the build folders
- [x] Template tests: trust condition, table keys, throttling, HTTPS redirect, OAC, headers, `/api/*` policy, env without secrets, six seeded products
- [x] `verify` runs `cdk synth` with dummy context
- [x] Infra coverage at 80% or more (17 tests at 100%)
- [x] User commits: `feat(infra): describe the shop and deploy role with CDK`

## Phase 5: First deploy

- [x] User bootstraps CDK in `us-east-1`
- [x] User puts both SSM SecureStrings (the Lambda starts, and its config requires both)
- [x] User deploys `YunoGithubDeploy` and sets the three GitHub variables
- [x] User deploys `YunoShop`; the shop URL loads over HTTPS
- [x] Agent checks AC-02 to AC-04 on the live URL (AC-02, the card purchases, done by the user: agents don't type card numbers outside local hosts)
- [x] Agent checks AC-05 headers and AC-06 throttling (Observatory A+, 115; 60 at once: 27–32 `200`, 28–33 `429`, no `5xx`)
- [x] Agent checks AC-07 concurrency against the live API (last unit: 201 and 409; one key: 201 and 200, one transaction, one charge at the provider)
- [x] AC-08: a redeploy puts the stock back (Jimin BTS 2 → 3 after a redeploy)
- [x] AC-09: secrets absent from the template, the Lambda's env and live responses (also the served JS and the CloudWatch logs)
- [x] User commits: `fix: adjust the stack after the first deploy` (if anything changed)

## Phase 6: CD and smoke tests

- [x] Playwright tests: declined flow in three browsers, approved flow in Chromium, no overflow at 320 and 1280px
- [x] Smoke tests pass locally against the live URL
- [x] `deploy` job: `main` only, OIDC, no cancelling, context from `vars`
- [x] `smoke` job runs after `deploy` and keeps the report on failure
- [x] User commits: `ci: deploy on merge to main and run smoke tests`
- [x] A real merge to `main` deploys and passes the smoke tests (PR #4, after fixing the GitHub variables and the deploy role's OIDC subject: deploy 2m34s, smoke 1m46s in three browsers)

## Phase 7: Documentation

- [x] README: live URLs, architecture, data model with keys, deploy steps, DynamoDB and e2e tests, coverage for three workspaces, security
- [x] `DECISIONS.md` rows from the spec
- [x] `ROADMAP.md`: spec 4 as built
- [x] `SPEC.md` and `PLAN.md` match what was built
- [x] User commits: `docs: document the deployment and the AWS architecture`

## Phase 8: Quality gates

- [x] Lint clean; unit tests at 80%+ on `api`, `web` and `infra`; DynamoDB tests at 80%+; build and bundle pass
- [x] `npm audit --audit-level=high` reports nothing
- [x] Naming, local-only and secrets checks clean, including `dist-lambda` and `cdk.out`
- [x] Lighthouse (mobile) on the live URL: performance 90+, CLS below 0.1
- [x] Mozilla Observatory A+ (A at least) on the live URL
- [x] No sideways scroll at 320, 375 and 1280px on the live URL
- [x] CI green on the PR, `dynamodb` job included

## Phase 9: Manual acceptance (user only)

- [x] AC-01 A merge to `main` deploys with no manual step; GitHub holds no AWS keys
- [x] AC-02 Live purchase: 4242 approved and stock lowered; 4111 declined and stock unchanged
- [x] AC-03 `http://` redirects to `https://`
- [x] AC-04 `/api/docs` shows Swagger; `/api/v1/products` lists the six products in order
- [ ] AC-05 Observatory A+ (A at least); every security header present
- [x] AC-06 60 requests at once get some `429`s
- [x] AC-07 Last unit raced: one `201`, one `409`; one key raced: one transaction, one charge
- [x] AC-08 A redeploy resets the stock
- [x] AC-09 Secrets absent from repo, GitHub, Lambda env, template and logs
- [x] AC-10 DynamoDB job passes the contracts with 80%+ coverage
- [x] AC-11 Smoke tests pass in Chromium, WebKit and Firefox after a deploy
- [x] AC-12 Lighthouse 90+ and CLS below 0.1; no sideways scroll at 320, 375 or desktop width
- [x] AC-13 Real iPhone in Safari: full purchase, no overflow, refresh keeps the progress
- [x] AC-14 README complete with the live URLs
- [x] AC-15 Lint clean, 80%+ on three workspaces, CI green on the PR
