# Spec 001: Foundations & catalog

| Author | Spec ID | Status | Branch | Last Updated |
| --- | --- | --- | --- | --- |
| Camilo C. Pacheco | 001 | In progress | `feature/001-foundation-and-catalog` | 2026-12-16 |

## Summary

Sets up the monorepo, the hexagonal NestJS API, the React SPA and CI, and ships the first screen of the checkout: the product page. A customer browses the handcrafted catalog, sees price and stock, picks a quantity and reaches "Pay with credit card". The architecture, design tokens and quality gates that later specs build on all land here.

## Implementation details

### Repository and tooling

| Piece | Choice | Why |
| --- | --- | --- |
| Layout | npm workspaces: `apps/api`, `apps/web` (`infra` arrives in spec 004) | One install and one test command for the whole repo |
| Language | TypeScript, `strict` on both apps | Catches contract mistakes between layers at compile time |
| Root scripts | `dev` (both apps at once, via `concurrently`), `lint`, `test` (both apps, with coverage), `build` | One command per job for reviewers and CI |
| Lint and format | ESLint (flat config) + Prettier | Clean-code bonus; no style debates in review |
| Config | `.env.example` with `PORT=3000`; real `.env` is gitignored | No secrets exist yet, but the pattern is set |

The shop is named **Yuno**. The name lives in one constant (`SHOP_NAME`), so renaming it is a one-line change.

### API architecture

Each business area is a Nest module with the four hexagonal layers inside. Spec 001 creates the `products` module; later specs add `customers`, `transactions` and `deliveries` the same way.

```
apps/api/src/
  products/
    domain/          Product entity, ProductError (not found, repository failure)
    application/     ProductRepository port, use cases: ListProducts, GetProduct, GetProductStock
    infrastructure/  InMemoryProductRepository, seed data
    interface/       ProductsController, response DTOs (Swagger schemas)
  shared/            toHttpException (domain error → HTTP)
  configure-app.ts   prefix, versioning, helmet, validation, Swagger (shared by main.ts and tests)
```

```mermaid
flowchart LR
  C[ProductsController] -->|calls| U[Use case]
  U -->|ResultAsync| C
  U -->|depends on| P[[ProductRepository port]]
  A[InMemoryProductRepository] -.->|implements| P
  D[DynamoProductRepository, spec 004] -.->|implements| P
```

**Railway Oriented Programming.** Use cases return `ResultAsync<T, ProductError>` from `neverthrow` and chain steps with `andThen`, so the failure track never needs `try` / `catch` or `if` checks in the happy path. The controller is the only place that leaves the railway: `match` sends the value, or turns the error into an HTTP exception through one `toHttpException` mapper.

```ts
// GetProduct: find → ensure it exists. Any step can switch to the error track.
execute(id: string): ResultAsync<Product, ProductError> {
  return this.products.findById(id).andThen((product) =>
    product ? ok(product) : err(ProductError.notFound(id)),
  );
}
```

### API contract

All routes live under `/api/v1`: the version keeps the contract stable for later specs, and the `/api` prefix lets CloudFront serve the SPA and the API from one origin in spec 004.

| Method | Path | Success | Errors |
| --- | --- | --- | --- |
| GET | `/api/v1/products` | `200` `Product[]` in seed order | — |
| GET | `/api/v1/products/:id` | `200` `Product` | `400` id is not a UUID, `404` no such product |
| GET | `/api/v1/products/:id/stock` | `200` `{ productId, available }` | `400`, `404` as above |

```ts
type Product = {
  id: string;           // UUID v4, fixed in the seed so it never changes between restarts
  slug: string;         // kebab-case, unique; also names the product's image
  name: string;
  description: string;
  priceInCents: number; // integer COP cents: 4_800_000 = $ 48.000
  currency: 'COP';
  stock: number;        // integer, 0 or more
};
```

- Stock is part of every product, and `/stock` exposes it as its own resource, as the brief lists it. Spec 003 adds the writes.
- Errors use Nest's JSON shape (`statusCode`, `error`, `message`) and never include stack traces.
- Swagger UI is served at `/api/docs` with the schemas and every error response documented.

### Data

