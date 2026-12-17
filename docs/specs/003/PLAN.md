# Plan 003: Payment & fulfillment

| Spec | Checklist | Branch |
| --- | --- | --- |
| [SPEC.md](SPEC.md) | [CHECKLIST.md](CHECKLIST.md) | `feature/003-payment-and-fulfillment` |

## Context

Spec 002 ends at the summary, where Pay only records the intent. This plan makes it charge:
- **API:** the provider's charge and lookup, stock reserve and release, the `deliveries` resource, and the `transactions` resource that ties them together and settles each payment once.
- **Web:** the `payment` step that places the order with an idempotency key, then the status screen that checks the transaction and shows the result.

Each phase leaves the repo runnable and tested, and ends with a commit the user makes.

No new dependencies are expected. Everything uses what's installed (`class-validator`, `class-transformer`, `neverthrow`, RTK Query, Nest's `ParseUUIDPipe`) or the platform (`node:crypto` for the signature and random references, `crypto.randomUUID` in the browser, `AbortSignal.timeout`).

| Phase | Delivers | Acceptance criteria |
| --- | --- | --- |
| 0. Prerequisites | Branch, spec committed, provider secrets in the local `.env` | — |
| 1. Provider charge | Config for the secrets; the adapter charges and finds transactions | AC-12 (adapter part) |
| 2. Stock, customers and deliveries | Reserve and release, customer lookup, `GET /deliveries/:id` | AC-04 (deliveries part) |
| 3. Transactions API | `POST /transactions`, `GET /transactions/:id`, settling once | AC-04 to AC-07, AC-11 to AC-13 |
| 4. Design mockups | 3 options for the status screen; the user picks | — |
| 5. Web: placing the order | The `payment` step, idempotency key, refresh rules | AC-08, AC-09 (order part) |
| 6. Web: status screen | Checking, the four states, "Try another card", "Back to the shop" | AC-01 to AC-03, AC-09, AC-10, AC-14 |
| 7. Documentation | README, decisions, roadmap, spec and plan up to date | — |
| 8. Quality gates | Lint, coverage, build, audit, naming, secrets, responsive and keyboard checks | AC-14, AC-15 |
| 9. Manual acceptance | The user verifies every criterion | AC-01 to AC-15 |

Documentation and quality gates also run at the end of every phase; phases 7 and 8 hold their final pass.

## Phase 0: Prerequisites

1. The user creates `feature/003-payment-and-fulfillment` from `main` and commits the spec, plan and checklist.
2. `apps/api/.env` gets `PAYMENTS_PROVIDER_PRIVATE_KEY` and `PAYMENTS_PROVIDER_INTEGRITY_SECRET` from the brief. An agent may write them after `git check-ignore` confirms the file is ignored. The real values never go anywhere else.

## Phase 1: Provider charge

Goal: the API can charge a card token and read a charge back, before anything uses it.

1. **Config** (`src/config.ts`): `loadConfig` also reads `PAYMENTS_PROVIDER_PRIVATE_KEY` (must start with `prv_`) and `PAYMENTS_PROVIDER_INTEGRITY_SECRET` (not empty), into `paymentsProvider.privateKey` and `paymentsProvider.integritySecret`. `TEST_CONFIG` gets fake values; `.env.example` gets placeholders (`prv_test_<key>`, `test_integrity_<secret>`).
2. **Domain** (`checkout/domain`):
   - `ProviderCharge`: reference, amount in cents, currency, customer email, card token, both acceptance tokens.
   - `ProviderTransaction`: `{ id, reference, status }`, the status being one of the spec's five.
   - `CheckoutError` gains the kind `charge_refused` (the provider answered `4xx`, so no charge exists). `provider_unavailable` keeps meaning "no answer we can trust": `5xx`, timeout, network error or a malformed body.
