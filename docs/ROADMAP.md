# Roadmap

Four specs. Each one is a branch + PR, leaves the app runnable, and keeps coverage at 80% or more on both apps. Technical choices are in [DECISIONS.md](DECISIONS.md); the brief is in [INTENT.md](INTENT.md).

## Spec 1: Foundations & catalog

Goal: browse the shop locally.

- Monorepo, ESLint + Prettier, Jest with the 80% threshold on both apps.
- API: hexagonal skeleton, `neverthrow` error mapping, products domain, in-memory adapter seeded with the user's handcrafted items, `GET /products`, `GET /products/:id`, `GET /products/:id/stock`, Swagger, helmet, one origin (no CORS), validation.
- Web: Vite + React + Redux Toolkit / RTK Query, design tokens from the design skill, product page (catalog with price, stock, quantity picker, "Pay with credit card" button), optimized photos.
- CI: GitHub Actions on every PR and every push to `main`: install, dependency audit, lint, unit tests with the 80% coverage gate on both apps, and build. The user turns on branch protection so a failing check blocks the merge.

Done when: tests pass at 80%+ on both apps, the CI check is green on the PR, and the product page loads from the API on iPhone SE and desktop widths with nothing overflowing.

## Spec 2: Card, delivery & summary

Goal: the customer gets from a product to a ready-to-pay summary, and a refresh never loses progress.

- Modal with the card form (Luhn, expiry, CVC, holder) and live VISA / Mastercard logo, plus the delivery form, all validated.
- Card tokenized against the provider sandbox with the public key; provider terms accepted by the customer.
- `GET /checkout/settings` (fees, public key and the provider's terms) and `POST /customers` (validated, upsert by email).
- Summary backdrop: product amount × quantity + base fee + delivery fee, and the Pay button.
- Progress saved (whitelisted slice, TTL) and restored on load.

Done when: a refresh at any step comes back to that step, and no card number or CVC appears in storage or in requests to our API.

## Spec 3: Payment & fulfillment

Goal: the whole checkout works end to end against the sandbox.

- `POST /transactions` with a required `Idempotency-Key`: validate, reserve stock, create `PENDING`, charge through the provider adapter (integrity signature), return the order number.
- `GET /transactions/:id`: syncs with the provider while pending, then finalizes once (status; stock released on failure; delivery created on approval).
- `GET /deliveries/:id`.
- Final status screen (a receipt tag), "Try another card" after a failure, then back to the product page with fresh stock.
- Error paths: out of stock, declined card, provider down or slow, double submit (idempotency key).

Done when: approved and declined sandbox cards both finish correctly, and stock is right after each.

## Spec 4: Ship it

Goal: deployed, secure, documented.

- DynamoDB adapters, passing the same port tests as the in-memory ones; seed.
- CI: a job runs the DynamoDB adapter tests against DynamoDB Local as a service container, so the conditional writes (stock, transaction status) are proven before deploy. No Docker needed locally.
- CDK: tables, Lambda + HTTP API (throttling), S3 + CloudFront (OAC, security headers), SSM secrets.
- CD: on every merge to `main`, GitHub Actions runs `cdk deploy` with an IAM role it assumes through GitHub OIDC. No AWS keys are stored in GitHub; provider keys stay in SSM.
- Responsive and cross-browser pass (Chrome, Safari / WebKit, Firefox; iPhone SE up to desktop), Mozilla Observatory scan.
- README: setup, architecture, data model, API docs link, coverage results, deployed URLs.

Done when: a merge to `main` deploys by itself, the public URLs work end to end over HTTPS, and the README is complete.

Needs: an AWS account and a configured AWS CLI, plus one manual first deploy of the stack that creates the GitHub deploy role.

As built ([spec 004](specs/004/SPEC.md)): live at https://dzq2z0zm9wys1.cloudfront.net, in `us-east-1`. No SPA fallback (the app has no router, and an error page would hide the API's `404`s). Every deploy resets the stock to the seed. The cross-browser pass is automated: Playwright smoke tests run in Chromium, WebKit and Firefox after each deploy. Throttling is 10 requests/s with bursts of 10, matching the account's Lambda concurrency.

## Rubric coverage

| Rubric item | Spec |
| --- | --- |
| README (5) | 4 |
| Fast images, nothing out of bounds (5) | 1, checked again in 4 |
| Full checkout flow (20) | 2, 3 |
| API works (20) | 1, 2, 3 |
| 80%+ coverage (30) | every spec, enforced by CI from 1 |
| Deployed (20) | 4, redeployed by CD on every merge |
| Bonus: OWASP, HTTPS, headers (5) | 1 (helmet, validation), 4 (headers, HTTPS) |
| Bonus: responsive + cross-browser (5) | every spec, verified in 4 |
| Bonus: CSS skills (10) | 1, 2 |
| Bonus: clean code (10) | every spec |
| Bonus: hexagonal (10) | 1 onward |
| Bonus: ROP (10) | 1 onward |