- `InMemoryProductRepository` loads the seed at startup. The same seed file will fill DynamoDB in spec 004.
- The seed has the shop's 6 real handcrafted items, with the owner's names, Spanish descriptions, prices and stock. Being handmade, stock is small: low is 1 or 2, normal is 3 or more, and the catalog covers both plus sold out (0). Descriptions render with `lang="es"` so screen readers read them in Spanish.
- Prices are integers in cents, and the API never does float math on money.

### Web architecture and state

```
apps/web/src/
  app/               store, RTK Query base API, Header
  features/catalog/  catalogApi (getProducts), catalogSlice, ProductPage and its components
  features/checkout/ checkoutSlice (checkout/started only, filled in by spec 002)
  shared/            Button, formatCop, config (SHOP_NAME, API base path)
  styles/            tokens.css (from the design skill), global.css
  assets/products/   one image per product slug
```

| State | Lives in | Why |
| --- | --- | --- |
| Product list | RTK Query cache (`getProducts`) | Server data: caching, loading and error states come for free |
| Featured product, quantity | `catalog` slice: `selectedProductId`, `quantity` | UI state shared by the featured product and the list |
| Purchase intent | `checkout` slice: `checkout/started` with `{ productId, quantity }` | The hand-off point spec 002 builds the modal on |

In dev, Vite proxies `/api` to the API, so the browser only ever talks to one origin, the same as in production.

### UI behavior

Built with the `sampler-design` skill; layout and look follow the chosen mockup (`docs/design/mockups-round-2.html`, direction D).

- **Header:** shop name and tagline. The page `<title>` is the shop name.
- **Featured product** (top, centered): hoop photo, name, description, stock tally with the exact count ("7 left"), price formatted as COP, quantity stepper and the "Pay with credit card" button. On iPhone SE (375 × 667) the Pay button is visible without scrolling. On load, the first product with stock is featured.
- **Quantity stepper:** starts at 1, and can't go below 1 or above the stock. The − and + buttons keep working at the limits but don't move past them, and the value is announced to screen readers.
- **"More from the workshop" list:** every other product as a row: small hoop, name, price, "N left" or "Sold out". The whole row is one button. Choosing a row features that product, resets the quantity to 1, scrolls to the top (smoothly, unless reduced motion is on) and moves focus to the product name.
- **Sold out:** an empty tally and "Sold out". The stepper and the Pay button are replaced by that text, so there are no disabled buttons. Sold-out products can still be featured.
- **Pay with credit card:** dispatches `checkout/started` with the product and quantity. Spec 002 opens the modal from it; in this spec it has no visible effect.
- **Loading:** an empty hoop and "Loading the workshop…", with the page marked `aria-busy`.
- **Error:** a stitched X, "We couldn't load the shop. Check your connection and try again." and a "Try again" button that refetches.
- **Empty catalog:** "The workshop is empty right now. New pieces are on the loom."
- **Responsive:** nothing overflows from 320px wide. From 720px the column centers at a max of 480px, and the list becomes a grid of hoop cards (page max 1040px).
- **Motion:** the tally stitches itself in on load and again when the featured product changes. Nothing else moves on its own. Reduced motion turns it all off.

### Images and fonts

- Product photos are the shop's own, cropped square around the product and saved as 960 × 960 JPEGs named by slug (`apps/web/src/assets/products/{slug}.jpg`). Saving them strips their metadata, including any location.
- `vite-imagetools` makes AVIF and WebP at 236 and 472px for the featured hoop and at 76 and 152px for list rows, served with `<picture>`, `width` / `height` and `decoding="async"`. The featured image loads first (`fetchpriority="high"`); list images are lazy.
- A product with no image shows an empty hoop rather than a broken image.
- Fonts are self-hosted with Fontsource (Pixelify Sans, Hanken Grotesk; Latin subset only).

### Security

| Measure | Covers |
| --- | --- |
| `helmet` on the API | Security headers (nosniff, frame options, no `X-Powered-By`) |
| One origin, CORS left off | No cross-origin access to the API at all; nothing to misconfigure |
| `ParseUUIDPipe` on ids; global `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`, `transform`) | Every input is validated at the boundary, ready for the bodies spec 002 adds |
| Generic server-error messages (`503` when the product store fails), no stack traces; details go to the server log only | No internals leak in errors |
| `npm audit --audit-level=high` in CI | Known-vulnerable dependencies fail the build (OWASP A06) |
| React's escaping, no `dangerouslySetInnerHTML`; self-hosted fonts | No HTML injection; the spec 004 CSP can stay `'self'` |

