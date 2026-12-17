# Plan 002: Card, delivery & summary

| Spec | Checklist | Branch |
| --- | --- | --- |
| [SPEC.md](SPEC.md) | [CHECKLIST.md](CHECKLIST.md) | `feature/002-card-delivery-summary` |

## Context

Spec 001 left a product page whose "Pay with credit card" only records the purchase intent. This plan adds the steps between that button and paying:
- **API:** config read from the env, the checkout settings endpoint with the provider's terms, and the `customers` resource.
- **Web:** the checkout state and the progress saved across a refresh, the modal with its card and delivery steps, and the summary backdrop.

Each phase leaves the repo runnable and tested, and ends with a commit the user makes.

No new dependencies are expected. Validation, results and server data use what's already installed (`class-validator`, `neverthrow`, RTK Query). The rest is platform features: `<dialog>`, `fetch`, `AbortSignal.timeout`, `crypto.randomUUID`.

| Phase | Delivers | Acceptance criteria |
| --- | --- | --- |
| 0. Prerequisites | Branch and local `.env` | — |
| 1. Checkout settings API | Validated config, fees and the provider's terms from one endpoint | AC-01, AC-04 |
| 2. Customers API | `POST /customers`, upsert by email | AC-02 to AC-04 |
| 3. Design mockups | 3 options each for the modal and the summary; the user picks | — |
| 4. Checkout state and progress | Steps in Redux, progress saved and restored | AC-13, AC-14 |
| 5. Modal and card step | Card validation, brand logos, tokenization | AC-05 to AC-08, AC-16 |
| 6. Delivery step | Delivery validation, customer saved | AC-09, AC-10 |
| 7. Summary backdrop | Amounts, terms, Pay; the card-data leak test | AC-11, AC-12, AC-15 |
| 8. Documentation | README, decisions, spec and plan up to date | — |
| 9. Quality gates | Lint, coverage, build, audit, naming, responsive and keyboard checks | AC-17, AC-18 |
| 10. Manual acceptance | The user verifies every criterion | AC-01 to AC-18 |

Documentation and quality gates also run at the end of every phase; phases 8 and 9 hold their final pass.

## Phase 0: Prerequisites

1. The user merges PR 1 into `main`, then creates `feature/002-card-delivery-summary` from `origin/main` and commits the spec.
2. `apps/api/.env`, from `.env.example`, with the brief's sandbox API URL and public key and the two fees. An agent may write it after `git check-ignore` confirms it's ignored. The real values never go anywhere else.

## Phase 1: Checkout settings API

Goal: the web app can ask our API for the fees and the provider's terms.

