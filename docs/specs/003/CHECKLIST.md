# Checklist 003: Payment & fulfillment

| Spec | Plan | Branch |
| --- | --- | --- |
| [SPEC.md](SPEC.md) | [PLAN.md](PLAN.md) | `feature/003-payment-and-fulfillment` |

Checking the first item moves the spec to `In progress`. When the last item is checked and everything is committed, the spec becomes `Done`. Agents check items as they finish them; only the user checks Phase 9.

## Phase 0: Prerequisites

- [x] User creates `feature/003-payment-and-fulfillment` from `main` and commits the spec, plan and checklist
- [x] `apps/api/.env` with the private key and integrity secret; `git check-ignore` confirms it's ignored

## Phase 1: Provider charge

- [x] `config.ts` validates `PAYMENTS_PROVIDER_PRIVATE_KEY` (`prv_…`) and `PAYMENTS_PROVIDER_INTEGRITY_SECRET`; `TEST_CONFIG` and `.env.example` updated
- [x] Domain: `ProviderCharge`, `ProviderTransaction`; `CheckoutError` gains `charge_refused`
- [x] Port: `charge` and `findTransaction` (by id or reference)
- [x] Adapter: charge with the private key, signature and 15-second timeout; lookup with a 5-second timeout; causes never carry the key
- [x] `CheckoutModule` exports `PAYMENTS_PROVIDER`
- [x] Tests: config, charge body and signature, `201`/`422`/`401`/`500`/timeout/malformed, lookup found and empty, key absent from causes
- [x] Scratch script charges 4242 in the sandbox through the adapter and finds it by reference
- [x] API coverage at 80% or more (92 tests, 100% on all four metrics)
- [x] User commits: `feat(api): charge and look up payments with the provider`

## Phase 2: Stock, customers and deliveries

- [x] Products: `insufficient_stock`; `reserve` and `release` in the port and the in-memory adapter; fresh seed per app; `PRODUCT_REPOSITORY` exported
- [x] Customers: `findById`; `CUSTOMER_REPOSITORY` exported
- [x] Deliveries module: domain, `DeliveryRepository` port, `GetDelivery`, in-memory adapter, `GET /api/v1/deliveries/:id`, DTO, Swagger; `toHttpException` handles its errors
- [x] Tests: reserve and release cases, fresh seed per app, `findById`, `GetDelivery` on both tracks, HTTP `200`/`400`/`404`/`503`
- [x] API coverage at 80% or more (111 tests, 100% on all four metrics)
- [x] User commits: `feat(api): reserve stock and add the deliveries resource`

## Phase 3: Transactions API

- [x] Domain: `Transaction`, statuses, shipping address, `orderAmounts`, `newReference`, `DEPARTMENTS`, `TransactionError`
- [x] Application: `TransactionRepository` port with `settle` on `PENDING` only and `setProviderTransactionId`; `SettleTransaction`; `CreateTransaction` and `GetTransaction` as `ResultAsync` chains
- [x] Infrastructure: `InMemoryTransactionRepository`
- [x] Interface: `POST /api/v1/transactions` (`Idempotency-Key`, `201`/`200`), `GET /api/v1/transactions/:id`, DTOs, Swagger header and errors; `toHttpException` handles the new kinds
- [x] `TransactionsModule` registered in `AppModule`
- [x] Tests: both use cases on both tracks, `settle` once, HTTP `201`/`200`/`400`/`404`/`409`/`422`
- [x] curl against the sandbox: approved with a delivery, declined with stock back, `409`, idempotent repeat, wrong private key settles `ERROR`
- [x] API coverage at 80% or more (152 tests; 99.8% statements, 97.6% branches)
- [x] User commits: `feat(api): add transactions with stock reservation and settlement`

## Phase 4: Design mockups

- [x] `docs/design/mockups-round-4.html`: 3 options, each with waiting, approved, declined and still processing
- [x] User picks a status screen
- [x] Choice and new pieces recorded in the `sampler-design` skill
- [x] User commits: `docs(design): add payment status mockups`

