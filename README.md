# E-Commerce Website API

Backend for an online shop: catalog, carts, orders with cash or Paymob payment, coupons, reviews, wishlists,
addresses, affiliates and accountant payouts.

Built with NestJS 12 and TypeScript (strict, ESM) on MongoDB through Mongoose. The API keeps the contract of the
original Express backend; see [docs/migration](docs/migration) for the mapping and the deliberate changes.

## Requirements

- Node.js 26
- MongoDB running as a **replica set** (orders and affiliate registration use transactions). Atlas works as-is.
  Locally, use the Docker Compose stack below or start `mongod --replSet rs0` and run `rs.initiate()` once.

## Getting started

```bash
npm ci
cp .env.example .env    # then fill in the values
npm run build
npm run migrate         # once per database: index fix-ups (idempotent)
npm run seed            # creates the first admin from ADMIN_* (skipped when one exists)
npm run start:dev
```

The API listens on `PORT` (8000 by default) under `/api/v1`.

### Docker

```bash
cp .env.example .env    # the api service reads it
docker compose up -d --build
docker compose run --rm api node dist/migrations/run.js
docker compose run --rm api node dist/seed.js
```

The image is multi-stage. It runs as the non-root `node` user with production dependencies only, and has a
health check. Compose adds a single-node MongoDB replica set on a private volume. MongoDB's port is not published.

## Configuration

Every variable is validated at startup (`src/config/env.schema.ts`); the app refuses to start on invalid values.
[`.env.example`](.env.example) documents each one. The main ones:

| Variable | Purpose |
| --- | --- |
| `MONGODB_URI` | Replica-set connection string. TLS is on by default in production (`MONGODB_TLS`) |
| `JWT_SECRET`, `JWT_ACCESS_EXPIRE` | Access-token signing key (≥ 32 bytes recommended) and lifetime |
| `MAIL_TRANSPORT`, `SMTP_URL`, `MAIL_FROM` | `smtp` (required in production) or `log` (development: logs recipient and subject only) |
| `THROTTLE_TTL`, `THROTTLE_LIMIT`, `TRUST_PROXY` | Per-IP rate limit and the number of proxies in front of the app |
| `ALLOWED_ORIGINS` | CORS origins (comma-separated); every origin when unset |
| `BASE_URL` | Public URL used to build profile image URLs |
| `PAYMOB_*` | Paymob checkout; `PAYMOB_HMAC_SECRET` is required for the payment webhook |
| `GOOGLE_CLIENT_ID` | Enables Google sign-in |
| `OBSERVE_APP_KEY`, `OBSERVE_APP_SECRET` | NestJS Observe telemetry; written by `npx @nestjs/observe link` |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | First admin for `npm run seed` |

## Scripts

| Command | What it does |
| --- | --- |
| `npm run start:dev` | Watch mode |
| `npm run build` / `npm run start:prod` | Compile to `dist` / run it |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | oxlint with type-aware rules (`no-explicit-any` is an error) |
| `npm run format` / `npm run format:check` | Prettier |
| `npm test` | Unit tests (Vitest) |
| `npm run test:e2e` | Contract tests against the real app and an in-memory MongoDB replica set |
| `npm run test:e2e:cov` | The same with coverage thresholds |
| `npm run migrate` | Idempotent data migrations |
| `npm run seed` | First admin account |

The first e2e run downloads a MongoDB binary (~500 MB) into `~/.cache/mongodb-binaries`.

## Architecture

```
src/
  config/          env schema (Zod)
  common/          error filter, validation pipe, list-query parser, shared validators
  shared/          database (Mongoose, UnitOfWork), email, health, rate limit
  modules/
    identity/      auth (sign-up, 2FA sign-in, Google), users, password reset, credentials
    catalog/       categories, products, reviews
    customers/     wishlists, addresses
    sales/         coupons, settings, carts, orders, payments (Paymob)
    affiliates/    affiliates, accountants (payout requests)
  migrations/      data migrations (npm run migrate)
test/contract/     e2e contract tests
```

