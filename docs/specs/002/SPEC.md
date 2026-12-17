# Spec 002: Card, delivery & summary

| Author | Spec ID | Status | Branch | Last Updated |
| --- | --- | --- | --- | --- |
| Camilo C. Pacheco | 002 | Done | `feature/002-card-delivery-summary` | 2026-12-16 |

## Summary

Turns "Pay with credit card" into the middle of the checkout: a modal takes the card (validated, brand detected, tokenized by the payments provider straight from the browser) and the delivery details, then a summary backdrop shows product amount, base fee, delivery fee and the Pay button. The API gains the `customers` resource and a checkout settings endpoint. Progress survives a refresh, and the card number and CVC never reach our API or any storage. Spec 003 makes Pay charge the card.

## Implementation details

### Checkout flow

The flow stays in one page with no router: the current step lives in the `checkout` slice.

```mermaid
stateDiagram-v2
  product --> card: Pay with credit card
  card --> delivery: Continue (card tokenized)
  delivery --> card: Back
  delivery --> summary: Continue (customer saved)
  summary --> delivery: Back
  card --> product: Close
  delivery --> product: Close
  summary --> product: Close
  summary --> [*]: Pay (charged in spec 003)
```

| Step | Screen | Continue does | Kept across a refresh |
| --- | --- | --- | --- |
| `card` | Modal, step 1 of 2 | Validates, then tokenizes the card with the provider | Token, brand, last four |
| `delivery` | Modal, step 2 of 2 | Validates, then saves the customer (`POST /customers`) | Delivery details, customer id |
| `summary` | Backdrop | Pay: checks both terms are accepted, then dispatches `checkout/paymentRequested` | Everything above |

Closing the checkout (Close button or Esc) cancels it: progress is cleared and focus returns to "Pay with credit card".

### API contract

| Method | Path | Success | Errors |
| --- | --- | --- | --- |
| GET | `/api/v1/checkout/settings` | `200` `CheckoutSettings` | `503` provider unreachable or slow |
| POST | `/api/v1/customers` | `201` `Customer` when new, `200` when the email exists | `400` invalid body |

```ts
type CheckoutSettings = {
  currency: 'COP';
  baseFeeInCents: number;      // 300_000 = $ 3.000, added to every order
  deliveryFeeInCents: number;  // 1_200_000 = $ 12.000, flat for all of Colombia
  paymentsProvider: {
    publicKey: string;
    cardTokensUrl: string;                         // where the browser sends the card
    acceptance: { token: string; url: string };    // end-user policy
    personalData: { token: string; url: string };  // personal-data authorization
  };
};

type Customer = { id: string; fullName: string; email: string; phone: string };
```

**Checkout settings.** The web app gets the fees, the provider's public key and the two documents the customer must accept from our API, so provider config lives in one place (the API's env, SSM from spec 004) and the fees shown in the summary are the ones spec 003 charges. The documents and their tokens come live from the provider's merchant endpoint (`GET {provider}/merchants/{publicKey}`), because they are signed by the provider and the charge in spec 003 must carry them. A provider error or a response slower than 5 seconds returns a generic `503`.

**Customers.** `POST /customers` takes `{ fullName, email, phone }` and upserts by email (trimmed, lowercased): a returning buyer keeps one record, and spec 003 links each transaction to the customer id. It returns `201` when it creates the customer and `200` when it updates name and phone. The delivery address is not stored on the customer: it travels with the transaction in spec 003, which creates the delivery, so one customer can ship to different addresses.

| Field | Rule (`class-validator`) |
| --- | --- |
| `fullName` | 3–80 characters after trimming |
| `email` | Valid email, at most 254 characters |
| `phone` | Colombian mobile: exactly 10 digits, starting with 3 |
| anything else | Rejected with `400` (`forbidNonWhitelisted`) |

### API architecture

Two new hexagonal modules, built like `products`. Use cases are `neverthrow` chains, and the controller leaves the railway through `toHttpException`.

```
apps/api/src/
  customers/   Customer, CustomerError · CustomerRepository port, UpsertCustomer · InMemoryCustomerRepository · CustomersController, DTOs
  checkout/    CheckoutSettings, CheckoutError · PaymentsProvider port, GetCheckoutSettings · HttpPaymentsProvider · CheckoutController, DTOs
  config.ts    reads and validates the env once at startup
```

