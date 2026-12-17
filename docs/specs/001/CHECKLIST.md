# Checklist 001: Foundations & catalog

| Spec | Plan | Branch |
| --- | --- | --- |
| [SPEC.md](SPEC.md) | [PLAN.md](PLAN.md) | `feature/001-foundation-and-catalog` |

Checking the first item moves the spec to `In progress`. When the last item is checked and everything is committed, the spec becomes `Done`. Agents check items as they finish them; only the user checks Phase 9.

## Phase 1: Monorepo and tooling

- [x] Root `package.json` with workspaces, `engines`, and `dev` / `lint` / `format` / `test` / `build` scripts
- [x] `tsconfig.base.json`, `.nvmrc`, `.editorconfig`, `.gitattributes`, `.prettierrc`, root ESLint flat config; TypeScript pinned to `~6.0`
- [x] `apps/api` scaffolded with Nest 12; samples and per-app lint config removed; Jest with 80% threshold; polling watch
- [x] `apps/web` scaffolded with Vite `react-ts`; samples and per-app lint config removed; Jest (jsdom) with 80% threshold; `/api` proxy; polling watch
- [x] `.env.example`
- [x] One smoke test per app
- [x] `npm run dev` serves both apps; `lint`, `test`, `build` pass (`npm ci` from a clean checkout is proven by CI in Phase 2)
- [x] User commits: `chore: scaffold monorepo with api and web apps`

## Phase 2: Continuous integration

- [x] `.github/workflows/ci.yml`: triggers, read-only permissions, concurrency, `npm ci`, audit, lint, test, build (actions pinned to commit SHAs)
- [x] Coverage summary of both apps written to the job summary (`scripts/coverage-summary.mjs`)
- [x] User commits `ci: add audit, lint, test, coverage and build workflow`, pushes and opens a draft PR
- [x] CI run is green on the draft PR
- [x] User turns on branch protection for `main`, requiring the CI check

## Phase 3: Products API

- [x] Domain: `Product`, `ProductError`
- [x] Application: `ProductRepository` port; `ListProducts`, `GetProduct`, `GetProductStock` as `ResultAsync` chains
- [x] Infrastructure: `InMemoryProductRepository` and the 6-item seed (fixed UUIDs, all stock states)
- [x] Interface: `ProductsController` with `ParseUUIDPipe`, response DTOs, Swagger decorators, `toHttpException`
- [x] `configureApp`: `/api` prefix, URI versioning, helmet, `ValidationPipe`, Swagger at `/api/docs`, no CORS
- [x] Tests: use cases on both tracks, adapter, HTTP (codes, shape, headers, no CORS)
- [x] API coverage at 80% or more (100% on all four metrics)
- [x] User commits: `feat(api): add products catalog and stock endpoints`

## Phase 4: Web shell and design tokens

- [x] `tokens.css` and `global.css` (weave, type, focus ring, reduced-motion reset)
- [x] Fontsource fonts imported once
- [x] `config.ts`, `formatCop.ts`, `Button`
- [x] Store, base API, `checkoutSlice` with `started`
- [x] `Header`; `index.html` lang, title, viewport, theme color
- [x] Tests for `formatCop`, checkout slice, `Button`, `Header`; web coverage at 80% or more (100%)
- [x] User commits: `feat(web): add app shell, design tokens and store`

## Phase 5: Product page

- [x] `catalogApi.getProducts`
- [x] `catalogSlice` with clamped quantity and `selectFeaturedProduct`
- [x] `Hoop`, `StockTally`, `QuantityStepper`, `FeaturedProduct` (sold-out view), `ProductList` with its rows
- [x] `ProductPage` with loading, error (Try again), empty and loaded states
- [x] Row selection: scroll (respecting reduced motion) and focus on the product name
- [x] Pay button dispatches `checkout/started`
- [x] Responsive layout: 320px without overflow; centered column and grid from 720px
- [x] Tests for reducers, selectors, components and states; web coverage at 80% or more (99%)
- [x] User commits: `feat(web): add product page with featured product and catalog list`

