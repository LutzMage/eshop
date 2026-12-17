# Spec 003: Payment & fulfillment

| Author | Spec ID | Status | Branch | Last Updated |
| --- | --- | --- | --- | --- |
| Camilo C. Pacheco | 003 | In progress | `feature/003-payment-and-fulfillment` | 2026-12-17 |

## Summary

Makes Pay charge the card. The API creates a `PENDING` transaction, reserves the stock, charges the saved card token through the payments provider and returns an order number. While the payment is pending, the web app checks the transaction; the API asks the provider and settles the transaction once: a delivery on approval, the stock released on failure. A final status screen shows the result, offers "Try another card" after a failure, and "Back to the shop" returns to the product page with fresh stock.

## Implementation details

### Payment flow

```mermaid
sequenceDiagram
  participant W as Web app
  participant A as Our API
  participant P as Payments provider
  W->>A: POST /transactions (Idempotency-Key, product, quantity, customer, card token, terms, address)
  A->>A: reserve stock, save transaction PENDING (reference YUNO-…)
  A->>P: POST transactions (amount, signature, card token, terms tokens, reference)
  P-->>A: provider transaction id, PENDING
  A-->>W: 201 transaction (PENDING, reference)
  loop every 2 s, up to 60 s
    W->>A: GET /transactions/:id
    A->>P: GET transaction (only while PENDING)
    A->>A: settle once: delivery on APPROVED, stock released otherwise
    A-->>W: 200 transaction
  end
  W->>W: final status screen
```

Checked against the sandbox before writing this spec:

| Behavior | Consequence here |
| --- | --- |
| 4242 4242 4242 4242 settles `APPROVED` in 1–3 s; 4111 1111 1111 1111 tokenizes as VISA and settles `DECLINED` in about 6 s | The two cards for the manual checks |
| A charge answers in 2–7 s | Charge timeout of 15 s, not the 5 s used for the settings |
| A reference can be used once; a second charge with it returns `422` | The order number is the reference, so a retried request can't charge twice |
| Acceptance tokens can be used once; card tokens can be reused | Before another attempt, the web app fetches the settings again for fresh tokens; "Try another card" may still reuse a card |
| A transaction can be found by its reference (private key) | A charge whose reply timed out is found later instead of lost |
| A wrong signature returns `422`; the minimum amount is $ 1.500 | Every order here is at least $ 35.000 |

### API contract

| Method | Path | Success | Errors |
| --- | --- | --- | --- |
| POST | `/api/v1/transactions` | `201` `Transaction`; `200` with the same transaction when the `Idempotency-Key` was already used for this order | `400` invalid body or key; `409` not enough stock; `422` unknown product or customer, or the key used for a different order; `503` storage unavailable |
| GET | `/api/v1/transactions/:id` | `200` `Transaction`, settled with the provider if it was pending | `400` id isn't a UUID; `404` |
| GET | `/api/v1/deliveries/:id` | `200` `Delivery` | `400` id isn't a UUID; `404` |

```ts
// POST /api/v1/transactions, header Idempotency-Key: <UUID v4>
type CreateTransaction = {
  productId: string;          // UUID
  quantity: number;           // whole number, 1 or more; checked against stock
  customerId: string;         // UUID from POST /customers
  cardToken: string;          // from the provider, spec 002
  acceptanceToken: string;    // end-user policy, from the settings
  personalDataToken: string;  // personal-data authorization, from the settings
  shippingAddress: { address: string; addressNotes?: string; city: string; department: string };
};

type TransactionStatus = 'PENDING' | 'APPROVED' | 'DECLINED' | 'VOIDED' | 'ERROR';

type Transaction = {
  id: string;                 // UUID, used in the URL
  reference: string;          // order number shown to the customer: YUNO-7F3K9Q2M
  status: TransactionStatus;
  productId: string;
  quantity: number;
  customerId: string;
  currency: 'COP';
  amounts: { productInCents: number; baseFeeInCents: number; deliveryFeeInCents: number; totalInCents: number };
  deliveryId: string | null;  // set when APPROVED
  createdAt: string;          // ISO 8601
  updatedAt: string;
};

type Delivery = {
  id: string;
  transactionId: string;
  productId: string;
  quantity: number;
  customerId: string;
  address: string;
  addressNotes: string;
  city: string;
  department: string;
  status: 'PREPARING';
  createdAt: string;
};
```

