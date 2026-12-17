# Plan 001: Foundations & catalog

| Spec | Checklist | Branch |
| --- | --- | --- |
| [SPEC.md](SPEC.md) | [CHECKLIST.md](CHECKLIST.md) | `feature/001-foundation-and-catalog` |

## Context

The repo has only docs. This plan adds the npm-workspaces monorepo, the NestJS API with its first hexagonal module (`products`), the React SPA with the Sampler design tokens, the product page, the image pipeline and CI. Each phase leaves the repo runnable and tested, and ends with a commit the user makes.

Versions, checked on 2026-12-16: Node 24, NestJS 12, React 19, Vite 8, Redux Toolkit 2, Jest 30, ESLint 10. TypeScript is pinned to `~6.0`: TypeScript 7 is out, but ts-jest, typescript-eslint and Nest's Swagger plugin don't support it yet.

| Phase | Delivers | Acceptance criteria |
| --- | --- | --- |
| 1. Monorepo and tooling | One install; `dev`, `lint`, `test`, `build` for both apps | AC-01 |
| 2. Continuous integration | Every push and PR is checked | AC-17 |
| 3. Products API | Catalog and stock endpoints, Swagger, security basics | AC-02 to AC-06 |
| 4. Web shell and design tokens | Styled app shell, store, shared pieces | — |
| 5. Product page | Featured product, list, stepper, states | AC-07 to AC-14 |
| 6. Product images | The real products, their photos through the AVIF / WebP pipeline | AC-02, AC-15 |
| 7. Documentation | README, updated docs | — |
| 8. Quality gates | Lint, coverage, build, audit, naming and performance checks | AC-16 |
| 9. Manual acceptance | The user verifies every criterion | AC-01 to AC-17 |

Documentation and quality gates also run at the end of every phase; phases 7 and 8 hold their final pass. No phase 0 is needed: Node 24 and the branch already exist.

## Phase 1: Monorepo and tooling

Goal: an empty but working repo, where one install gives `dev`, `lint`, `test` and `build` for both apps.

1. Root `package.json`: `private`, `workspaces: ["apps/*"]`, `engines.node >= 24`, and scripts:
   - `dev`: `concurrently` running both apps, with labelled output.
   - `lint`, `format`: ESLint and Prettier over the whole repo.
   - `test`, `build`: run in every workspace.
2. Shared config: `tsconfig.base.json` (`strict`), `.nvmrc` (24), `.editorconfig`, `.gitattributes` (`* text=auto eol=lf`, so line endings never show up as diffs), `.prettierrc`, and a root ESLint flat config (typescript-eslint, react-hooks and react-refresh for the web app, eslint-config-prettier). TypeScript pinned to `~6.0` at the root.
3. `apps/api`: scaffold with the Nest 12 CLI (`--strict`, `--skip-git`, npm), then:
   - Remove the samples, plus what the generator adds by default that the brief or our decisions replace: Vitest (Jest is required), oxlint (we use ESLint), and the `@nestjs/observe` telemetry module.
   - Nest 12 is ESM-only, so Jest runs the API tests as native ESM (`--experimental-vm-modules`, ts-jest `useESM`). Tests inject fakes through constructors, so ESM's limits on module mocking don't matter.
   - 80% global `coverageThreshold`. Only `main.ts` is excluded from coverage; modules are exercised by tests that compile them.
   - `tsconfig` `watchOptions` set to fixed-interval polling, so edits from any editor are picked up within about 2 seconds.
4. `apps/web`: scaffold with Vite's `react-ts` template, then:
   - Remove the sample assets and the generated oxlint config.
   - Jest (jsdom) with the same 80% threshold. ts-jest only transpiles (CommonJS output); type checks run in `tsc -b`, which also covers the test files through `tsconfig.test.json`. `identity-obj-proxy` handles CSS Modules, a file stub handles images, and `@testing-library/jest-dom` loads in the setup file.
   - Vite `server.proxy` sends `/api` to `http://localhost:3000`, so the browser only ever talks to one origin. `server.watch.usePolling` is on.
5. `apps/api/.env.example` with `PORT=3000`; `main.ts` loads `apps/api/.env` when it exists.
6. One smoke test per app, so the coverage gate passes from the first commit.

Done when: `npm ci && npm run dev` serves the API on 3000 and the web app on 5173 (AC-01), and `npm run lint`, `npm test` and `npm run build` all pass.
Commit: `chore: scaffold monorepo with api and web apps`

## Phase 2: Continuous integration

Goal: every push and PR gets checked from here on.