### Testing and CI

- Jest on both apps with an 80% global `coverageThreshold` (statements, branches, functions, lines). The run fails below it.
- **API:** use cases tested with a fake repository (both tracks of every railway), the controller through Nest's testing module, and the in-memory adapter on its own.
- **Web:** reducers and selectors as plain functions; components with Testing Library and a preloaded store; the network mocked at the `fetch` level, in jsdom with Node's `fetch` added (`jest-fixed-jsdom`). The image map is the only module that uses `import.meta`, and tests replace it with a stub.
- **CI** (`.github/workflows/ci.yml`): runs on every PR and push to `main` with Node 24: `npm ci`, `npm audit`, lint, test with coverage, build. The coverage table goes to the job summary. The user turns on branch protection so a failing run blocks the merge.

## Acceptance criteria

| Code | Criterion |
| --- | --- |
| AC-01 | After `npm ci`, `npm run dev` at the repo root starts the API on port 3000 and the web app on port 5173. |
| AC-02 | `GET /api/v1/products` returns `200` and 6 products, each with `id`, `slug`, `name`, `description`, `priceInCents`, `currency` and `stock`. |
| AC-03 | `GET /api/v1/products/{id}` returns that product. An unknown UUID returns `404`; `abc` returns `400`. |
| AC-04 | `GET /api/v1/products/{id}/stock` returns `{ productId, available }` matching the product's stock, with the same `404` and `400` cases. |
| AC-05 | `/api/docs` shows Swagger UI with the three endpoints, the `Product` schema and their `400` / `404` responses. |
| AC-06 | API responses carry helmet's headers (e.g. `X-Content-Type-Options: nosniff`) and no `X-Powered-By`. A request with a foreign `Origin` gets no `Access-Control-Allow-Origin`. |
| AC-07 | At 375 × 667 the product page shows the header and the featured product (hoop, name, description, tally with count, COP price, stepper) with the Pay button visible without scrolling. |
| AC-08 | The stepper starts at 1, never goes below 1 or above the featured product's stock, and resets to 1 when another product is featured. |
| AC-09 | Choosing a list row features that product, scrolls to the top and moves keyboard focus to its name. |
| AC-10 | A sold-out product shows an empty tally and "Sold out", with no stepper and no Pay button. |
| AC-11 | Pressing "Pay with credit card" dispatches `checkout/started` with the featured product's id and the chosen quantity (visible in Redux DevTools). |
| AC-12 | With the API stopped, the page shows the error message and "Try again"; after starting the API, "Try again" loads the catalog. With a slow network, the loading state shows first. With an empty list (DevTools response override), the empty-state message shows. |
| AC-13 | No horizontal scroll or cut-off content at 320, 375, 768 and 1280px wide. From 720px the column is centered and the list is a grid. |
| AC-14 | Every control works with the keyboard alone and shows the focus ring. With reduced motion on, nothing animates and the tally shows its final state. |
| AC-15 | The featured image is served as AVIF (WebP where AVIF isn't supported) at 1× and 2× widths, list images load lazily, and Lighthouse (mobile) reports CLS below 0.1 and performance 90 or above. |
| AC-16 | `npm run lint` is clean, and `npm test` passes with 80% or more coverage (statements, branches, functions, lines) on both apps. |
| AC-17 | The CI workflow runs on the PR and passes, showing the audit, lint, test (with the coverage table) and build steps. |

## Out of scope

- Card and delivery modal, summary backdrop, progress kept across refresh (spec 002).
- Customers, transactions and deliveries endpoints; any stock write (specs 002 and 003).
- DynamoDB, CDK, deployment, CD, the CloudFront CSP and API Gateway throttling (spec 004).
- Creating or editing products: the brief rules it out.
- Buying several different products at once (one product per purchase), pagination, search, filters and categories.
- Translations: the UI is in English, product descriptions are the owner's Spanish text, and prices are formatted for Colombia.
