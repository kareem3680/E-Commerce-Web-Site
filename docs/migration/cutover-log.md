# Cutover Log

One entry per module, in the order they were ported (leaf modules first). Each module was ported with the legacy
Express app still in the tree. Each was covered by contract tests before the next one started. The legacy
sources were removed in one final commit after every route had a NestJS handler.

Route counts come from `test/contract/route-coverage.e2e-spec.ts` (75 legacy routes in total).

## Baseline

| Commit | Step |
| --- | --- |
| `739199a` | Snapshot: NestJS scaffold next to the legacy Express sources |
| `4a5b0ab` | Legacy sources moved to `src/legacy`; `inventory.md` written |
| `ad0b5a0` | Dependencies; strict TypeScript; `no-explicit-any` as a lint error |
| `3c8d2ee` | Infrastructure: config, Mongoose, error envelope, validation pipe, rate limiting, health, mail (this commit also deleted `inventory.md` by mistake) |
| `44c785d` | `inventory.md` restored |

## Modules

| Module | Commit | Legacy routes | Contract tests | Data changes | Notes |
| --- | --- | --- | --- | --- | --- |
| identity (auth, users, admin, forgetPassword) | `168f636` | auth 5, users 4, admin 6, forgetPassword 3 | `identity.e2e-spec.ts` (21) | None. Legacy bcrypt hashes are still verified and are replaced by scrypt at the next sign-in | Legacy tokens stay valid (same format and secret) |
| catalog (categories, products, reviews) | `b2fe2cc` | categories 5, products 10 (5 nested reviews), reviews 5 | `catalog.e2e-spec.ts` (7) | None | Product hooks moved to `pricing.ts`; rating recompute moved to `ReviewsService` |
| customers (wishlists, addresses), sales (coupons, settings) | `4bfbf11` | wishlists 3, addresses 3, coupons 5, settings 3 | `customers-and-sales.e2e-spec.ts` (8) | None | Coupons became admin-only (D-12) |
| sales (carts, orders, Paymob) | `45a31c2` | carts 6, orders 6 | `carts-and-orders.e2e-spec.ts` (13), `migrations.e2e-spec.ts` (1) | **Run `npm run migrate` once**: drops the non-partial `paymobOrderId` index on `carts` (D-18) | Webhook needs `PAYMOB_HMAC_SECRET` or it rejects every call (D-06). Orders use a MongoDB transaction: needs a replica set |
| affiliates (affiliates, accountants) | `821f96f` | affiliates 6, accountants 5 | `affiliates.e2e-spec.ts` (9) | None | Registration changes the role in the same transaction |

## Global cutover

| Commit | Step |
| --- | --- |
| `56d1aa7` | `route-coverage.e2e-spec.ts`: every legacy route resolves to a NestJS handler (no "Can not find this route") |
| `49eaf44` | No `express` imports left in `src` (filter and middleware use `HttpAdapterHost` and `node:http`) |
| `d6040e5` | `npm run seed` creates the first admin; `.env.example` matches the validated config |
| `3438599` | `src/legacy` removed with its build, lint and format exclusions |

## Deployment checklist

1. Set the new or renamed variables (see `inventory.md` §5): `MONGODB_URI`, `JWT_ACCESS_EXPIRE`, `SMTP_URL`,
   `MAIL_FROM`, `BASE_URL`, `PAYMOB_HMAC_SECRET`.
2. MongoDB must be a replica set (or Atlas) for transactions.
3. Build, then `npm run migrate` once against the target database, then start.
4. Point Paymob's transaction callback at `POST /api/v1/orders/webhook-paymob`.
5. Health checks: liveness `GET /health`, readiness `GET /ready`.

## Rollback

The schema is unchanged except for the cart index. To go back to the legacy app, check out a commit before
`3438599`. Recreate the legacy unique index on `carts.paymobOrderId` only if the old code must run again. Doing
so restores defect D-18: only one cart without a Paymob order can exist.