1. `.github/workflows/ci.yml`:
   - Runs on `pull_request` and on `push` to `main`, on `ubuntu-latest`.
   - `permissions: contents: read`, and a concurrency group that cancels superseded runs.
   - Steps: `actions/setup-node` (version from `.nvmrc`, npm cache), `npm ci`, `npm audit --audit-level=high`, `npm run lint`, `npm test`, `npm run build`.
   - The coverage summary for both apps (Jest `json-summary`) is written to the job summary.
2. The user pushes the branch, opens a draft PR and checks the run is green.
3. The user turns on branch protection for `main`, requiring this check.

Done when: the CI run is green on the draft PR (AC-17).
Commit: `ci: add audit, lint, test, coverage and build workflow`

## Phase 3: Products API

Goal: the catalog and stock endpoints, built in hexagonal layers with Railway Oriented Programming.

1. **Domain** (`products/domain`): the `Product` type and `ProductError`, either `not_found` (with the id) or `repository_failure`.
2. **Application** (`products/application`):
   - The `ProductRepository` port: `findAll()` and `findById(id)`, both returning `ResultAsync`.
   - Three use cases: `ListProducts`, `GetProduct`, `GetProductStock`. Each is an `andThen` chain with no `try` / `catch`.
3. **Infrastructure** (`products/infrastructure`): `InMemoryProductRepository` loaded from `seed/products.ts`.
   - The seed has 6 placeholder handcrafted items with fixed UUIDs, slugs, prices in cents and stock covering 12+, normal, 2 and 0.
4. **Interface** (`products/interface`):
   - `ProductsController` under `{ path: 'products', version: '1' }`, with `ParseUUIDPipe` (v4) on `:id`.
   - Response DTO classes with `@ApiProperty`, and documented `400`, `404` and `503` responses.
   - `shared/toHttpException` maps `not_found` to 404 and `repository_failure` to 503, with a generic message.
5. **Bootstrap:** one `configureApp(app)` function, used by both `main.ts` and the tests. It does:
   - `setGlobalPrefix('api')` and URI versioning.
   - `helmet()` and the global `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`, `transform`).
   - Swagger at `api/docs`.
   - No `enableCors`, on purpose.
6. **Tests:**
   - Every use case on both tracks, with a fake repository.
   - The in-memory adapter, plus the seed's invariants (unique v4 ids and slugs, whole-cent COP prices, every stock state).
   - `toHttpException` on its own, including that a repository failure is logged but never sent to the client.
   - HTTP tests with supertest against a fully configured app: status codes, response shape, helmet headers, no `X-Powered-By`, no `Access-Control-Allow-Origin` for a foreign `Origin`, the Swagger document, and a `503` from a failing repository.
   - The API's tsconfig leaves `isolatedModules` off. With it on, TypeScript wraps every injected class in a runtime type check that coverage counts as an untested branch. Nest builds with `tsc`, which doesn't need the flag.

Done when: AC-02 to AC-06 pass against the local API, and API coverage is 80% or more.
Commit: `feat(api): add products catalog and stock endpoints`

## Phase 4: Web shell and design tokens

Goal: the styled, empty app with its store, ready for the product page.

1. `styles/tokens.css`, copied from the `sampler-design` skill.
2. `styles/global.css`: linen weave background, base type, focus ring, and the reduced-motion reset.
3. Fontsource variable fonts (Pixelify Sans, Hanken Grotesk, Latin subset), imported once in `main.tsx`.
4. Shared pieces:
   - `shared/config.ts`: `SHOP_NAME = 'Yuno'`, `API_BASE = '/api/v1'`.
   - `shared/formatCop.ts`: `Intl` with `es-CO`, COP, no decimals, input in cents.
   - `shared/Button`: primary and secondary styles, as the design skill defines them.
5. Store:
   - `app/store.ts`: a `createStore()` factory with the RTK Query middleware, so each test gets a fresh store; the app uses one instance. Redux DevTools stay at RTK's default (on), so reviewers can see `checkout/started` on the deployed app too (AC-11). The store never holds card data.
   - `app/api.ts`: the base `createApi` on `API_BASE`.
   - `features/checkout/checkoutSlice.ts`: the `started({ productId, quantity })` action only.
6. `app/Header` (shop name and tagline). `index.html` gets `lang="en"`, the title, the viewport meta, a description and a `theme-color`.
7. Tests for `formatCop`, the checkout slice, `Button` and `Header`.
   - Web tests run in `jest-fixed-jsdom`: jsdom plus Node's own `fetch`, `Request`, `Response` and `AbortController`, which RTK Query needs and plain jsdom lacks.
   - `tsconfig.test.json` keeps `vite/client` in its `types`, so the type check understands CSS Module imports.

Done when: the dev server shows the header on linen with both fonts, and web coverage is 80% or more.
Commit: `feat(web): add app shell, design tokens and store`

## Phase 5: Product page

