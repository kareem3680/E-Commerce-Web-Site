# Project Memory

Durable engineering facts for contributors. Verified against the code on 2026-12-12; current code wins over this
file when they disagree, and this file should then be corrected.

## Stack

- NestJS 12.6 (ESM: relative imports end in `.js`; no `__dirname`), TypeScript 6 strict with
  `noUncheckedIndexedAccess`; Node.js 26.
- MongoDB through `@nestjs/mongoose` 12 / Mongoose 9. **Replica set required** (transactions).
- First-party Nest packages: authentication, authorization, config (Zod schema), mail, throttler, terminus,
  observe. Validation is class-validator through a subclass of `ValidationPipe`.
- Tests: Vitest (`vi.fn()`), unit specs beside the code, e2e contract tests in `test/contract` against
  `MongoMemoryReplSet`. Lint: oxlint `--type-aware`, `no-explicit-any` is an error. Format: Prettier.

## Layout and layering

- `src/modules/<domain>/<feature>/`: `*.controller.ts` → `*.service.ts` → `*.repository.ts`, plus `dto/`,
  `entities/*.schema.ts`, and pure helpers with their own `*.spec.ts` (e.g. `pricing.ts`, `order-totals.ts`,
  `payout-transitions.ts`).
- Domains: `identity`, `catalog`, `customers`, `sales`, `affiliates`. `shared/` holds infrastructure modules,
  `common/` holds framework-level helpers (filter, pipes, list query, validators).
- **Mongoose models are injected only into repositories.** Repositories return `Lean<T>` plain objects
  (`shared/database/lean.ts`) and take an optional `ClientSession`.
- Multi-document writes go through `UnitOfWork.run(session => …)` (`connection.transaction`).
- A module exports its repository or service only when another module needs it (e.g. `CartsModule` exports
  `CartsRepository` for orders).

## API contract conventions

- Prefix `api/v1` (health routes `/health`, `/ready` excluded).
- Response shapes kept from the legacy Express app: create 201 `{ data }`; list
  `{ results, paginationResult, data }`; delete 202 `{ msg: 'document Deleted Successfully' }`; get 404
  `No document For This id : <id>`; update/delete 404 `No document For This Id : <id>` (capital I).
- Errors: validation `{ errors: [{ type: 'field', value, msg, path, location }] }` via
  `RequestValidationException`; everything else `{ status: 'fail' | 'error', message }` via `ApiError`;
  both rendered by `common/filters/http-exception.filter.ts`. Never return stacks.
- Invalid ObjectId params use `ParseObjectIdPipe(message)` with the legacy message for that route.
- List endpoints use `common/query/list-query.ts` with a per-resource whitelist of filter/sort/search fields.
- `test/contract/route-coverage.e2e-spec.ts` lists all 75 legacy routes: a route removed or renamed fails it.

## Security model

- Global authentication guard; `@Public()` opens a route. `LegacyJwtAuthProvider` verifies the legacy token
  (`HS256 { userId, iat, exp }`, `JWT_SECRET`), loads the user each request, rejects inactive users and tokens
  issued before `changedPasswordAt`.
- Authorization: `@Can(RolesPolicy, '<role>')` or `@Can.Anyone()`; a route without either is denied.
  Roles: admin, accountant, seller, customer, affiliate (policy also has combined abilities such as
  `customerOrAffiliate`).
- Ownership comes from `@CurrentUser()`, never from the body or a client-supplied id: carts, addresses,
  wishlists, reviews and orders are filtered by the caller.
- Passwords: scrypt via `PasswordHasher`; legacy bcrypt verified and rehashed at sign-in.
  One-time codes (2FA, reset): `crypto.randomInt`, stored as SHA-256, TTL, attempt limit, single use.
- Paymob webhook: HMAC-SHA512 over Paymob's field list, constant-time compare, fails closed without
  `PAYMOB_HMAC_SECRET`, idempotent through the partial unique `orders.paymobOrderId` index.
- Rate limit: `@nestjs/throttler`, in memory (per instance).

## Data rules

- Product `priceAfterDiscount` is computed in `pricing.ts` (the legacy pre-save hook).
- Review writes recompute the product's `ratingsAverage`/`ratingsQuantity` in `ReviewsService`.
- Carts use optimistic concurrency (filter on `updatedAt`, retry 3 times, then 409).
- Orders: the cart is deleted and the order created in one transaction; `sold` is incremented with `$inc`.
  Totals use the `taxes` and `shipping` settings (missing setting → 500).
- Payout requests follow `payout-transitions.ts` with compare-and-set updates.
- Data migrations live in `src/migrations`, are idempotent, and run with `npm run migrate`.

## Operations

- Config is validated at startup (`src/config/env.schema.ts`); `.env.example` documents every variable.
- `npm run seed` creates the first admin from `ADMIN_*`.
- Docker: `Dockerfile` (multi-stage, non-root) and `docker-compose.yml` (API + single-node replica set).
  There is no CI workflow in the repository (removed on request); run `typecheck`, `lint`, `format:check`,
  `test`, `test:e2e:cov` locally.
- Observability: `@nestjs/observe` is wired but sends nothing until `OBSERVE_APP_KEY` is set
  (`npx @nestjs/observe link`).

## Open decisions (awaiting owner)

Listed in `docs/migration/equivalence.md` §8: reset-code path without email, payout requests not recorded,
stock not reserved, cart price ignores product discount, missing unique indexes on `affiliates.user` and
`reviews { user, product }`, unbounded paid-orders report.

## Commit conventions

Conventional commits (`feat(scope)`, `fix`, `docs`, `build`, `test`, `chore`), one per task. No assistant or
tool attribution in commits, trailers or files.
