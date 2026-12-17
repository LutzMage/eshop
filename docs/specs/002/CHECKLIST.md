# Checklist 002: Card, delivery & summary

| Spec | Plan | Branch |
| --- | --- | --- |
| [SPEC.md](SPEC.md) | [PLAN.md](PLAN.md) | `feature/002-card-delivery-summary` |

Checking the first item moves the spec to `In progress`. When the last item is checked and everything is committed, the spec becomes `Done`. Agents check items as they finish them; only the user checks Phase 10.

## Phase 0: Prerequisites

- [x] User merges PR 1, creates `feature/002-card-delivery-summary` from `origin/main` and commits the spec
- [x] `apps/api/.env` with the sandbox URL, public key and both fees; `git check-ignore` confirms it's ignored

## Phase 1: Checkout settings API

- [x] `config.ts`: `loadConfig` validates the four variables and names each invalid one; `AppModule.register(config)` with a global `APP_CONFIG`
- [x] Domain: `CheckoutSettings`, `Acceptance`, `CheckoutError`
- [x] Application: `PaymentsProvider` port; `GetCheckoutSettings` as a `ResultAsync` chain
- [x] Infrastructure: `HttpPaymentsProvider` (merchant endpoint, 5-second timeout, failures logged)
- [x] Interface: `GET /api/v1/checkout/settings`, DTOs, Swagger `503`; `toHttpException` handles the new error kinds
- [x] `.env.example` with the four variables as placeholders
- [x] Tests: config, use case on both tracks, adapter (mapping, 500, timeout, malformed), HTTP (200, 503)
- [x] Settings return the sandbox's real documents
- [x] API coverage at 80% or more (100% on all four metrics)
- [x] User commits: `feat(api): add checkout settings with the provider's terms`

## Phase 2: Customers API

- [x] Domain: `Customer`, email normalizer, `CustomerError`
- [x] Application: `CustomerRepository` port; `UpsertCustomer` returning `{ customer, created }`
- [x] Infrastructure: `InMemoryCustomerRepository`
- [x] Interface: `POST /api/v1/customers` with `CreateCustomerDto`; `201` or `200`; Swagger with `400` and `503`
- [x] Tests: use case (new, existing in other case, failure), adapter, HTTP (201, 200 same id, every 400 case)
- [x] API coverage at 80% or more (100% on all four metrics)
- [x] User commits: `feat(api): add customers endpoint with upsert by email`

## Phase 3: Design mockups

- [x] `docs/design/mockups-round-3.html`: 3 modal options (card and delivery steps) and 3 summary options, at iPhone SE size
- [x] User picks the modal and summary designs: modal C (woven labels), summary B (hanging tag)
- [x] Choice and new components recorded in the `sampler-design` skill
- [x] User commits: `docs(design): add checkout modal and summary mockups`

## Phase 4: Checkout state and progress

- [x] `checkoutSlice`: step, intent, card, delivery, customer id; `started` opens the card step; the new actions
- [x] `progress.ts`: `saveProgress` and `loadProgress` (version, 30-minute TTL, known step, bad JSON discarded)
- [x] Store takes preloaded state from `loadProgress`; subscriber saves the `checkout` slice only
- [x] `checkoutApi`: `getCheckoutSettings` and `saveCustomer`
- [x] Tests: reducer transitions, save and load cases, subscriber
- [x] Web coverage at 80% or more (99.5% statements, 96.7% branches)
- [x] User commits: `feat(web): add checkout state and progress saved across refresh`

## Phase 5: Modal and card step

- [x] `CheckoutModal`: `<dialog>` with `showModal()`, Esc and Close clear progress and refocus Pay; settings loading and error states; `showModal` stub in `jest.setup.ts`
- [x] `card.ts`: brand detection, Luhn, formatting, `validateCard` with the spec's messages
- [x] `CardStep`: local-state fields, inline VISA and Mastercard logos, blur and Continue validation, focus on first invalid field
- [x] `tokenizeCard`: plain `fetch` to the provider; only token, brand and last four dispatched; both error messages
- [x] Response shape confirmed with the sandbox test card
- [x] Saved-card view with "Use a different card"
- [x] Sheet on phones, centered from 720px, slide-up off with reduced motion
- [x] Tests: validators (every AC-07 case), logos, errors and focus, tokenization (OK, rejected, offline), saved card, Close and Esc
- [x] Web coverage at 80% or more (100% statements, 97.2% branches)
- [x] User commits: `feat(web): add checkout modal with card validation and tokenization`