3. **Port** (`checkout/application/payments-provider.ts`): `charge(charge): ResultAsync<ProviderTransaction, CheckoutError>` and `findTransaction({ id } | { reference }): ResultAsync<ProviderTransaction | undefined, CheckoutError>`.
4. **Adapter** (`HttpPaymentsProvider`):
   - `charge`: `POST {API_URL}/transactions` with `Authorization: Bearer <private key>`, `AbortSignal.timeout(15_000)`, `installments: 1`, and the signature `sha256(reference + amountInCents + currency + integritySecret)` in hex from `node:crypto`.
   - `findTransaction`: `GET {API_URL}/transactions/{id}`, or `GET {API_URL}/transactions?reference=…`, with the private key and a 5-second timeout. An empty result is `undefined`.
   - Errors carry a cause the adapter writes itself (the HTTP status and the provider's error type), never the request, so the private key can't reach a log line.
5. `CheckoutModule` exports `PAYMENTS_PROVIDER`. `GetCheckoutSettings` depends only on `Pick<PaymentsProvider, 'getCheckout'>`, so its tests' fakes don't grow with the port.
6. `toHttpException` maps `charge_refused` to `502` "The payments provider refused the payment." and logs the cause. Phase 3 settles a refused charge as `ERROR`, so it shouldn't reach a client, but the shared mapper covers every kind.
7. All three calls share one `send` helper (status and JSON body, or `provider_unavailable` on no answer).
8. **Tests:**
   - Config: each new variable missing or invalid.
   - Adapter with `fetch` mocked: the charge body, the signature against a fixed example, the header and timeout; `201`, `422`, `401`, `500`, timeout and malformed bodies; lookup by id and by reference (found, empty); an unknown status is malformed; no logged cause contains the private key.
9. **Manual check:** a scratch script outside the repo uses the built adapter to charge 4242 4242 4242 4242 in the sandbox and find it by reference.

Done when: API coverage stays at 80% or more.
Commit: `feat(api): charge and look up payments with the provider`

## Phase 2: Stock, customers and deliveries

Goal: the pieces a transaction needs exist and are tested on their own.

1. **Products:**
   - `ProductError` gains `insufficient_stock` (`productId`, `available`), which `toHttpException` maps to `409` "There aren't enough units of this product left." Reserving or releasing an unknown product fails with `not_found`.
   - `ProductRepository` gains `reserve(id, quantity): ResultAsync<Product, ProductError>` (fails with `insufficient_stock` unless `stock >= quantity`) and `release(id, quantity)`.
   - `InMemoryProductRepository` keeps its own copies of the seed in a `Map`, and checks and writes in one synchronous step.
   - `ProductsModule` builds the repository with `useFactory`, so every app instance (and every HTTP test) starts from the seed instead of sharing one mutated copy, and exports `PRODUCT_REPOSITORY`.
2. **Customers:** `CustomerRepository.findById(id)`; the in-memory adapter adds an id index. `CustomersModule` exports `CUSTOMER_REPOSITORY`.
3. **Deliveries** (new module, `deliveries/`), built like the others:
   - Domain: `Delivery` as in the spec; `DeliveryError` with `delivery_not_found` and `deliveries_unavailable`.
   - Application: the `DeliveryRepository` port (`save`, `findById`) and `GetDelivery`.
   - Infrastructure: `InMemoryDeliveryRepository`.
   - Interface: `GET deliveries/:id` with `ParseUUIDPipe({ version: '4' })`, `DeliveryDto`, Swagger `400`, `404`, `503`.
   - `toHttpException`: `delivery_not_found` → `404` "No delivery has the id …"; `deliveries_unavailable` → `503`.
   - The module exports `DELIVERY_REPOSITORY`.
4. **Tests:** reserve with enough, exactly enough and too little stock, and an unknown product; release; a fresh seed per app; `findById`; `GetDelivery` on both tracks; HTTP `200` (with a delivery saved in the test), `400`, `404` and `503`. The sample delivery lives in `apps/api/test/fixtures.ts`, outside the build and coverage, so specs can share it without importing each other.

Done when: `GET /api/v1/deliveries/:id` returns `404` for an unknown UUID and `400` for `abc`, and API coverage stays at 80% or more.
Commit: `feat(api): reserve stock and add the deliveries resource`

## Phase 3: Transactions API

Goal: a full payment works through the API alone (Swagger or curl).

1. **Domain** (`transactions/domain`):
   - `Transaction` (the spec's response plus `idempotencyKey`, `providerTransactionId` and `shippingAddress`), `TransactionStatus`, `ShippingAddress`.
   - `orderAmounts(price, quantity, fees)`, all in integer cents.
   - `newReference()`: `YUNO-` plus 8 characters of Crockford base32 from `crypto.getRandomValues`.
   - `DEPARTMENTS`, the web app's 33 entries copied (a test checks the count and that Bogotá D.C. is there).
   - `TransactionError` kinds: `unknown_product`, `unknown_customer`, `idempotency_conflict`, `transaction_not_found`, `transactions_unavailable`. Not enough stock reuses the products module's `insufficient_stock`.
2. **Application** (`transactions/application`):
   - The `TransactionRepository` port: `save`, `findById`, `findByIdempotencyKey`, `setProviderTransactionId(id, providerId)`, and `settle(id, status, deliveryId)`, which applies only while the stored status is `PENDING` and returns the settled transaction, or `undefined` if another call settled it first. `setProviderTransactionId` writes only that field: a repeat of the same key can read and settle the order while its charge is still in flight, and saving the whole transaction afterwards would put it back to `PENDING`.
   - `SettleTransaction`, shared by both use cases: settles once and lets only the winner run the side effects.
   - `CreateTransaction`: the spec's six steps as one `neverthrow` chain. A failed save releases the stock it reserved. `charge_refused` settles `ERROR` and releases the stock; `provider_unavailable` leaves the transaction `PENDING` without a provider id. A `2xx` whose status is already final settles straight away.
   - `GetTransaction`: the spec's settling rules. On `APPROVED` it generates the delivery id first, settles with it, and only the winner saves the delivery; on `DECLINED`, `VOIDED` or `ERROR` the winner releases the stock. A provider that doesn't answer returns the stored transaction. "Older than 1 minute" reads `Date.now()`, which tests replace with a spy.
3. **Infrastructure:** `InMemoryTransactionRepository`, two `Map`s (by id and by idempotency key); `settle` checks and writes in one synchronous step.
4. **Interface** (`transactions/interface`):
   - `POST transactions`: the `Idempotency-Key` header through `ParseUUIDPipe({ version: '4' })` (a missing header fails it too), read with a small custom parameter decorator because Nest's `@Headers` takes no pipes; `201` or `200` set the way `CustomersController` does; `CreateTransactionDto` with a nested `ShippingAddressDto` (`@ValidateNested`, `@Type`, `@IsIn(DEPARTMENTS)`).
   - `GET transactions/:id` with `ParseUUIDPipe({ version: '4' })`.
   - `TransactionDto` and `AmountsDto`; Swagger `@ApiHeader` and every error response.
   - `toHttpException`: `unknown_product` and `unknown_customer` → `422`; `idempotency_conflict` → `422` "This Idempotency-Key was already used for a different order."; `transaction_not_found` → `404`; `transactions_unavailable` → `503` "Orders are unavailable right now. Try again in a moment."
   - Known gap, marked `shortcut:` in the code: two requests with the same new key at the same instant can both place the order. The web app sends one request per Pay, and spec 004's conditional put on the key closes it.
5. `TransactionsModule` imports the products, customers, checkout and deliveries modules; `AppModule` registers it.
6. **Tests:** every step of both use cases on both tracks with fakes (the spec's Testing list); the repository's `settle` once; HTTP `201`, `200`, `400` for each AC-07 case, `404`, `409`, `422`.
7. **Manual check** with curl against the sandbox: 4242 settles `APPROVED` with a delivery, 4111 settles `DECLINED` with the stock back, `409`, the idempotent repeat, and a wrong private key settling `ERROR`.

Done when: AC-04 to AC-07 and AC-11 to AC-13 pass through the API, and API coverage stays at 80% or more.
Commit: `feat(api): add transactions with stock reservation and settlement`

## Phase 4: Design mockups

Goal: the user chooses the status screen before it's built, as the design skill requires.

1. `docs/design/mockups-round-4.html`, made with the `frontend-design` and `sampler-design` skills, with iPhone SE frames and real shop data: 3 options, each showing waiting, approved, declined and still processing.
2. The user picks one, or a mix.
3. The choice goes into the `sampler-design` skill, with the new pieces: the status layout, the stitched check and X and how they draw, the order number, and the button pairs.

Chosen: option B, the receipt tag. Every option also offers "Back to the shop" on "still processing", so a payment that never settles has a way out; the spec gets that in Phase 7.

Commit: `docs(design): add payment status mockups`

## Phase 5: Web: placing the order

Goal: Pay places exactly one order, even across double clicks and refreshes.

1. **`checkoutSlice`:**
   - The `payment` step and `payment: { idempotencyKey, transactionId } | null`.
   - `paymentStarted({ idempotencyKey })` replaces spec 002's `paymentRequested`: it needs the card, delivery and customer, and moves to `payment`.
   - `orderPlaced({ transactionId })`, `paymentApproved()` (drops the card token), `anotherCardChosen()` (back to the card step with no card and no payment, keeping the product, delivery and customer). `closed` stays "Back to the shop".
2. **API layer:**
   - The base API declares the tags `Products` and `CheckoutSettings`; `getProducts` and `getCheckoutSettings` provide them, so a payment can ask for fresh stock and fresh acceptance tokens.
   - `transactionsApi`: the `createTransaction` mutation (sends `Idempotency-Key`) and the `getTransaction` query. The body carries the card token, never card data.
3. **Summary:** Pay dispatches `paymentStarted` with `crypto.randomUUID()`; the existing guard keeps a second press from doing anything.
4. **Placing the order:** on the `payment` step without a transaction id, the step sends `createTransaction` once (guarded against React's double effects), with the current settings' acceptance tokens. Success dispatches `orderPlaced`. When the order isn't placed, the step says why (one line added to the spec's web section in Phase 7):
   - `409`: "There aren't enough units of this product left." with "Back to the shop".
   - Network error or `503`: "We couldn't place your order. Try again." with "Try again", which resends the same key.
   - Anything else: "We couldn't place your order." with "Back to the shop".
5. **Progress:**
   - `VERSION` goes to 2, so progress saved by spec 002's shape is discarded.
   - The `payment` step is complete with an intent, delivery, customer and idempotency key; the card is optional once approved.
   - `CheckoutModal`'s restore check (product gone or stock below the quantity) applies only before the `payment` step.
6. **Tests:** the new reducers and their guards; one `createTransaction` per key, including under double effects and after a restore; the error messages; progress version 2 and the `payment` step's completeness; the restore check skipping `payment`.

Done when: AC-08 passes and a refresh before the reply resends the same key (Network tab), and web coverage stays at 80% or more.

As built, beyond the steps above:
- `PaymentStep` shows "Paying…" for now (Phase 6 adds the hoop and the receipt tag). When the order isn't placed its heading reads "Order not placed".
- "Try again" covers any `5xx` and network errors or timeouts, not only `503`: sending the same key again is always safe. If the provider settings fail before a restored order is sent, it says "We couldn't reach the payments provider. Try again."
- "Back to the shop" is built here, since `409` needs it: `closed`, `Products` invalidated, focus on the featured product's heading (`PRODUCT_HEADING_ID`). Phase 6 reuses it.
- On the `payment` step only the stock comparison is skipped; a product that is gone still closes the checkout.
- Esc does nothing on the `payment` step, and if the browser closes the dialog anyway (Chrome does on a second Esc), it opens again.
- `backToCard`, `backToDelivery` and `cardCleared` are ignored while paying, so only "Try another card" leaves a payment.

Commit: `feat(web): place the order with an idempotency key`

## Phase 6: Web: status screen

Goal: the customer sees the result and gets back to the shop with fresh stock.

1. **`PaymentStatus`** in the checkout dialog, with the chosen design:
   - Waiting ("Paying $ …"), approved, declined (`DECLINED` or `VOIDED`), error (`ERROR`) and still processing.
   - `useGetTransactionQuery(id, { pollingInterval })` every 2 s while pending; it stops at a final status, and after 60 s pending it shows "still processing". "Check again" starts another 60 s.
   - The order number, product and quantity, total and address (approved); what happened and that no money was taken (declined, error).
2. **Accessibility:** the result's heading takes focus; the state sits in a polite live region; no Close button while waiting, and the dialog's `cancel` event is prevented then, so Esc does nothing; no timers move the customer on.
3. **Actions:**
   - Approved dispatches `paymentApproved` once.
   - "Try another card" dispatches `anotherCardChosen` and invalidates `CheckoutSettings`.
   - "Back to the shop" dispatches `closed`, invalidates `Products`, and moves focus to the featured product's heading (a new id next to `PAY_BUTTON_ID`).
4. **Stitched check and X:** inline SVG strokes that draw once with `stroke-dashoffset` (`--dur-base`); reduced motion shows them drawn.
5. **Tests:** each state from a mocked `getTransaction`; polling stops at a final status and gives up after 60 s (fake timers); "Check again"; the three actions; focus; the no-card-data check from spec 002 extended to the transaction request.
6. **Known gap to handle:** after a refresh while an order is pending, the product list holds the reserved stock. If that payment then fails, "Try another card" returns to the card step, where the restore check can close the checkout when the quantity is more than what's left. Fetch the products again on "Try another card", and skip the check while they load.
7. **Browser check** against the sandbox at 375px: 4242 approved and the stock lower after "Back to the shop"; 4111 declined, then "Try another card" and 4242 approved; a refresh while paying and on the result; 320px; keyboard only.

Done when: AC-01 to AC-03, AC-09, AC-10 and AC-14 pass in the browser, and web coverage stays at 80% or more.

As built, beyond the steps above:
- The status lives in `PaymentStep` (no separate `PaymentStatus`), which already places the order. The hoop gained a 104px `status` size.
- Checking uses an interval that calls `refetch` every 2 s and counts the checks, instead of `pollingInterval`: the 30 hem stitches need the count, and 30 checks are the 60-second limit.
- Until a status check answers, the screen shows the order request's own reply. Without it, the order number was missing when every check failed (AC-10), found in the browser.
- Placing an order invalidates `CheckoutSettings`: each acceptance token works for one charge. Found in the browser: a second purchase in the same visit reused spent tokens, and the provider refused it (`422`), so it showed "Payment not processed".
- "Try another card" invalidates both `Products` and `CheckoutSettings`; the restore check waits while the products load.
- "Back to the shop" is the primary button when approved and the secondary one otherwise.

Commit: `feat(web): add the payment status screen`

## Phase 7: Documentation

1. **`README.md`:**
   - Setup adds the private key and integrity secret to `apps/api/.env` (placeholders only in the repo).
   - The three new endpoints, the `Transaction` and `Delivery` models, the data model so far (products, customers, transactions, deliveries), and the payment flow.
   - The two sandbox cards for trying it, and the coverage table from the final run.
2. **`docs/DECISIONS.md`:**
   - A row for idempotency (required key, the order number as the provider's reference).
   - "Payment status": the 15-second charge timeout, the lookup by reference, settling once with a conditional write.
   - "Progress on refresh": version 2 with the payment's key and transaction id; the result kept until the customer leaves it.
3. **`docs/ROADMAP.md`:** spec 3 in line with what was built.
4. `SPEC.md` (including the order-not-placed messages from Phase 5) and this plan in line with what was built. Any scope change goes through a `CLARIFICATION_XX.md`.

Commit: `docs: document transactions, deliveries and the payment flow`

## Phase 8: Quality gates

Final pass of the checks every phase already ran:

1. `npm run lint` is clean, `npm test` passes at 80% or more on both apps, and `npm run build` passes.
2. `npm audit --audit-level=high` reports nothing.
3. The naming check from the `provider-naming` skill finds nothing, and the local-only rule checks pass.
4. The private key and integrity secret values appear nowhere in `apps/web/dist`, in API responses or in the API's log output from a full payment (AC-12).
5. An agent walks the payment flow in the browser at 320 and 375px and with the keyboard only, before the user's acceptance pass.
6. Lighthouse (mobile) on the product page stays at performance 90 or more, with CLS below 0.1.
7. CI is green on the PR.

## Phase 9: Manual acceptance

Done by the user only; no agent runs this phase. The user checks AC-01 to AC-15 from the spec in the checklist. When the last item is checked and everything is committed, the spec's status becomes `Done`.