## Phase 6: Product images

- [x] Real products added one at a time (data in the API seed, 960 × 960 JPEG at `apps/web/src/assets/products/{slug}.jpg`)
- [x] `vite-imagetools` plugin; `productImages.ts` (AVIF + WebP, 236 / 472 and 76 / 152) with a Jest stub
- [x] `Hoop` renders `<picture>` with sizes, `fetchpriority` on the featured image, lazy list images
- [x] Tests for `Hoop` with and without an image
- [x] Spanish descriptions marked `lang="es"`; seed test checks normal (3+), low (1–2) and sold out (0)
- [x] Swagger examples show a real product
- [x] AC-15 on build + preview: AVIF at 1× and 2×, CLS 0, Lighthouse mobile performance 100
- [x] User commits: `feat(catalog): add the shop's real products with responsive photos`

## Phase 7: Documentation

- [x] `README.md`: overview, stack, setup, scripts, structure, endpoints, Swagger link, data model, coverage table, CI badge
- [x] `SPEC.md`, `PLAN.md`, `docs/DECISIONS.md` match what was built (also `docs/ROADMAP.md`); the real-catalog scope change recorded in `CLARIFICATION_01.md`
- [x] User commits: `docs: add readme for spec 001`

## Phase 8: Quality gates

- [x] `npm run lint` clean
- [x] `npm test` passes at 80% or more on both apps (API 100% on all four metrics; web 99.29 / 95.74 / 100 / 100)
- [x] `npm run build` passes
- [x] `npm audit --audit-level=high` reports nothing (1 low and 18 moderate, all in dev tooling)
- [x] Naming check and local-only rule checks pass
- [x] Lighthouse mobile on the preview build: performance 90 or more, CLS below 0.1 (100, CLS 0.001)
- [x] CI green on the PR

## Phase 9: Manual acceptance (user only)

- [x] AC-01 `npm run dev` starts the API on 3000 and the web app on 5173
- [x] AC-02 `GET /api/v1/products` returns the 6 products with every field
- [x] AC-03 `GET /api/v1/products/{id}` returns it; unknown UUID gives 404, `abc` gives 400
- [x] AC-04 `GET /api/v1/products/{id}/stock` returns `{ productId, available }`, with the same 404 / 400
- [x] AC-05 Swagger at `/api/docs` documents the endpoints, schema and errors
- [x] AC-06 Helmet headers present, no `X-Powered-By`, no CORS header for a foreign origin
- [x] AC-07 Product page at 375 × 667 with the Pay button visible without scrolling
- [x] AC-08 Stepper stays between 1 and stock, and resets on product change
- [x] AC-09 Choosing a row features it, scrolls to the top and focuses its name
- [x] AC-10 Sold-out product shows "Sold out" with no stepper or Pay button
- [x] AC-11 Pay dispatches `checkout/started` with product and quantity
- [x] AC-12 Error with "Try again", loading and empty states all show correctly
- [x] AC-13 No overflow at 320, 375, 768 and 1280px; centered column and grid from 720px
- [x] AC-14 Keyboard-only use with visible focus; reduced motion stops all animation
- [x] AC-15 AVIF / WebP at 1× and 2×, lazy list images, Lighthouse CLS below 0.1 and performance 90+
- [x] AC-16 Lint clean; tests at 80%+ on both apps
- [x] AC-17 CI runs on the PR and passes with audit, lint, test and build steps

## Clarification 01: The real catalog arrives in spec 001

See [CLARIFICATION_01.md](CLARIFICATION_01.md). The changes were built in Phase 6 (`10afaf7`) and documented in Phase 7 (`48e4f9c`).

- [x] The seed holds the owner's 6 products instead of placeholders
- [x] Photos cropped to 960 × 960 JPEGs named by slug, metadata removed
- [x] The featured description renders with `lang="es"`
- [x] Swagger examples show a real product
- [x] Stock states: sold out 0, low 1–2, normal 3+; the seed test checks all three
- [x] `SPEC.md`, `PLAN.md`, `DECISIONS.md` and `README.md` describe the real catalog