Goal: the first screen of the checkout, with every state.

1. `catalogApi.getProducts`, through `injectEndpoints` on the base API. The base URL is built on the page's own origin (`location.origin + '/api/v1'`): the same requests in the browser, and RTK Query builds a `Request` before calling `fetch`, which Node's `Request` in the tests only accepts with an absolute URL.
2. `catalogSlice`:
   - State: `selectedProductId` and `quantity`.
   - `productSelected` resets the quantity to 1.
   - `quantityIncremented` / `quantityDecremented` are clamped to between 1 and the stock.
   - `selectFeaturedProduct` returns the selected product, else the first product with stock, else the first product.
3. Components (CSS Modules, design-skill rules):
   - `Hoop`: a photo slot, with an empty hoop when there's no image.
   - `StockTally`: 10 cells with X stitches. `aria-hidden`, with the count as text. It stitches in on mount and whenever the product changes.
   - `QuantityStepper`: 44px buttons, value in an `aria-live` output, never goes past its bounds.
   - `FeaturedProduct`: shows "Sold out" instead of the stepper and Pay button when stock is 0.
   - `ProductList`, whose rows are each one button (kept in the same file, since nothing else uses a row).
   - `ProductPage`: the loading, error ("Try again" refetches), empty and loaded states.
4. Choosing a row:
   - Dispatches `productSelected` inside `flushSync`, so the new product is on screen before focus moves.
   - Scrolls to the top (`behavior` depends on reduced motion).
   - Moves focus to the product name (`tabIndex={-1}`, `preventScroll` so it doesn't cut the smooth scroll short).
5. "Pay with credit card" dispatches `checkout/started` with the featured product and quantity.
6. Responsive CSS: no overflow from 320px. From 720px, a centered 480px column and the list as a grid (page max 1040px).
7. Tests:
   - Reducers and selectors.
   - Stepper bounds, sold-out view, row selection (focus included), the Pay dispatch.
   - Loading, error and empty states, with `fetch` mocked.

Done when: AC-07 to AC-14 pass in the browser, and web coverage is 80% or more.
Commit: `feat(web): add product page with featured product and catalog list`

## Phase 6: Product images

Goal: the shop's real products, with fast, correctly sized photos. The real catalog arrived early, so it replaces the placeholders here instead of in spec 004.

1. Add the real products one at a time: name, description, price, stock and photo, agreed with the user. Each photo is cropped square around the product and saved as a 960 × 960 JPEG at `apps/web/src/assets/products/{slug}.jpg` with `sharp`, which ships with `vite-imagetools` and strips metadata such as location. The seed in `apps/api` gets the product data.
2. Add the `vite-imagetools` plugin.
3. `shared/productImages.ts` maps each slug to its picture set via `import.meta.glob`, with AVIF and WebP at 236 / 472 and 76 / 152. It's the only module that touches `import.meta`, and Jest maps it to a stub.
4. `Hoop` renders `<picture>` with AVIF and WebP sources, a fallback `<img>` with `width`, `height`, `sizes` and `decoding="async"`. The featured image is eager with `fetchpriority="high"`; list images are `loading="lazy"`.
5. Tests for `Hoop` with and without an image.
6. The descriptions are in Spanish, so the featured description carries `lang="es"`. Handmade stock is small, so the owner set the states: low is 1 or 2, normal is 3 or more. The seed test checks normal, low and sold out, and the placeholder-era "12 or more" state is gone.

Done when: AC-15 passes on `npm run build` + `vite preview`.
Commit: `feat(catalog): add the shop's real products with responsive photos`

## Phase 7: Documentation

1. `README.md`:
   - What the app is, the stack, and setup (`npm ci`, `.env`, `npm run dev`).
   - Scripts and repo structure.
   - API endpoints and the local Swagger link.
   - The `Product` data model and the coverage results table from the final run.
   - The CI badge.
2. Bring `SPEC.md`, this plan and `docs/DECISIONS.md` in line with what was built. Any scope change goes through a `CLARIFICATION_XX.md`.

Commit: `docs: add readme for spec 001`

## Phase 8: Quality gates

Final pass of the checks every phase already ran:

1. `npm run lint` is clean, `npm test` passes at 80% or more on both apps, and `npm run build` passes.
2. `npm audit --audit-level=high` reports nothing.
3. The naming check from the `provider-naming` skill finds nothing, and the local-only rule checks pass.
4. Lighthouse (mobile) on the preview build: performance 90 or more, CLS below 0.1.
5. CI is green on the PR.

## Phase 9: Manual acceptance

Done by the user only; no agent runs this phase. The user checks AC-01 to AC-17 from the spec in the checklist. When the last item is checked and everything is committed, the spec's status becomes `Done`.