1. **Config** (`src/config.ts`):
   - `loadConfig(env)` reads `PAYMENTS_PROVIDER_API_URL`, `PAYMENTS_PROVIDER_PUBLIC_KEY`, `BASE_FEE_IN_CENTS` and `DELIVERY_FEE_IN_CENTS`.
   - It throws an error naming every missing or invalid variable: the URL must be `https`, the public key must start with `pub_` (so a private key can't be handed to browsers by mistake), and the fees must be non-negative integers.
   - `main.ts` loads `.env`, calls `loadConfig(process.env)` and passes the result to `AppModule.register(config)`. A global `ConfigModule` provides it as `APP_CONFIG`.
   - HTTP tests call `AppModule.register(TEST_CONFIG)` (`apps/api/test/test-config.ts`, outside the build and coverage), so they never depend on the shell's env.
2. **Domain** (`checkout/domain`): `CheckoutSettings`, `ProviderCheckout` (public key, card token URL and both documents), `Acceptance` (`{ token, url }` for each document), and `CheckoutError` with kind `provider_unavailable`.
3. **Application** (`checkout/application`):
   - The `PaymentsProvider` port, with `getCheckout(): ResultAsync<ProviderCheckout, CheckoutError>`. Only the adapter knows the provider's URLs.
   - The `GetCheckoutSettings` use case, which adds the configured fees to the provider's checkout.
4. **Infrastructure** (`checkout/infrastructure`): `HttpPaymentsProvider`.
   - Calls `GET {API_URL}/merchants/{publicKey}` with `AbortSignal.timeout(5000)`, and builds the card token URL (`{API_URL}/tokens/cards`).
   - Maps `data.presigned_acceptance` and `data.presigned_personal_data_auth` (`acceptance_token`, `permalink`). Only non-empty tokens and `https` links pass, since the page shows them as links.
   - A non-2xx response, a timeout or a malformed body becomes `provider_unavailable`. `toHttpException` logs the cause.
5. **Interface** (`checkout/interface`):
   - `CheckoutController`: `GET checkout/settings`.
   - Response DTOs with `@ApiProperty`, and a documented `503`. `ErrorResponseDto` moves to `shared/`, since every module documents errors with it.
   - `toHttpException` and `respond` widen to `DomainError`, a union of the modules' errors. `provider_unavailable` maps to `503` "The payments provider is not responding. Try again in a moment."
6. `.env.example` gets the four variables with placeholders (`https://<sandbox-api-host>/v1`, `pub_test_<key>`, `300000`, `1200000`).
7. **Tests:**
   - Config validation, including each missing or invalid variable.
   - The use case on both tracks.
   - The adapter with `fetch` mocked: mapping, `500`, timeout, malformed body.
   - HTTP tests: the `200` shape and the `503`.
8. **Manual check:** against the sandbox, `GET /api/v1/checkout/settings` returns both real documents.

Done when: AC-01 and the settings half of AC-04 pass, and API coverage stays at 80% or more.
Commit: `feat(api): add checkout settings with the provider's terms`

## Phase 2: Customers API

Goal: the delivery step can save who is buying.

1. **Domain** (`customers/domain`):
   - `Customer` (`id`, `fullName`, `email`, `phone`) and the email normalizer (trim, lowercase).
   - `CustomerError` with kind `customers_unavailable`. Not `repository_failure`: the products module already uses that kind, and the shared mapper picks the message by kind.
2. **Application** (`customers/application`):
   - The `CustomerRepository` port: `findByEmail(email)` and `save(customer)`.
   - `UpsertCustomer`: normalize → find → create with `crypto.randomUUID()` or update name and phone → save. It returns `{ customer, created }`.
3. **Infrastructure:** `InMemoryCustomerRepository`, a `Map` keyed by email. It starts empty.
4. **Interface:**
   - `CustomersController`: `POST customers`.
   - `CreateCustomerDto`:
     - `fullName`: trimmed, 3–80 characters.
     - `email`: trimmed, `IsEmail`, at most 254 characters.
     - `phone`: `Matches(/^3\d{9}$/)`.
   - The response DTO is `Customer`. The status is `201` or `200` from `created` (`@Res({ passthrough: true })`), and both are documented in Swagger with the `400` and `503`. The `400` uses a new shared `ValidationErrorResponseDto`, since `ValidationPipe` sends one message per problem as an array.
5. **Tests:**
   - The use case: new customer, existing customer (different case), repository failure.
   - The adapter.
   - HTTP: `201`, `200` with the same id, each `400` case from AC-03 (including an unknown field), and the `503` with the repository failing.

Done when: AC-02, AC-03 and AC-04 pass, and API coverage stays at 80% or more.
Commit: `feat(api): add customers endpoint with upsert by email`

## Phase 3: Design mockups

Goal: the user chooses how the new screens look before they're built, as the design skill requires.

1. `docs/design/mockups-round-3.html`, made with the `frontend-design` and `sampler-design` skills. It shows iPhone SE frames with real shop data, plus the error and saved-card states:
   - 3 options for the modal, each showing the card step (with a brand logo) and the delivery step.
   - 3 options for the summary backdrop.
2. The user picks one of each, or a mix.
3. The choice goes into the `sampler-design` skill, with the new components: the dialog sheet, the step heading, field groups, the select, checkboxes, the summary rows, the backdrop's two layers and the brand logos.

Commit: `docs(design): add checkout modal and summary mockups`

## Phase 4: Checkout state and progress

Goal: the checkout knows its step and survives a refresh, before any screen is built on it.

1. **`checkoutSlice`:** `step`, `intent`, `card`, `delivery` and `customerId`, as in the spec.
   - `started` now also opens the card step, so spec 001's AC-11 still holds.
   - New actions: `cardSaved` (also moves to delivery), `cardCleared`, `deliverySaved({ delivery, customerId })`, `backToCard`, `backToDelivery`, `closed` (back to the initial state) and `paymentRequested({ acceptanceToken, personalDataToken })`, a plain `createAction` with no state change in this spec.
   - A step move is ignored when the data it needs is missing (no product, or no card before delivery), so a stray dispatch can't open a screen with nothing to show.
2. **`features/checkout/progress.ts`:**
   - `saveProgress(storage, checkout, now)` writes `{ version: 1, savedAt, checkout }` under `yuno:checkout`, and removes the key when the step is `product`.
   - `loadProgress(storage, now)` returns the saved checkout only if it parses, has version 1, is younger than 30 minutes (and not from the future) and has a known step with everything the earlier steps collected. Otherwise it removes the key and returns nothing.
   - A browser that refuses storage (full, or blocked) never breaks the checkout: it just isn't saved.
3. **Store:**
   - `createStore(checkout?)` takes the restored checkout slice; `main.tsx` passes `loadProgress(localStorage, Date.now())`. The `store` singleton goes: `main.tsx` creates the one store.
   - `saveProgressOnChange(store, storage)` subscribes and calls `saveProgress` whenever `state.checkout` changes. The slice is the whitelist: nothing else from the store is saved.
4. **`checkoutApi`** (RTK Query, on the existing base API): the `getCheckoutSettings` query and the `saveCustomer` mutation. Neither ever carries card data.
5. **Tests:**
   - Every reducer transition.
   - Save and load: fresh, expired, wrong version, bad JSON, unknown step.
   - The subscriber writes on change and clears on `closed`.

Done when: dispatching the actions in DevTools moves the step, and a refresh restores the slice (AC-13 and AC-14 at the state level; the screens come next).
Commit: `feat(web): add checkout state and progress saved across refresh`

## Phase 5: Modal and card step

Goal: "Pay with credit card" opens the modal, and a valid card leaves as a token.

1. **`CheckoutModal`:**
   - A native `<dialog>`, opened with `showModal()` while the step is `card` or `delivery`.
   - Its `cancel` event (Esc) and "Close checkout" dispatch `closed`, then focus "Pay with credit card".
   - It shows the product and quantity, the step heading, and the settings' loading and error states (with "Try again").
   - Styled per the chosen mockup: a sheet on phones, centered from 720px, a slide-up that reduced motion turns off.
   - jsdom has no `showModal()`, so `jest.setup.ts` stubs `showModal` and `close` to toggle `open`.
2. **`features/checkout/card.ts`**, plain functions:
   - `detectBrand`, `luhnValid`, `formatCardNumber` (groups of 4) and `formatExpiry` (adds the `/`).
   - `validateCard(fields, today)`, which returns a message per invalid field, worded as in the spec.
3. **`CardStep`:**
   - The fields live in local `useState` only.
   - VISA and Mastercard logos are inline SVG inside the number field.
   - Fields are checked on blur and on Continue, and Continue moves focus to the first invalid field.
   - `aria-invalid`, `aria-describedby`, `inputmode` and `cc-*` `autocomplete` are set.
4. **`tokenizeCard(settings, fields)`:**
   - A plain `fetch` POST to `cardTokensUrl` with `Authorization: Bearer {publicKey}` and `{ number, cvc, exp_month, exp_year, card_holder }`.
   - Maps the response to `{ token, brand, lastFour }`, which is dispatched as `cardSaved`.
   - A rejection or a network failure shows the spec's two messages and keeps the typed values.
   - The first call with the provider's published test card (4242 4242 4242 4242) confirms the response fields, and the mapper's test uses that shape.
5. **Saved card:** when `card` is set, the step shows "VISA ending in 4242", "Use a different card" (`cardCleared`) and "Continue to delivery".
6. **Tests:**
   - The validators, table-driven: every AC-07 case plus valid cards of both brands.
   - The logo switching.
   - Errors and focus on Continue.
   - Tokenization with `fetch` mocked: OK, rejected, offline.
   - The saved-card view.
   - Close and Esc clear the progress.

Done when: AC-05 to AC-08 and AC-16 pass in the browser.
Commit: `feat(web): add checkout modal with card validation and tokenization`

What changed while building it:

- **Where it lives:** `CheckoutModal` sits in `App`, next to the product page, and finds the Pay button by `PAY_BUTTON_ID` to give it focus back. It opens once the product is known, and closes restored progress whose product is no longer in the catalog.
- **Closing:** Esc (the dialog's `cancel` event) and "Close checkout" close the checkout right away. The dialog's `close` event is only a fallback for when the browser closes it by itself: a browser may deliver it late, and in a hidden browser pane it never came.
- **Shared pieces for Phase 6:** `Step` (heading focused when the step appears, fields scroll, footer pinned), `TextField` (label, message tied with `aria-describedby`, invalid state) and `BrandLogo`. The delivery step is a heading only until Phase 6.
- **Validation:** a field is checked when it loses focus only if something was typed, and a shown message goes away as soon as the field is fixed. Continue focuses the first field marked invalid.
- **The sandbox:**
  - It tokenizes only its VISA test card (4242 4242 4242 4242). It turns Mastercard test numbers away, so Mastercard is covered by the unit tests and the logo, not by a live token.
  - It doesn't check the expiry date: an expired card still gets a token, so the form's own check is the only one.
  - It answers `201` with `data.id`, `data.brand` and `data.last_four`, which is what `tokenizeCard` maps. Its errors are `422` with `error.messages`.
  - One request took 5 seconds, so the token request gives up after 15 seconds and says the provider couldn't be reached.

## Phase 6: Delivery step

Goal: valid delivery details save the customer and reach the summary.

1. **`features/checkout/delivery.ts`:**
   - `DEPARTMENTS`: Colombia's 32 departments plus Bogotá D.C., in alphabetical order.
   - `validateDelivery(fields)`, with the spec's rules. Mobile spaces are stripped before checking and sending.
2. **`DeliveryStep`:**
   - Fields with the spec's `autocomplete` values, prefilled from `delivery` on restore.
   - Continue: validate → `saveCustomer({ fullName, email, phone })` → `deliverySaved`.
   - The "1 Card" step label, a button once the card step is done (`backToCard`).
   - The busy label "Saving your details…". An API failure shows "We couldn't save your details. Try again."
3. **Tests:**
   - The validators and the department count.
   - A request body with exactly name, email and mobile.
   - Prefill on restore, the API failure and Back.

Done when: AC-09 and AC-10 pass in the browser.
Commit: `feat(web): add delivery step and save the customer`

What changed while building it:

- **Shared with the card step:** `useFieldChecks` holds a form's fields and messages (check on blur once something is typed, clear a message as soon as the field is fixed, check all and focus the first invalid field on Continue). The card step now uses it too. `Step` shows the failure alert, `FieldPair` lays out city and department like expiry and CVC, and `SelectField` is the department list with a stitched chevron.
- **What's sent and saved:** `cleanDelivery` trims every field and takes the spaces out of the mobile number, so the API, the saved progress and the summary all get the same values.
- **The "1 Card" label** already went back to the card in Phase 5, so this phase adds nothing to it.
- **Narrow phones:** at 320px the department column is about 100px wide, so a long name like "San Andrés y Providencia" shows cut off once chosen. The open list shows every name in full.

## Phase 7: Summary backdrop

Goal: the customer sees what they'll pay and accepts the terms.

1. **`orderAmounts(priceInCents, quantity, settings)`:** returns product amount, base fee, delivery fee and total, in integer cents.
2. **`SummaryBackdrop`**, per the chosen mockup:
   - A back layer with the order's context, and a front layer that slides up.
   - Amount rows in COP, the card ("VISA ending in 4242") and the delivery address.
   - Two required checkboxes with links to the documents (new tab, `rel="noopener noreferrer"`). Their ticks live in local state only.
   - "Pay $ …": with a box unticked it shows "Accept both documents to pay." and focuses the first unticked box; with both ticked it dispatches `paymentRequested` with both tokens.
   - "Back" (`backToDelivery`) and "Close checkout".
3. **Restore:** with step `summary`, settings and products are fetched again. If the saved product no longer exists, the checkout closes.
4. **The card-data leak test:**
   - It runs the whole flow on `App` with `fetch` mocked and `store.dispatch` spied on.
   - Then it asserts that the card number and CVC appear in no dispatched action, in no `JSON.stringify(store.getState())`, in no `localStorage` value, and in no request whose URL starts with `/api`.
5. **Tests:**
   - The amounts.
   - The unticked error.
   - The dispatch with both tokens.
   - Back, Close, and a restore on the summary.

Done when: AC-11, AC-12 and AC-15 pass in the browser.
Commit: `feat(web): add order summary backdrop with terms and pay`

What changed while building it:

- **Same dialog:** the summary opens inside the checkout's `<dialog>`, in place of the sheet. It keeps the scrim, Esc, the focus trap, the page scroll lock and Close behaving like the two steps.
- **Focus without scrolling:** the summary focuses its "Order summary" heading with `preventScroll`. Without it, the focus came while the front layer was still sliding up, and the browser scrolled the screen to the bottom, hiding the hoop and the tag.
- **The hoop:** a `summary` size (132px) reuses the featured photos, since 236px covers its 116px photo at 2x. No new image sizes are built.
- **The leak test** also checks that it read real data (the customer's email in our API's requests, the token in the store), so it can't pass without looking. It runs through the summary to Pay.
- **Global reset:** `dl` and `dd` lose the browser's default margins, which had pushed every amount 40px to the right.

## Phase 8: Documentation

1. **`README.md`:**
   - Setup now needs `apps/api/.env` with the provider's sandbox URL and public key (from the brief; placeholders only in the repo).
   - The two new endpoints, the `Customer` and `CheckoutSettings` models, and a short description of the checkout flow.
   - The coverage table from the final run.
2. **`docs/DECISIONS.md`:**
   - Checkout settings come from the API.
   - Card fields never enter Redux.
   - The "Progress on refresh" row now names the `checkout` slice as the whitelist and `yuno:checkout` as the key.
   - Terms consent isn't saved.
3. **`docs/ROADMAP.md`:** spec 2 lists the settings endpoint.
4. `SPEC.md` and this plan in line with what was built. Any scope change goes through a `CLARIFICATION_XX.md`.

Commit: `docs: document checkout settings, customers and the checkout flow`

## Phase 9: Quality gates

Final pass of the checks every phase already ran:

1. `npm run lint` is clean, `npm test` passes at 80% or more on both apps, and `npm run build` passes.
2. `npm audit --audit-level=high` reports nothing.
3. The naming check from the `provider-naming` skill finds nothing, and the local-only rule checks pass.
4. An agent walks the flow in the browser at 320 and 375px and with the keyboard only, before the user's acceptance pass.
5. Lighthouse (mobile) on the product page stays at performance 90 or more, with CLS below 0.1.
6. CI is green on the PR.

## Phase 10: Manual acceptance

Done by the user only; no agent runs this phase. The user checks AC-01 to AC-18 from the spec in the checklist. When the last item is checked and everything is committed, the spec's status becomes `Done`.