- **Amounts come from the server.** The body carries no price or total: the API computes product price × quantity + base fee + delivery fee from the product and its own config, the same fees `GET /checkout/settings` shows.
- **Shipping address rules** match the delivery step: address 5–120 characters, notes up to 120, city 2–60, department one of the 33 in the web app's list (copied into the API's domain, since the API is the trust boundary). The address is kept on the transaction and copied into the delivery on approval. Transaction responses leave it out; the delivery returns it.
- **The customer id is a link, not a proof.** Anyone can learn a customer's id through `POST /customers`, so it grants nothing: it only ties the order to a customer, whose email goes to the provider with the charge. No response returns the customer's email or phone.
- **Idempotency.** `Idempotency-Key` is required and must be a UUID v4. The first request with a key creates the transaction. A repeat with the same key and the same product, quantity, customer and shipping address returns `200` with that transaction, and nothing is reserved or charged again. A repeat with a different order returns `422`.
- **Errors** follow the existing mapper: causes in the server log, a generic message to the client.

### Transaction lifecycle

```mermaid
stateDiagram-v2
  [*] --> PENDING: POST, stock reserved
  PENDING --> APPROVED: provider approves, delivery created
  PENDING --> DECLINED: provider declines, stock released
  PENDING --> VOIDED: provider voids, stock released
  PENDING --> ERROR: provider refuses the request or has no such charge, stock released
```

`CreateTransaction` (a `neverthrow` chain):

1. Find the key's transaction: same order → return it (`200`); different order → `422`.
2. Load the product (`422` if unknown) and the customer (`422` if unknown).
3. Compute the amounts. Reserve the stock with a conditional decrement (`stock >= quantity`, else `409`).
4. Save the transaction `PENDING` with a new id and reference. If saving fails, release the stock and return `503`.
5. Charge the provider with the private key: reference, total, `COP`, integrity signature `sha256(reference + totalInCents + "COP" + integritySecret)`, the customer's email, the card token with 1 installment, and both acceptance tokens. Timeout 15 s.
   - `2xx`: record the provider's transaction id, changing nothing else, so a settle that happened in between stays. A reply whose status is already final settles at once.
   - `4xx` (refused card token, used acceptance token, bad signature): no charge exists, so settle as `ERROR` now.
   - `5xx`, timeout or network error: the charge may exist, so the transaction stays `PENDING` without a provider id.
6. Return the transaction: `201`, whatever its status.

`GetTransaction` settles a `PENDING` transaction when it's read:

- With a provider id it reads that charge; without one it looks the reference up. A reference or charge id the provider doesn't know (an empty list, or `404`), on a transaction older than 10 minutes, settles as `ERROR`; younger, it stays `PENDING`. The wait is long on purpose: settling too early would tell a charged customer that no money was taken.
- If the provider doesn't answer within 5 s, the stored transaction is returned unchanged (`200`), so a slow provider never breaks the status screen.
- **Settling happens once.** The status moves from `PENDING` with a conditional write; only the call that wins runs the side effects: on `APPROVED` it creates the delivery and stores its id; on `DECLINED`, `VOIDED` or `ERROR` it releases the stock. A transaction already settled is returned as stored, without asking the provider.

### Stock

- `ProductRepository` gains `reserve(productId, quantity)` (fails with `insufficient_stock` unless `stock >= quantity`) and `release(productId, quantity)`. The in-memory adapter does the check and the write in one synchronous step, which Node runs without interleaving; spec 004's DynamoDB adapter uses a conditional update.
- Stock is reserved when the order is placed, so two buyers can't both get the last unit, and released when a payment fails. An approved order keeps its units: the product page shows the lower stock after "Back to the shop".

### API architecture

Two new hexagonal modules, built like the others:

```
apps/api/src/
  transactions/  Transaction, TransactionError, order amounts, reference · TransactionRepository port,
                 CreateTransaction, GetTransaction · InMemoryTransactionRepository · TransactionsController, DTOs
  deliveries/    Delivery, DeliveryError · DeliveryRepository port, GetDelivery · InMemoryDeliveryRepository ·
                 DeliveriesController, DTOs
```

- The `PaymentsProvider` port gains `charge(order)` and `findTransaction(providerId | reference)`; `HttpPaymentsProvider` implements both. `ProductRepository` gains `reserve` / `release`, and `CustomerRepository` gains `findById`.
- The stored transaction is the response plus the idempotency key, the provider's transaction id and the shipping address.
- `TransactionRepository`: `save`, `findById`, `findByIdempotencyKey`, `setProviderTransactionId(id, providerId)`, which records only that field, and `settle(id, status, deliveryId?)`, which applies only while the stored status is `PENDING` and reports whether it did.
- New env variables, read and checked at startup like the others:

| Env variable | `.env.example` | Used for |
| --- | --- | --- |
| `PAYMENTS_PROVIDER_PRIVATE_KEY` | `prv_test_<key>` | Charging and reading transactions; must start with `prv_` |
| `PAYMENTS_PROVIDER_INTEGRITY_SECRET` | `test_integrity_<secret>` | The charge's signature |

