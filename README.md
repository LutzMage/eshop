# Yuno

[![CI](https://github.com/LutzMage/eshop/actions/workflows/ci.yml/badge.svg)](https://github.com/LutzMage/eshop/actions/workflows/ci.yml)

Yuno is a small online shop for handmade amigurumi and chenille pieces. A customer picks a product and a quantity, and pays by credit card through a payments provider's sandbox. The work is split into four specs; this README covers what is built so far.

| Spec                          | Scope                                    | Status      |
| ----------------------------- | ---------------------------------------- | ----------- |
| [001](docs/specs/001/SPEC.md) | Monorepo, products API, product page, CI | Done        |
| [002](docs/specs/002/SPEC.md) | Card, delivery and summary               | Done        |
| [003](docs/specs/003/SPEC.md) | Payment and fulfillment                  | In progress |
| 004                           | Deployment to AWS, deploy on every merge | Planned     |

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
    transactions/      Orders: stock reserved, the card charged, settled once with the provider
    deliveries/        The delivery created for each approved order
    shared/            Domain error to HTTP response mapping
    config.ts          Env validation at startup
    configure-app.ts   Route prefix, versioning, helmet, validation, Swagger
  web/src/
    app/               Redux store, RTK Query base API, header
    features/catalog/  Product page: featured product, stock tally, quantity, list
    features/checkout/ Checkout state and saved progress, the modal (card and delivery steps), the summary,
                       placing the order and its status screen
    shared/            Button, price formatting, config, product image map
    styles/            Design tokens and global styles
    assets/products/   One photo per product, named by slug
docs/
  INTENT.md            The assessment brief, condensed
  ROADMAP.md           The four specs
  DECISIONS.md         Technical decisions and why
  specs/001/ to 003/   Spec, plan and checklist for each spec
scripts/               Coverage summary for CI and this README
```

## API

Every route is under `/api/v1`. Full documentation, with schemas and error responses, is in Swagger UI at `/api/docs` (http://localhost:3000/api/docs locally).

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
- Transactions and deliveries also live in memory for now. Anyone with their id can read them (there are no accounts); responses never include the customer's email or phone.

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

## Tests and coverage

`npm test` runs both apps' tests; each app fails if any coverage metric drops below 80%. CI runs the same command on every pull request and every push to `main`, and posts this table in the run's summary.

Latest run (API: 154 tests, web: 228 tests):

| App | Statements | Branches | Functions | Lines  |
| --- | ---------- | -------- | --------- | ------ |
| api | 99.78%     | 97.82%   | 99.31%    | 99.75% |
| web | 99.86%     | 96.68%   | 100%      | 100%   |

To print the table after a test run: `node scripts/coverage-summary.mjs`.

## Security

- helmet's headers on every API response, and no `X-Powered-By`.
- One origin for the shop and the API, so CORS stays off.
- Every id is validated as a UUID before it reaches the application layer.
- `npm audit` in CI fails the build on high or critical vulnerabilities.
- Card number and CVC go only from the browser to the payments provider. They never enter Redux, the saved progress or a request to our API, and a test runs the whole checkout to check it.
- The API checks every request body against its DTOs and rejects unknown fields.
- No secrets are in the repo. The payments provider's keys go in the gitignored `.env` locally and in AWS SSM once deployed. The browser only ever gets the public key; the private key and integrity secret never leave the API.
- The API computes and signs every amount, so the browser can't change a price.
- Every payment carries an idempotency key, and the order number is the provider's one-use reference, so double clicks, retries and refreshes never charge twice.
- Stock is reserved with a conditional decrement, and a transaction settles only once, so units aren't oversold or released twice.