Each feature follows controller → service → repository. Mongoose models are used only in repositories. Request
bodies are class-validator DTOs and unknown fields are stripped.

Authentication is `@nestjs/authentication`: every route requires a token unless it is marked public.
Authorization is `@nestjs/authorization` with role policies, and routes are denied unless they declare who may
call them.

## API

All routes are under `/api/v1`. Send the token as `Authorization: Bearer <token>`.
A Postman collection is provided: [E-Commerce_Postman_Collection.json](E-Commerce_Postman_Collection.json).
Set `mainHost` and the id variables. Sign-up, 2FA verification, Google sign-in and password reset store the
returned token in `JWT`.

### Errors

| Case | Body |
| --- | --- |
| Validation | `{ "errors": [{ "type": "field", "value", "msg", "path", "location" }] }` (400) |
| Other errors | `{ "status": "fail" \| "error", "message" }` |
| Unknown route | 404 `Can not find this route: <url>` |
| Rate limit | 429 `Too many requests from this IP, please try again later.` |

### List queries

| Feature | Example |
| --- | --- |
| Pagination | `?page=2&limit=20` (max 100) |
| Sorting | `?sort=-createdAt,price` |
| Field selection | `?fields=title,price` |
| Filtering | `?category=<id>` (only fields each resource allows) |
| Ranges | `?price[gte]=100&price[lte]=1000` |
| Date range | `?from=2025-01-01&to=2025-12-31` |
| Search | `?keyword=iphone` |

Responses: `{ results, paginationResult, data }`.

### Health

| Endpoint | Method | Description |
| --- | --- | --- |
| `/health` | GET | Liveness (no dependencies) |
| `/ready` | GET | Readiness (MongoDB ping) |

### Authentication

| Endpoint | Method | Description |
| --- | --- | --- |
| `/auth/signUp` | POST | Register; returns the user and a token |
| `/auth/signUp-google` | POST | Sign in or register with a Google `idToken` |
| `/auth/logIn` | POST | Checks the password and emails a 6-digit code |
| `/auth/verify-2FA` | POST | `{ email, OTP }` → token (code valid 5 minutes, 5 attempts) |
| `/auth/resend-2FA` | POST | New code for a pending sign-in |

### Password reset

| Endpoint | Method | Description |
| --- | --- | --- |
| `/forgetPassword/sendResetCode` | POST | Emails a reset code (valid 10 minutes) |
| `/forgetPassword/verifyResetCode` | POST | `{ email, resetCode }` |
| `/forgetPassword/resetPassword` | PUT | `{ email, resetCode, newPassword, confirmNewPassword }` → token |

### Users (signed in)

| Endpoint | Method | Description |
| --- | --- | --- |
| `/users/getMyData` | GET | Current user |
| `/users/updateMyData` | PUT | Name, email, phone, profile image |
| `/users/updateMyPassword` | PUT | Change password; returns a new token |
| `/users/deactivateMyUser` | DELETE | Deactivate the account |

### Admin (admin)

| Endpoint | Method | Description |
| --- | --- | --- |
| `/admin` | POST | Create a user |
| `/admin` | GET | List users |
| `/admin/{userId}` | GET | Get a user |
| `/admin/{userId}` | PUT | Update a user (name, email, phone, image, role, active) |
| `/admin/changePassword` | PUT | Change a user's password |
| `/admin/{userId}` | DELETE | Delete a user |

### Categories, products, reviews

Reads are public; writes to categories and products are admin-only.

| Endpoint | Method | Description |
| --- | --- | --- |
| `/categories` | POST / GET | Create / list |
| `/categories/{id}` | GET / PUT / DELETE | Get / update / delete |
| `/products` | POST / GET | Create / list |
| `/products/{id}` | GET / PUT / DELETE | Get / update / delete |
| `/reviews` | POST / GET | Create (customer; one review per product) / list |
| `/reviews/{id}` | GET / PUT / DELETE | Get / update (author) / delete (author or admin) |
| `/products/{productId}/reviews` | POST / GET | The same, scoped to a product |
| `/products/{productId}/reviews/{id}` | GET / PUT / DELETE | The same, scoped to a product |