The events key isn't used: no webhooks (see DECISIONS).

### Web: paying and the status step

The checkout gains a `payment` step and its state:

```ts
type CheckoutState = {
  step: 'product' | 'card' | 'delivery' | 'summary' | 'payment';
  // …spec 002's fields
  payment: { idempotencyKey: string; transactionId: string | null } | null;
};
```

- **Pay** (both terms ticked) creates an idempotency key with `crypto.randomUUID()`, stores it in `payment`, moves to the `payment` step and sends `POST /transactions` through an RTK Query mutation. The request carries the card token, never card data. A second press does nothing.
- **Fresh documents:** placing an order fetches the checkout settings again, because each acceptance token works for one charge. Without it, a second purchase in the same visit is refused by the provider.
- **Order not placed:**

  | Our API answers | The screen says | Button |
  | --- | --- | --- |
  | `409` | "There aren't enough units of this product left." | "Back to the shop" |
  | `5xx`, network error or timeout | "We couldn't place your order. Try again." | "Try again", which resends the same key, so nothing is charged twice |
  | Anything else (`400`, `422`) | "We couldn't place your order." | "Back to the shop" |
  | The settings fail before a restored order is sent | "We couldn't reach the payments provider. Try again." | "Try again", which fetches the settings again |

- **Waiting:** the step checks `GET /transactions/:id` every 2 s by calling `refetch` on an interval that counts the checks (one hem stitch each), and stops at a final status. Until a check answers, it shows the order request's own reply, so the order number shows even if every check fails. After 30 checks (60 s) still pending, it says the payment is still being processed, shows the order number, and offers "Check again", which checks for another 60 s, and "Back to the shop".
- **Refresh:** progress is saved as before. On the `payment` step with no transaction id yet, the app sends the same request with the same key and gets the same transaction back; with an id, it resumes checking. A settled result shows again after a refresh, until the customer leaves it. Spec 002's restore check (the product must still have the saved quantity) applies only to the steps before paying, because a reserved order has already lowered the stock. A product that no longer exists still closes the checkout.
- **Approved:** the card token is removed from the saved progress. The screen shows the order number, product and quantity, total paid and the delivery address.
- **Declined, voided or error:** "Try another card" returns to the card step with an empty form, keeping the delivery details and customer, and fetches the products and settings again; the restore check waits for the products, since a list loaded during the payment still shows its reserved units. The next Pay uses a new key and fresh acceptance tokens. Declined and voided say the card was declined; error says the payment couldn't be processed. Both say no money was taken.
- **Back to the shop** closes the checkout, clears the saved progress, fetches the products again (fresh stock) and moves focus to the product's heading on the product page.

### UI behavior

Built with the `sampler-design` skill. The user picked option B, the receipt tag, from 3 mockups (`docs/design/mockups-round-4.html`); its rules are in the skill's "Payment status" section.

- One status screen: the product in a 104px hoop, with a receipt tag hanging from it that reads "Paying…", "Paid", "Not paid" or "Still processing", then the order number and the amounts ("No money was taken." after a failure). The tag's edge is a running stitch while the payment is open and sewn shut once it settles; a hem of 30 stitches fills one per check. Approved draws a stitched check, declined or error a stitched X. The text under the tag says what happened, starting with the state in bold.
- The result's heading takes focus when it appears, and the state sits in a polite live region, so screen readers announce it. No timer moves the customer on.
- Buttons: "Back to the shop" on every final state and when still processing (primary when approved, secondary otherwise); "Try another card" after a failure; "Check again" when still processing. The payment step has no Close button and Esc does nothing on it, so a payment in progress can't be abandoned by accident; the results are left through their buttons. If the browser closes the dialog anyway (Chrome does on a second Esc), it opens again.
- Customer copy comes from the web app, never the provider's text (the sandbox's messages are in Spanish and internal). No exclamation marks, "successfully" or blame.
- Motion: the stitched check or X draws once (`--dur-base`); reduced motion shows it drawn. Nothing overflows from 320px wide.

### Security

| Measure | Covers |
| --- | --- |
| The private key and integrity secret live only in the API's env (SSM in spec 004); never in responses, logs or the web bundle | Leaked provider secrets |
| The API computes every amount and signs it; the client sends no prices | Price tampering |
| Required idempotency key; the order number is the provider's one-use reference | Double charges from double clicks, retries and refreshes |
| Stock reserved with a conditional write; settling is a conditional write on `PENDING` | Overselling; deliveries or releases happening twice |
| Transaction and delivery ids are random UUIDs; responses leave out the customer's email and phone, and transactions leave out the address | Guessing other orders; exposing personal data |
| `ValidationPipe` whitelist on the body; the department checked against the list; UUID checks on ids and the key | Injection, mass assignment |
| Provider calls time out (15 s charge, 5 s reads); failures logged on the server, generic messages to the client | Hanging requests, leaked internals |

