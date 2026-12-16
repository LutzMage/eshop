# Yuno

[![CI](https://github.com/LutzMage/eshop/actions/workflows/ci.yml/badge.svg)](https://github.com/LutzMage/eshop/actions/workflows/ci.yml)

Yuno is a small online shop for handmade amigurumi and chenille pieces. A customer picks a product and a quantity, and pays by credit card through a payments provider's sandbox. The work is split into four specs; this README covers what is built so far.

| Spec                          | Scope                                    | Status      |
| ----------------------------- | ---------------------------------------- | ----------- |
| [001](docs/specs/001/SPEC.md) | Monorepo, products API, product page, CI | In progress |
| 002                           | Card, delivery and summary               | Planned     |
| 003                           | Payment and fulfillment                  | Planned     |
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
    products/
      domain/          Product, ProductError
      application/     ProductRepository port; ListProducts, GetProduct, GetProductStock
      infrastructure/  In-memory repository and the product seed
      interface/       ProductsController, response DTOs (Swagger schemas)
    shared/            Domain error to HTTP response mapping
    configure-app.ts   Route prefix, versioning, helmet, validation, Swagger
  web/src/
    app/               Redux store, RTK Query base API, header
    features/catalog/  Product page: featured product, stock tally, quantity, list
    features/checkout/ Purchase intent (filled in by spec 002)
    shared/            Button, price formatting, config, product image map
    styles/            Design tokens and global styles
    assets/products/   One photo per product, named by slug
docs/
  INTENT.md            The assessment brief, condensed
  ROADMAP.md           The four specs
  DECISIONS.md         Technical decisions and why
  specs/001/           Spec, plan and checklist for spec 001
scripts/               Coverage summary for CI and this README
```

## API

Every route is under `/api/v1`. Full documentation, with schemas and error responses, is in Swagger UI at `/api/docs` (http://localhost:3000/api/docs locally).

| Method | Path                          | Success                               | Errors                                        |
| ------ | ----------------------------- | ------------------------------------- | --------------------------------------------- |
| GET    | `/api/v1/products`            | `200` every product, in catalog order | —                                             |
| GET    | `/api/v1/products/{id}`       | `200` the product                     | `400` id is not a UUID, `404` no such product |
| GET    | `/api/v1/products/{id}/stock` | `200` `{ productId, available }`      | `400`, `404` as above                         |

Errors use Nest's JSON shape (`statusCode`, `error`, `message`) and never include stack traces. If the product store fails, the API answers `503` with a generic message and logs the details on the server.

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

## Tests and coverage

`npm test` runs both apps' tests; each app fails if any coverage metric drops below 80%. CI runs the same command on every pull request and every push to `main`, and posts this table in the run's summary.

Latest run (API: 27 tests, web: 26 tests):

| App | Statements | Branches | Functions | Lines |
| --- | ---------- | -------- | --------- | ----- |
| api | 100%       | 100%     | 100%      | 100%  |
| web | 99.29%     | 95.74%   | 100%      | 100%  |

To print the table after a test run: `node scripts/coverage-summary.mjs`.

## Security

- helmet's headers on every API response, and no `X-Powered-By`.
- One origin for the shop and the API, so CORS stays off.
- Every id is validated as a UUID before it reaches the application layer.
- `npm audit` in CI fails the build on high or critical vulnerabilities.
- No secrets are in the repo. The payments provider's keys, used from spec 002 on, go in the gitignored `.env` locally and in AWS SSM once deployed.