### Wishlists and addresses (customer)

| Endpoint | Method | Description |
| --- | --- | --- |
| `/wishlists` | POST / GET | Add `{ productId }` / list |
| `/wishlists/{productId}` | DELETE | Remove |
| `/addresses` | POST / GET | Add / list |
| `/addresses/{id}` | DELETE | Remove |

### Coupons (admin)

| Endpoint | Method | Description |
| --- | --- | --- |
| `/coupons` | POST / GET | Create `{ code, discount, expire: "MM/DD/YYYY" }` / list |
| `/coupons/{id}` | GET / PUT / DELETE | Get / update / delete |

### Carts (customer)

| Endpoint | Method | Description |
| --- | --- | --- |
| `/carts` | GET | Current cart |
| `/carts` | POST | Add `{ productId, color }` |
| `/carts/applyCoupon` | PUT | Apply `{ code }` |
| `/carts/{cartItemId}` | PUT | Set `{ quantity }` |
| `/carts/{cartItemId}` | DELETE | Remove an item |
| `/carts` | DELETE | Clear the cart |

### Orders

Statuses: `pending`, `Approved`, `delivered`, `cancelled`.

| Endpoint | Method | Description |
| --- | --- | --- |
| `/orders/{cartId}` | POST | Cash order from the caller's cart (customer) |
| `/orders/checkout-session/{cartId}` | GET | Paymob payment URL for the caller's cart (customer) |
| `/orders/webhook-paymob` | POST | Paymob transaction callback (HMAC-verified; creates the paid order once) |
| `/orders` | GET | Own orders; admins and accountants see all |
| `/orders/{orderId}` | PUT | Update `status` / `isPaid` (admin) |
| `/orders/{orderId}` | DELETE | Delete (admin) |

### Settings (admin)

| Endpoint | Method | Description |
| --- | --- | --- |
| `/settings` | POST / GET | Add `{ key, value }` / list (`taxes`, `shipping`, … used by orders) |
| `/settings/{id}` | PUT | Update `{ value }` |

### Affiliates

| Endpoint | Method | Description |
| --- | --- | --- |
| `/affiliates/register` | POST | Become an affiliate (customer); returns a referral code |
| `/affiliates/dashboard` | GET | Clicks, conversions, commission (affiliate) |
| `/affiliates/commissions` | GET | Commission entries (affiliate) |
| `/affiliates/orders` | GET | Orders that earned commission (affiliate) |
| `/affiliates/track-click/{referralCode}` | POST | Public click counter |
| `/affiliates/request-payout` | POST | Request a payout (affiliate; minimum 50) |

### Accountants (accountant)

Payout requests move `pending → approved | rejected`, then `approved → paid`. Any other move is rejected with 409.

| Endpoint | Method | Description |
| --- | --- | --- |
| `/accountants/commission-requests` | GET | Payout requests |
| `/accountants/commission-requests/{requestId}/review` | PUT | `{ action: "approved" \| "rejected", notes }` |
| `/accountants/commission-requests/{requestId}/pay` | PUT | Mark an approved request as paid |
| `/accountants/affiliate-commissions` | GET | Commission report |
| `/accountants/paid-orders` | GET | Paid orders and revenue |

## Documentation

- [docs/migration/inventory.md](docs/migration/inventory.md): the legacy contract and the defects found in it
- [docs/migration/equivalence.md](docs/migration/equivalence.md): Express → NestJS mapping, decisions, deliberate changes
- [docs/migration/cutover-log.md](docs/migration/cutover-log.md): per-module cutover, deployment checklist, rollback
- [docs/dependency-report.md](docs/dependency-report.md): versions, audit findings, proposed upgrades
- [docs/PROJECT_MEMORY.md](docs/PROJECT_MEMORY.md): conventions and decisions for contributors