### Testing

- **API:** both tracks of every step of `CreateTransaction` and `GetTransaction` with fakes: idempotent repeat and conflicting key, unknown product or customer, not enough stock, save failure releasing the stock, provider `2xx`, `4xx`, `5xx` and timeout, lookup by reference (found, unknown young, unknown old), settling once (a second settle runs no side effects). `HttpPaymentsProvider.charge` with `fetch` mocked: body, signature and private key header. Reserve and release in the in-memory adapter. Controllers through Nest's testing module (`201`, `200`, `400`, `404`, `409`, `422`).
- **Web:** reducers for the new step; the Pay mutation (key created once, second press ignored, same key after a refresh); polling stops at a final status and gives up after 60 s; each status state; "Try another card" and "Back to the shop" (products fetched again, progress cleared); no card data in any request.
- Coverage stays at 80% or more on both apps, enforced by CI.

## Acceptance criteria

| Code | Criterion |
| --- | --- |
| AC-01 | Paying with 4242 4242 4242 4242 shows "Payment approved" with an order number like `YUNO-7F3K9Q2M`, the product and quantity, the total and the delivery address. "Back to the shop" shows the product's stock lowered by the quantity bought. |
| AC-02 | Paying with 4111 1111 1111 1111 shows that the card was declined and that no money was taken. "Back to the shop" shows the stock unchanged. |
| AC-03 | After a decline, "Try another card" opens the card step with an empty form and the delivery details kept. Paying again with 4242 4242 4242 4242 is approved, and the stock drops once. |
| AC-04 | `GET /api/v1/transactions/:id` for the approved order returns `APPROVED` with a `deliveryId`, and `GET /api/v1/deliveries/:deliveryId` returns the delivery with the address and `PREPARING`. The declined order returns `DECLINED` and `deliveryId` `null`. Unknown UUIDs return `404`; ids that aren't UUIDs return `400`. |
| AC-05 | `POST /api/v1/transactions` (Swagger or curl) with more units than in stock returns `409`, and the stock is unchanged. |
| AC-06 | The same request sent twice with the same `Idempotency-Key` returns `201`, then `200` with the same transaction id, and the stock drops once. The same key with another quantity returns `422`. |
| AC-07 | `POST /api/v1/transactions` returns `400` without an `Idempotency-Key`, with a key that isn't a UUID, with quantity 0, with an unknown field, with a department not in the list, and without the card token. An unknown product or customer id returns `422`. |
| AC-08 | Double-clicking Pay sends one `POST /api/v1/transactions` (Network tab). |
| AC-09 | Refreshing while "Paying…" shows the same order's result without a second transaction. Refreshing on the result shows it again; "Back to the shop" clears it. |
| AC-10 | With `GET /api/v1/transactions/*` blocked in DevTools, after 60 s the screen says the payment is still being processed, with the order number and "Check again". Unblocking and pressing "Check again" shows the result. |
| AC-11 | With an invalid `PAYMENTS_PROVIDER_PRIVATE_KEY` in `.env` (API restarted), Pay shows that the payment couldn't be processed, and the stock is unchanged. |
| AC-12 | The private key and the integrity secret appear in no API response, no file of the web build (`apps/web/dist`) and no API log line. |
| AC-13 | `/api/docs` shows the three new endpoints with their schemas, the `Idempotency-Key` header and every error response. |
| AC-14 | At 320 and 375px wide, every status state fits without horizontal scroll. Focus moves to the result's heading, the keyboard alone reaches every button with the focus ring visible, and reduced motion shows the check or X already drawn. |
| AC-15 | `npm run lint` is clean, `npm test` passes with 80% or more coverage on both apps, and CI passes on the PR. |

## Out of scope

- Webhooks from the provider (the events key), refunds, voiding from our side and installments other than 1.
- Expiring transactions stuck in `PENDING`: their stock stays reserved until someone reads them, which settles them. While the provider can't be read at all (a network outage, or a wrong or rotated private key), they stay `PENDING`: a charge may exist, so its units aren't put back on sale.
- Delivery tracking or statuses after `PREPARING`, emails and receipts, order history, and listing transactions or deliveries.
- Accounts and login: anyone with a transaction or delivery id can read it.
- Payment methods other than cards, and card brands other than VISA and Mastercard.
- DynamoDB adapters, settling a transaction and its side effects in one database transaction, rate limiting and deployment (spec 004).
