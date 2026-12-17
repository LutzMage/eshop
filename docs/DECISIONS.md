# Technical decisions

Decided on 2026-12-16. Change a row here before changing the code that depends on it.

| Area | Decision | Why |
| --- | --- | --- |
| Repo | npm workspaces monorepo: `apps/api`, `apps/web`, `infra` | One install, one test command |
| Runtime | Node 24 LTS | Current LTS |
| Backend | NestJS 12 + TypeScript | Required |
| TypeScript | Pinned to `~6.0` on both apps | TypeScript 7 is out, but ts-jest, typescript-eslint and Nest's Swagger plugin don't support it yet |
| Architecture | Hexagonal. `domain` (entities, rules, errors) → `application` (use cases + ports) → `infrastructure` (adapters: DynamoDB, in-memory, payments provider HTTP client) → `interface` (controllers, DTOs) | Bonus; controllers stay thin |
| ROP | `neverthrow` `Result` / `ResultAsync`. Use cases are `andThen` chains; one mapper turns domain errors into HTTP status codes | Bonus; small, well-known library |
| Validation | `class-validator` DTOs + global `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`) | Trust boundary |
| API routes and docs | All routes under `/api/v1`; `@nestjs/swagger` public at `/api/docs` | Versioned contract; `/api` lets the SPA and API share one origin |
| Database | DynamoDB, 4 tables: `products`, `customers`, `transactions`, `deliveries`. In-memory adapter for local dev and tests | Free tier, no VPC; no Docker on this PC |
| Money | Integer cents (COP) everywhere. Base and delivery fees come from config | No float errors |
| Stock | Reserved atomically when the transaction is created (conditional write `stock >= qty`), released if the payment fails | No overselling with concurrent buyers |
| Card data | The browser tokenizes the card with the provider's public key. Our API only ever sees the token. The API charges with the private key + integrity signature. In the web app, the card fields live only in the card form's own state, and tokenizing is a plain `fetch`, not an RTK Query call | Card number and CVC never reach our servers, the Redux store, Redux DevTools or the saved progress |
| Checkout settings | `GET /api/v1/checkout/settings` gives the web app the fees, the provider's public key and card token URL, and the two documents to accept (token + PDF link). The web app fetches them again after every order, since each acceptance token works for one charge | Provider config lives in one place (the API's env, SSM in AWS); the fees shown are the ones spec 3 charges |
| Idempotency | `POST /transactions` requires an `Idempotency-Key` (UUID v4), created by the web app on Pay and saved with the progress. The same key and order returns the same transaction (`200`); the same key with another order is `422`. The order number (`YUNO-` + 8 characters) is the provider's one-use reference | Double clicks, retries and refreshes never charge twice, even when a reply is lost |
| Payment status | `GET /transactions/:id` asks the provider while the transaction is `PENDING`: by its charge id, or by the order number when the charge's reply was lost. It finalizes once (conditional write on `PENDING`); only that call creates the delivery or releases the stock. Charges time out after 15 s, reads after 5 s. The web app checks every 2 s for 60 s, then offers "Check again" | Lambda can't poll in the background; webhooks would mean editing the shared sandbox account |
| Frontend | React 19 + Vite 8 + TypeScript, Redux Toolkit + RTK Query | Redux required |
| Navigation | Current step lives in Redux; no router | 5 linear steps |
| Progress on refresh | A store subscriber saves only the `checkout` slice (step, product and quantity, card token + brand + last 4, delivery details, customer id, and the payment's idempotency key and transaction id) to localStorage under `yuno:checkout`, versioned (version 2 since spec 3), with a 30-minute TTL. A refresh mid-payment resends the same key or resumes checking; a payment's result stays until the customer leaves it, and the card token is dropped once approved. The delivery fields are saved as typed, before Continue. Restored only if complete for its step; cleared when the checkout closes. The age is checked only at startup, so an abandoned tab or a closed browser leaves the details in storage until the shop opens again (accepted) | Requirement; card number and CVC are never stored |
| Terms consent | The two "I accept" boxes live in the summary's own state and are never saved; after a refresh the customer ticks them again | Consent belongs to the moment of paying |
| Styling | CSS Modules + design tokens (custom properties), flex / grid, no UI kit | CSS bonus |
| Visual design | "Sampler" direction: cross-stitch on lavender linen, purple thread, products in embroidery hoops. Rules and tokens in `.claude/skills/sampler-design` | Chosen by the user from 6 mockups |
| Fonts | Pixelify Sans (headings) + Hanken Grotesk (body), self-hosted via Fontsource | No third-party font origin in the CSP |
| Images | The owner's photos, cropped square to 960px JPEGs without metadata, converted at build time (`vite-imagetools`) to AVIF and WebP at 1× and 2× for each hoop size. `width` / `height` set, `fetchpriority="high"` on the featured photo, list photos lazy | Fast-images rubric |
| Tests | Jest on both apps with `ts-jest`, `coverageThreshold` 80% global. The API runs as native ESM (Nest 12 is ESM-only); the web app uses jsdom with Node's `fetch` (`jest-fixed-jsdom`) + Testing Library | Required, enforced |
| Lint | ESLint + Prettier | Clean code |
| CI | GitHub Actions on every PR and push to `main`: dependency audit, lint, unit tests with the 80% coverage gate on both apps, and build. From spec 4, also the DynamoDB adapter tests against DynamoDB Local as a service container | Coverage checked on every change; free for public repos |
| CD | On merge to `main`, GitHub Actions runs `cdk deploy` with an IAM role assumed through GitHub OIDC. No AWS keys stored in GitHub; provider keys stay in SSM | Live app always matches `main`; no long-lived credentials |
| Containers | No Docker image for the app. Docker only runs DynamoDB Local inside CI | Lambda runs a zip bundle and the SPA is static files; a container would be a second runtime nobody deploys |
| Infra | AWS CDK (TypeScript): DynamoDB tables + seed, Lambda (NestJS via `@codegenie/serverless-express`) behind API Gateway HTTP API, S3 + CloudFront (OAC) for the SPA | IaC, HTTPS everywhere, always-free tier |
| Secrets | Provider keys in a gitignored `.env` locally; SSM SecureString in AWS, read at cold start | Never in the repo |
| Security | `helmet`; SPA and API on one origin (Vite proxy in dev, CloudFront in AWS) so CORS stays off; `npm audit` in CI; API Gateway throttling, CloudFront response-headers policy (CSP, HSTS, nosniff, frame deny, referrer policy) | OWASP bonus |
| Git | One branch + PR per spec. Agents run read-only git only; the user commits, pushes and merges | User rule (`git-read-only` skill) |
| Naming | The provider's company name never appears in the repo | Assessment rule (local `provider-naming` skill) |
