# Intent

## What we're building

A mobile-first single-page store where a customer buys a product with a credit card. The payment goes through a third-party **payments provider** in sandbox mode (fake cards, no real money). The backend tracks stock, customers, transactions and deliveries.

## User flow (5 screens)

1. **Product page**: products with description, price and units in stock.
2. **Card & delivery**: a "Pay with credit card" button opens a modal for card data (fake but well-formed: number, expiry, CVC, holder, with VISA / Mastercard detection) and delivery data. Everything is validated.
3. **Summary**: a backdrop component showing product amount + base fee (always) + delivery fee, with a Pay button.
4. **Final status**: the result of the payment.
5. **Back to the product page**, with stock updated.

When the customer pays, the backend:

1. Creates a transaction in `PENDING` and returns its number.
2. Charges the card through the payments provider.
3. When the charge succeeds or fails, updates the transaction, assigns the delivery and updates stock.

A page refresh must not lose the customer's progress.

## Constraints

- **Frontend**: React SPA, Redux (Flux), mobile-first (minimum iPhone SE, 750×1334), responsive, flexbox / grid. Nothing may overflow the screen.
- **Backend**: NestJS (TypeScript). No business logic in controllers. Hexagonal architecture (ports & adapters). Railway Oriented Programming in use cases.
- **Data**: any database (PostgreSQL or DynamoDB suggested), seeded with dummy products. No endpoint to create products.
- **API**: resources for stock, transactions, customers and deliveries, using the right HTTP verbs and status codes, validating every input. Documented with Swagger or a Postman collection, linked in the README.
- **Security**: sensitive data handled safely. Payment data kept securely in app state or localStorage. Provider keys live in env vars or a secret store, never in the repo.
- **Tests**: unit tests with Jest, over 80% coverage on both frontend and backend. Results go in the README.
- **Deploy**: any cloud (AWS suggested), served over HTTPS.
- **Repo**: public on GitHub, steady commit history, one branch + PR per feature. The provider's company name must not appear anywhere in the repo.

## Deliverables

- Working frontend and API.
- Public GitHub repo with a README covering setup, API docs link, data model and coverage results.
- URL of the deployed app, connected to the deployed API.

## Scoring (minimum 100 to pass; we aim for all 150)

| Item | Points |
| --- | --- |
| README complete | 5 |
| Images render fast, nothing out of bounds | 5 |
| Full credit-card checkout flow | 20 |
| API works correctly | 20 |
| Over 80% unit-test coverage, frontend and backend | 30 |
| App and API deployed to a cloud | 20 |
| Bonus: OWASP, HTTPS, security headers | 5 |
| Bonus: fully responsive, works across browsers | 5 |
| Bonus: CSS skills | 10 |
| Bonus: clean code | 10 |
| Bonus: hexagonal architecture | 10 |
| Bonus: Railway Oriented Programming | 10 |
