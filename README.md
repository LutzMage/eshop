# Yuno

[![CI](https://github.com/LutzMage/eshop/actions/workflows/ci.yml/badge.svg)](https://github.com/LutzMage/eshop/actions/workflows/ci.yml)

Yuno is a small online shop for handmade amigurumi and chenille pieces. A customer picks a product and a quantity, and pays by credit card through a payments provider's sandbox. The work is split into four specs; this README covers what is built so far.

| Spec                          | Scope                                    | Status  |
| ----------------------------- | ---------------------------------------- | ------- |
| [001](docs/specs/001/SPEC.md) | Monorepo, products API, product page, CI | Done    |
| [002](docs/specs/002/SPEC.md) | Card, delivery and summary               | Done    |
| 003                           | Payment and fulfillment                  | Planned |
| 004                           | Deployment to AWS, deploy on every merge | Planned |

## Stack

| Part   | Technology                                                                                              |
| ------ | ------------------------------------------------------------------------------------------------------- |
| API    | NestJS 12, TypeScript, hexagonal layers, `neverthrow` for Railway Oriented Programming, Swagger, helmet |
| Web    | React 19, Vite 8, Redux Toolkit with RTK Query, CSS Modules with design tokens                          |
| Images | `vite-imagetools`: AVIF and WebP at 1× and 2× for each hoop size                                        |
| Tests  | Jest 30 on both apps (Testing Library on the web app), 80% coverage minimum                             |
| CI     | GitHub Actions: dependency audit, lint, tests with coverage, build                                      |

## Getting started

Needs Node 24 or later (npm 11 comes with it).

```bash
npm ci
cp apps/api/.env.example apps/api/.env
npm run dev
```

Before `npm run dev`, fill in two values in `apps/api/.env` from the assessment brief: `PAYMENTS_PROVIDER_API_URL` (the provider's sandbox API) and `PAYMENTS_PROVIDER_PUBLIC_KEY` (its sandbox public key, `pub_test_…`). The API checks its settings at startup and refuses to start, naming each bad one: the placeholder URL fails that check. The placeholder key passes it (it only checks for `pub_`), so fill in both. The fees already have their values.

| Variable                       | Example              | Used for                                                   |
| ------------------------------ | -------------------- | ---------------------------------------------------------- |
| `PORT`                         | `3000`               | The API's port                                             |
| `PAYMENTS_PROVIDER_API_URL`    | `https://…/v1`       | The provider's sandbox: its documents and card tokens      |
| `PAYMENTS_PROVIDER_PUBLIC_KEY` | `pub_test_…`         | Sent to the browser to tokenize cards; never a private key |
| `BASE_FEE_IN_CENTS`            | `300000` ($ 3.000)   | Base fee on every order                                    |
| `DELIVERY_FEE_IN_CENTS`        | `1200000` ($ 12.000) | Flat delivery fee anywhere in Colombia                     |

To try a payment, use the provider's VISA test card `4242 4242 4242 4242` with any future expiry, any 3-digit CVC and any name. The sandbox turns its Mastercard test numbers away.

- Shop: http://localhost:5173
- API: http://localhost:3000/api/v1/products
- Swagger UI: http://localhost:3000/api/docs

In development, Vite forwards `/api` to the API, so the browser talks to one origin and the API needs no CORS.

## Scripts

Run from the repo root.

| Script           | What it does                                                                      |
| ---------------- | --------------------------------------------------------------------------------- |
| `npm run dev`    | Starts the API (port 3000) and the web app (port 5173), both reloading on changes |
| `npm test`       | Runs both apps' tests with coverage; fails below 80%                              |
| `npm run lint`   | ESLint, then Prettier's format check                                              |
| `npm run format` | Formats every file with Prettier                                                  |
| `npm run build`  | Builds both apps                                                                  |

## Project structure

```
apps/
  api/src/
    products/          Catalog and stock (each module has the same four layers):
      domain/            Product, ProductError
      application/       ProductRepository port; ListProducts, GetProduct, GetProductStock
      infrastructure/    In-memory repository and the product seed
      interface/         ProductsController, response DTOs (Swagger schemas)
    checkout/          Checkout settings: fees plus the provider's documents and card token URL
    customers/         Customers, created or updated by email
    shared/            Domain error to HTTP response mapping
    config.ts          Env validation at startup
    configure-app.ts   Route prefix, versioning, helmet, validation, Swagger
  web/src/
    app/               Redux store, RTK Query base API, header
    features/catalog/  Product page: featured product, stock tally, quantity, list
    features/checkout/ Checkout state and saved progress, the modal (card and delivery steps), the summary
    shared/            Button, price formatting, config, product image map
    styles/            Design tokens and global styles
    assets/products/   One photo per product, named by slug
docs/
  INTENT.md            The assessment brief, condensed
  ROADMAP.md           The four specs
  DECISIONS.md         Technical decisions and why
  specs/001/, 002/     Spec, plan and checklist for each spec
scripts/               Coverage summary for CI and this README
```

## API

Every route is under `/api/v1`. Full documentation, with schemas and error responses, is in Swagger UI at `/api/docs` (http://localhost:3000/api/docs locally).

| Method | Path                          | Success                               | Errors                                        |
| ------ | ----------------------------- | ------------------------------------- | --------------------------------------------- |
| GET    | `/api/v1/products`            | `200` every product, in catalog order | —                                             |
| GET    | `/api/v1/products/{id}`       | `200` the product                     | `400` id is not a UUID, `404` no such product |
| GET    | `/api/v1/products/{id}/stock` | `200` `{ productId, available }`      | `400`, `404` as above                         |
| GET    | `/api/v1/checkout/settings`   | `200` the checkout settings           | `503` the provider can't be reached           |
| POST   | `/api/v1/customers`           | `201` new customer, `200` updated one | `400` names each invalid field, `503`         |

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
- Products are read-only. For now they live in memory, loaded from [`seed/products.ts`](apps/api/src/products/infrastructure/seed/products.ts); spec 004 moves them to DynamoDB, filled from the same file.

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
- Customers also live in memory for now, and move to DynamoDB in spec 004.

## Checkout flow

1. **Product:** "Pay with credit card" opens the checkout with the featured product and quantity.
2. **Card:** the form checks the number (checksum, VISA or Mastercard), expiry, CVC and name, then sends the card straight from the browser to the provider, which returns a token. Only the token, brand and last four digits are kept.
3. **Delivery:** name, email, mobile and the address in Colombia. Only name, email and mobile go to `POST /api/v1/customers`.
4. **Summary:** the product amount, base fee, delivery fee and total, the card and the address. The customer accepts the provider's two documents, and Pay records the payment request with both acceptance tokens. Spec 003 charges the card from it.

The progress is saved in `localStorage` (`yuno:checkout`) on every change, so a refresh comes back to the same step for 30 minutes. Closing the checkout clears it. Consent to the documents is never saved. The 30-minute limit is checked when the shop opens, so a tab left open or a closed browser keeps the delivery details in storage until the shop is opened again.

## Tests and coverage

`npm test` runs both apps' tests; each app fails if any coverage metric drops below 80%. CI runs the same command on every pull request and every push to `main`, and posts this table in the run's summary.

Latest run (API: 73 tests, web: 197 tests):

| App | Statements | Branches | Functions | Lines |
| --- | ---------- | -------- | --------- | ----- |
| api | 100%       | 100%     | 100%      | 100%  |
| web | 100%       | 97.74%   | 100%      | 100%  |

To print the table after a test run: `node scripts/coverage-summary.mjs`.

## Security

- helmet's headers on every API response, and no `X-Powered-By`.
- One origin for the shop and the API, so CORS stays off.
- Every id is validated as a UUID before it reaches the application layer.
- `npm audit` in CI fails the build on high or critical vulnerabilities.
- Card number and CVC go only from the browser to the payments provider. They never enter Redux, the saved progress or a request to our API, and a test runs the whole checkout to check it.
- The API checks every request body against its DTOs and rejects unknown fields.
- No secrets are in the repo. The payments provider's keys go in the gitignored `.env` locally and in AWS SSM once deployed. The browser only ever gets the public key.