- `UpsertCustomer`: normalize the email → find by email → create or update → save. It returns the customer and whether it was created, and the controller picks `201` or `200`.
- `GetCheckoutSettings`: fees from config, combined with `PaymentsProvider.getAcceptance()`. Spec 003 adds the charge methods to the same port.
- `HttpPaymentsProvider` uses Node's `fetch` with `AbortSignal.timeout(5000)`. Provider failures are logged on the server and become `CheckoutError.providerUnavailable`.

| Env variable | `.env.example` | Used for |
| --- | --- | --- |
| `PAYMENTS_PROVIDER_API_URL` | `https://<sandbox-api-host>/v1` | Merchant documents; the card token URL sent to the browser |
| `PAYMENTS_PROVIDER_PUBLIC_KEY` | `pub_test_<key>` | Same |
| `BASE_FEE_IN_CENTS` | `300000` | Summary and, in spec 003, the charge |
| `DELIVERY_FEE_IN_CENTS` | `1200000` | Same |

The API refuses to start, with a message naming the variable, if one is missing or invalid (the URL must be `https`, fees non-negative integers). The provider's real URL and key only ever go in the gitignored `.env`.

### Card handling

```mermaid
sequenceDiagram
  participant F as Card form (local state)
  participant P as Payments provider
  participant S as Redux store
  F->>P: POST card token URL (number, CVC, expiry, holder) + public key
  P-->>F: token, brand, last four
  F->>S: checkout/cardSaved { token, brand, lastFour }
```

- The card fields live only in the card form's own React state. Tokenizing is a plain `fetch` from the form, not a thunk or an RTK Query mutation, because both keep their arguments in the store, where Redux DevTools and the progress saver would see them.
- Only the token, brand and last four digits reach Redux. The token is useless without the private key, which never leaves the API (spec 003).
- After tokenizing, the card step shows "VISA ending in 4242" with a "Use a different card" button, which clears the token and shows an empty form.
- The provider rejecting the card shows "The payments provider couldn't verify this card. Check the number and expiry." Not reaching it shows "We couldn't reach the payments provider. Try again." The typed values stay in the form.

| Field | Rule | Message |
| --- | --- | --- |
| Card number | Digits, shown in groups of 4; 16 digits; Luhn checksum; VISA (starts with 4) or Mastercard (51–55, 2221–2720) | "Enter the 16 digits on the front of your card." / "This card number isn't valid. Check for a typo." / "We accept VISA and Mastercard." |
| Expiry | `MM/YY`, month 01–12, not before the current month | "Enter the expiry as MM/YY." / "This card has expired." |
| CVC | 3 digits | "Enter the 3 digits on the back of your card." |
| Name on card | 5–60 characters: letters (accents included), spaces, `'`, `-`, `.` | "Enter the name as it appears on the card." |

The brand logo appears inside the number field as soon as the first digits match, and goes away when they stop matching. The logos are small inline SVGs, the design skill's one exception to stitched icons.

### Delivery details

All of Colombia, one flat delivery fee.

| Field | Rule | `autocomplete` |
| --- | --- | --- |
| Full name | 3–80 characters | `name` |
| Email | Valid email | `email` |
| Mobile | 10 digits starting with 3 (spaces allowed while typing) | `tel-national` |
| Address | 5–120 characters | `address-line1` |
| Apartment or notes | Optional, up to 120 characters | `address-line2` |
| City | 2–60 characters | `address-level2` |
| Department | One of Colombia's 32 departments or Bogotá D.C., from a list | `address-level1` |

The web app checks these for quick feedback; the API checks again because it is the trust boundary. Only name, email and mobile go to `POST /customers`. Spec 003 validates the address on the server when it creates the delivery.

### Summary backdrop

A backdrop in the Material sense: a back layer keeps the order's context and a front layer slides up with the amounts.

- Product name and quantity, product amount (price × quantity), base fee, delivery fee and total, all in COP.
- Paying with "VISA ending in 4242"; delivering to the address, city and department. "Back to delivery" returns to the delivery step.
- Two required checkboxes, each linking to the provider's document (new tab, `rel="noopener noreferrer"`): the end-user policy and the personal-data authorization.
- The Pay button reads "Pay $ 175.000". Without both boxes ticked, pressing it shows "Accept both documents to pay." under them and moves focus to the first unticked box, so the button is never disabled. The focus move matters: in the chosen design the boxes sit below the fold on an iPhone SE. With both ticked, it dispatches `checkout/paymentRequested` with the two acceptance tokens; spec 003 sends the transaction from it, and in this spec it has no visible effect.
- Amounts are integer cents. The total shown is for the customer only: spec 003's API recomputes it from the product price and its own fees and never trusts the client's.