## Phase 6: Delivery step

- [x] `delivery.ts`: `DEPARTMENTS` (33) and `validateDelivery`
- [x] `DeliveryStep`: `autocomplete` fields, prefill on restore, `saveCustomer` then `deliverySaved`, the "1 Card" label goes back, busy and error states
- [x] Tests: validators, department count, request body has only name, email and mobile, prefill, API failure, Back
- [x] Web coverage at 80% or more (100% statements, 97.5% branches)
- [x] User commits: `feat(web): add delivery step and save the customer`

## Phase 7: Summary backdrop

- [x] `orderAmounts` in integer cents
- [x] `SummaryBackdrop`: two layers, amount rows, card and address, two required checkboxes with links, "Pay $ …", Back, Close
- [x] Pay shows the error when a box is unticked, and dispatches `paymentRequested` with both tokens otherwise
- [x] Restore on the summary refetches settings and products; a missing product closes the checkout
- [x] Leak test: card number and CVC in no action, state, `localStorage` value or `/api` request
- [x] Tests: amounts, unticked error, dispatch, Back, Close, restore
- [x] Web coverage at 80% or more (100% statements, 97.2% branches)
- [x] User commits: `feat(web): add order summary backdrop with terms and pay`

## Phase 8: Documentation

- [x] README: `.env` setup, new endpoints, `Customer` and `CheckoutSettings` models, checkout flow, coverage table
- [x] `DECISIONS.md`: settings from the API, card fields outside Redux, progress whitelist and key, consent not saved
- [x] `ROADMAP.md`: spec 2 lists the settings endpoint
- [x] `SPEC.md` and `PLAN.md` match what was built
- [x] User commits: `docs: document checkout settings, customers and the checkout flow`

## Phase 9: Quality gates

- [x] Lint clean; tests at 80%+ on both apps (API 71 at 100%, web 169 at 100% / 97.19% branches); build passes
- [x] `npm audit --audit-level=high` reports nothing
- [x] Naming and local-only checks clean
- [x] Agent walks the flow at 320 and 375px and keyboard-only
- [x] Lighthouse (mobile) on the product page: performance 90+, CLS below 0.1 (99, CLS 0.001)
- [x] CI green on the PR

## Phase 10: Manual acceptance (user only)

- [x] AC-01 `GET /api/v1/checkout/settings` returns fees and both documents; a bad provider URL gives `503`
- [x] AC-02 `POST /api/v1/customers` returns `201`, and `200` with the same id for the same email in other case
- [x] AC-03 `400` for a missing field, bad email, bad mobile, short name and unknown field
- [x] AC-04 Swagger documents both new endpoints with schemas and errors
- [x] AC-05 Pay opens the modal at the card step; Esc and Close return focus to Pay and clear progress
- [x] AC-06 VISA and Mastercard logos appear as the number is typed; groups of 4
- [x] AC-07 Each invalid card case shows its message and focuses the first invalid field
- [x] AC-08 Test card 4242 is tokenized by the provider and the delivery step opens; Back shows the saved card
- [x] AC-09 Delivery validation messages; optional notes; 33 departments
- [x] AC-10 Valid delivery sends only name, email and mobile to `/api/v1/customers`, then shows the summary
- [x] AC-11 Summary amounts, card, address and "Pay $ total" are right
- [x] AC-12 Unticked terms block Pay with a message; links open the documents; Pay dispatches both tokens
- [x] AC-13 A refresh at card, delivery and summary returns to the same step with its data
- [x] AC-14 Progress older than 30 minutes or malformed is discarded
- [x] AC-15 Card number and CVC never appear in storage, Redux or requests to `/api`
- [x] AC-16 Provider blocked: the error message shows and typed values stay
- [x] AC-17 No overflow at 320 and 375px; keyboard-only flow with focus ring; reduced motion stops slide-ups
- [ ] AC-18 Lint clean, tests at 80%+ on both apps, CI green on the PR