## Phase 5: Web: placing the order

- [x] `checkoutSlice`: `payment` step and state; `paymentStarted`, `orderPlaced`, `paymentApproved`, `anotherCardChosen`
- [x] Tags `Products` and `CheckoutSettings`; `transactionsApi` with `createTransaction` and `getTransaction`
- [x] Summary Pay starts the payment with a new key; second press ignored
- [x] One `createTransaction` per key; messages for `409`, network or `503` (with "Try again"), and other errors
- [x] Progress version 2; the `payment` step's completeness; restore stock check skipped on `payment`
- [x] Tests: reducers, one request per key (double effects, restore), error messages, progress
- [x] Web coverage at 80% or more
- [x] User commits: `feat(web): place the order with an idempotency key`

## Phase 6: Web: status screen

- [x] `PaymentStatus`: waiting, approved, declined, error and still processing; polling every 2 s, stopping at a final status or after 60 s; "Check again"
- [x] Focus on the result's heading, polite live region, no Close or Esc while waiting
- [x] Approved drops the card token; "Try another card" fetches fresh settings; "Back to the shop" fetches fresh products and focuses the product's heading
- [x] Stitched check and X draw once; reduced motion shows them drawn
- [x] Tests: each state, polling stop and 60-second limit, "Check again", the three actions, focus, no card data in the transaction request
- [ ] Browser check against the sandbox: approved, declined then another card, refreshes, 320px, keyboard only (all but keyboard only done)
- [x] Web coverage at 80% or more
- [ ] User commits: `feat(web): add the payment status screen`

## Phase 7: Documentation

- [ ] README: `.env` secrets, new endpoints, `Transaction` and `Delivery` models, data model, payment flow, sandbox cards, coverage table
- [ ] `DECISIONS.md`: idempotency row; "Payment status" and "Progress on refresh" updated
- [ ] `ROADMAP.md`: spec 3 matches what was built
- [ ] `SPEC.md` (order-not-placed messages included) and `PLAN.md` match what was built
- [ ] User commits: `docs: document transactions, deliveries and the payment flow`

## Phase 8: Quality gates

- [ ] Lint clean; tests at 80%+ on both apps; build passes
- [ ] `npm audit --audit-level=high` reports nothing
- [ ] Naming and local-only checks clean
- [ ] Private key and integrity secret absent from `apps/web/dist`, API responses and API logs
- [ ] Agent walks the payment flow at 320 and 375px and keyboard-only
- [ ] Lighthouse (mobile) on the product page: performance 90+, CLS below 0.1
- [ ] CI green on the PR

## Phase 9: Manual acceptance (user only)

- [ ] AC-01 4242 is approved: order number, product, quantity, total, address; stock lower after "Back to the shop"
- [ ] AC-02 4111 is declined, says no money was taken; stock unchanged
- [ ] AC-03 "Try another card" keeps the delivery details; 4242 then approves and stock drops once
- [ ] AC-04 Transactions and deliveries read back right; unknown UUID `404`, non-UUID `400`
- [ ] AC-05 More units than in stock gives `409`; stock unchanged
- [ ] AC-06 Same `Idempotency-Key` twice gives `201` then `200` with the same id; another quantity gives `422`
- [ ] AC-07 `400` for each invalid request case; unknown product or customer gives `422`
- [ ] AC-08 Double-clicking Pay sends one `POST /api/v1/transactions`
- [ ] AC-09 Refresh while paying or on the result shows the same order; "Back to the shop" clears it
- [ ] AC-10 Blocked status checks show "still processing" after 60 s; "Check again" shows the result
- [ ] AC-11 Invalid private key: the payment couldn't be processed; stock unchanged
- [ ] AC-12 Private key and integrity secret in no response, web build file or log line
- [ ] AC-13 Swagger documents the three endpoints, the header and every error
- [ ] AC-14 Status states fit at 320 and 375px; focus on the result; keyboard-only with focus ring; reduced motion shows the check or X drawn
- [ ] AC-15 Lint clean, tests at 80%+ on both apps, CI green on the PR