### State and progress across a refresh

```ts
type CheckoutState = {
  step: 'product' | 'card' | 'delivery' | 'summary';
  intent: { productId: string; quantity: number } | null;
  card: { token: string; brand: 'VISA' | 'MASTERCARD'; lastFour: string } | null;
  delivery: DeliveryDetails | null;
  customerId: string | null;
};
```

- A store subscriber saves `{ version: 1, savedAt, checkout }` to `localStorage` under `yuno:checkout` whenever the slice changes. The slice is the whitelist: nothing else from the store is saved.
- At startup the saved progress becomes the store's preloaded state if it is younger than 30 minutes and its version matches. Otherwise, or if it doesn't parse, it is removed and the app starts on the product page.
- Closing the checkout clears it; spec 003 also clears it when the payment finishes.
- Restoring puts the customer back on the same step: the card step with an empty form (or the saved card if it was tokenized), the delivery step with its fields filled as typed (saved on every change, before Continue), the summary complete. Settings and products are fetched again, so fees and prices are current. If the saved product no longer exists, or no longer has the saved quantity in stock, the checkout closes.
- Terms consent is not saved: the customer ticks both boxes again after a refresh, because consent belongs to the moment of paying.

### UI behavior

Built with the `sampler-design` skill. Before building, the user picks from 3 mockups each for the modal (both steps) and for the summary backdrop, and the choice is recorded in the skill. The final status screen gets its mockups in spec 003.

- **Modal:** a native `<dialog>` opened with `showModal()`, which brings focus trapping, Esc and an inert page behind it. On phones it is a full-height sheet sliding up from the bottom; from 720px it is centered at 480px. The heading says the step ("Card details, step 1 of 2"), and the product and quantity show at the top.
- **Buttons:** "Continue to delivery", "Continue to summary", "Back to delivery", "Pay $ …" and "Close checkout". The way back is the step label: once the card step is done, its "1 Card" label at the top of the sheet becomes a button named "1 Card: back to card details". While a request runs, the primary button says what is happening ("Checking your card…", "Saving your details…"), the form is `aria-busy`, and a second press does nothing.
- **Validation:** fields are checked when they lose focus and on Continue. On Continue, focus moves to the first invalid field. Messages sit under their field, tied to it with `aria-describedby` and `aria-invalid`.
- **Inputs:** `inputmode="numeric"` for number, expiry, CVC and mobile; `cc-*` `autocomplete` values, so password managers can fill the card.
- **Settings errors:** if `/checkout/settings` fails, the modal shows "We couldn't reach the payments provider. Try again." with a "Try again" button, and nothing can be submitted.
- **Motion:** the sheet and the backdrop's front layer slide up (`--dur-base`). Reduced motion turns it off.
- **Responsive:** nothing overflows from 320px wide, and every touch target is at least 44 × 44px.

### Security

| Measure | Covers |
| --- | --- |
| Card data goes only from the browser to the provider over HTTPS, from local component state; never into Redux, storage, logs or our API | Card number and CVC never touch our systems |
| Only token, brand and last four are kept, for at most 30 minutes, and cleared when the checkout closes | Minimal data at rest in the browser |
| The API holds the provider config and gives out only the public key; private and integrity keys arrive in spec 003 and stay in the API | Secrets never reach the browser |
| `ValidationPipe` with whitelist on every body; length limits; email normalized | Injection and mass assignment |
| Saved progress is versioned and parsed defensively: anything unexpected is discarded | Tampered or stale storage |
| Provider calls time out after 5 seconds; failures return a generic `503`, details only in the server log | No hanging requests, no leaked internals |
| No third-party scripts; React escaping. The spec 004 CSP allows `connect-src` to the provider's API host only | Scripts that could read `localStorage` |

### Testing

- **API:** both tracks of `UpsertCustomer` and `GetCheckoutSettings` with fakes; `HttpPaymentsProvider` with `fetch` mocked (mapping, non-2xx, timeout); config validation; controllers through Nest's testing module (`201`, `200`, `400`, `503`).
- **Web:** validators as plain functions (Luhn, brands, expiry against a fixed date, delivery fields); reducers and step transitions; the progress saver (save, restore, TTL, version, corrupt JSON); components with Testing Library and `fetch` mocked. One test fills the card form, finishes the flow, and asserts that the card number and CVC appear in no Redux state or action, in no `localStorage` value and in no request to `/api`.
- Coverage stays at 80% or more on both apps, enforced by CI.

## Acceptance criteria

| Code | Criterion |
| --- | --- |
| AC-01 | `GET /api/v1/checkout/settings` returns `200` with `currency`, `baseFeeInCents` `300000`, `deliveryFeeInCents` `1200000`, and the provider's public key, card token URL and two documents (token and link). With an unreachable provider URL in `.env`, it returns `503` with a generic message. |
| AC-02 | `POST /api/v1/customers` with valid data returns `201` and the customer with an `id`. Posting the same email again, in different case, with a new mobile returns `200`, the same `id` and the new mobile. |
| AC-03 | `POST /api/v1/customers` returns `400` naming the problem for: a missing field, an invalid email, a mobile that isn't 10 digits starting with 3, a 2-character name, and an extra unknown field. |
| AC-04 | `/api/docs` shows both new endpoints with their schemas and error responses. |
| AC-05 | "Pay with credit card" opens the modal at the card step, showing the product and quantity. Esc or "Close checkout" closes it, returns focus to "Pay with credit card" and clears saved progress. |
| AC-06 | Typing a number starting with 4 shows the VISA logo; 51–55 or 2221–2720 shows Mastercard. The number shows in groups of 4. |
| AC-07 | Continue shows the right message under each field and focuses the first invalid one for: 15 digits, a failed checksum (4242 4242 4242 4241), another brand (6011 1111 1111 1117), an expired month, month 13, a 2-digit CVC, and a 4-character name. |
| AC-08 | With 4242 4242 4242 4242, a future expiry, any 3-digit CVC and a valid name, Continue sends one request to the provider's token URL (Network tab) and opens the delivery step. Pressing the "1 Card" label shows "VISA ending in 4242" and "Use a different card". |
| AC-09 | The delivery form shows a message for each invalid field, accepts an empty "Apartment or notes", and its department list has 33 options. |
| AC-10 | A valid delivery form sends `POST /api/v1/customers` with only name, email and mobile, then shows the summary. |
| AC-11 | The summary shows the product and quantity, product amount, base fee $ 3.000, delivery fee $ 12.000, a total equal to their sum, the card brand and last four, and the delivery address. The Pay button shows the total. |
| AC-12 | Pay with a box unticked shows "Accept both documents to pay.", moves focus to the first unticked box, and nothing else happens. The two links open the provider's documents in a new tab. With both ticked, Pay dispatches `checkout/paymentRequested` with both tokens (Redux DevTools). |
| AC-13 | A refresh at the card, delivery and summary steps comes back to the same step with its saved data (empty card form unless tokenized, delivery fields filled, summary complete). |
| AC-14 | Saved progress older than 30 minutes (edit `savedAt` in DevTools) or malformed is discarded on refresh, and the app opens on the product page. |
| AC-15 | Through the whole flow, the card number and CVC appear in no `localStorage` value, no Redux state or action (DevTools), and no request to `/api` (Network tab). |
| AC-16 | With the provider blocked (DevTools request blocking), Continue on the card step shows "We couldn't reach the payments provider. Try again." and keeps the typed values. |
| AC-17 | At 320 and 375px wide, the modal and the summary fit without horizontal scroll. The keyboard alone completes the flow with the focus ring visible, and reduced motion turns off the slide-ups. |
| AC-18 | `npm run lint` is clean, `npm test` passes with 80% or more coverage on both apps, and CI passes on the PR. |

## Out of scope

- Charging the card, transactions, deliveries, stock reservation and the final status screen (spec 003).
- Customer accounts, login or email verification. Without them, anyone who knows an email can update that customer's name and mobile, and learn from the `200` or `201` whether it is already a customer.
- Card brands other than VISA and Mastercard, installments (spec 003 always sends 1), and cards saved between visits.
- Delivery outside Colombia, fees by zone, and checking addresses with a courier.
- The DynamoDB customers table, the CSP and deployment (spec 004).
- Translations: the UI stays in English and prices are formatted for Colombia.
