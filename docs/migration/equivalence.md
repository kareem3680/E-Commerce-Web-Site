# Express → NestJS Equivalence

Companion to [`inventory.md`](inventory.md), the frozen legacy contract. This file records how each part of
the legacy Express 5 + Mongoose 8 backend is provided by the NestJS application, the decisions behind each one,
and every place where the behavior was deliberately changed.

The legacy contract was frozen as e2e contract tests (`test/contract/*.e2e-spec.ts`). The route list is
asserted by `route-coverage.e2e-spec.ts`, which fails if any of the 75 legacy routes has no NestJS handler.

## 1. Versions

| Package | Version |
| --- | --- |
| Node.js | 26.14 (development machine) |
| TypeScript | 6.0.3, `strict`, `noUncheckedIndexedAccess`, `noImplicitAny` |
| `@nestjs/core`, `common`, `platform-express`, `testing` | 12.6.3 |
| `@nestjs/mongoose` / `mongoose` | 12.0.2 / 9.13.2 |
| `@nestjs/config` / `zod` | 12.1.1 / 4.6.7 |
| `@nestjs/authentication` / `@nestjs/authorization` | 1.0.0 / 1.0.0 |
| `@nestjs/mail` | 1.0.0 |
| `@nestjs/throttler` | 6.8.0 |
| `@nestjs/terminus` | 12.2.0 |
| `@nestjs/observe` | 0.3.30 |
| `class-validator` / `class-transformer` | 0.15.1 / 0.5.1 |
| Vitest / `mongodb-memory-server` | 4.1 / 11.4 |

## 2. Framework decisions

Each row names the capability, the documentation section it follows, the approach, and any deviation.

| Capability | Documentation | Approach | Deviation / reason |
| --- | --- | --- | --- |
| Database | data/mongodb (`@nestjs/mongoose`) | `MongooseModule.forRootAsync` in `shared/database`; `@Schema`/`@Prop` classes in `<feature>/entities`; models injected only into repositories | MongoDB + Mongoose kept, as the charter requires |
| Transactions | data/mongodb (connection), Mongoose `connection.transaction` | `UnitOfWork.run(work)` wraps `connection.transaction`; repositories accept the `ClientSession` | Needs a replica set (tests use `MongoMemoryReplSet`; see the Docker compose file) |
| Configuration | application/configuration | `ConfigModule` with a Zod schema (`config/env.schema.ts`); the app refuses to start on invalid env | — |
| Validation | application/validation (class-validator through `ValidationPipe`) | `RequestValidationPipe` extends `ValidationPipe` with `whitelist: true` and reshapes errors into the legacy `{ errors: [...] }` body | class-validator kept rather than Standard Schema: the legacy error body lists per-field messages, which class-validator DTOs reproduce one-to-one |
| Errors | overview/exception-filters | One global filter (`common/filters/http-exception.filter.ts`) maps `HttpException`, Mongoose validation / cast errors and duplicate keys to the legacy envelopes; replies through `HttpAdapterHost` | — |
| Authentication | security/authentication (`@nestjs/authentication`) | Global guard; `LegacyJwtAuthProvider` verifies the legacy token format (HS256 `{ userId, iat, exp }` with `JWT_SECRET` as given) and loads the user on every request; `@Public()` opens routes | The task fixes the token format and secret, so the provider is custom (the documented path for a fixed format). `JwtSigner`/`JwtVerifier` come from `@nestjs/authentication`, not `@nestjs/jwt` |
| Passwords | security/authentication (`PasswordHasher`) | New hashes are scrypt; legacy bcrypt hashes are still verified and replaced at the next sign-in. Every check runs both comparisons (one against a dummy hash), so timing does not reveal accounts | `bcryptjs` kept only to verify existing hashes |
| Authorization | security/authorization (`@nestjs/authorization`) | `RolesPolicy` with `@Can(RolesPolicy, '<role>')`; `@Can.Anyone()` for routes open to any signed-in user; deny by default | — |
| Rate limiting | security/rate-limiting (`@nestjs/throttler`) | Global `ThrottlerGuard`, `THROTTLE_TTL`/`THROTTLE_LIMIT` (legacy 50 per 15 min per IP); health and the Paymob webhook skip it | In-memory storage: one budget per instance (same as legacy) |
| Health | reliability/terminus | `GET /health` (liveness, no dependencies) and `GET /ready` (Mongo ping), outside the `api/v1` prefix | — |
| Email | application/mail (`@nestjs/mail`) | `SmtpTransport` (pooled) in production, `LogMailTransport` with bodies hidden elsewhere, `InMemoryMailTransport` in tests | — |
| Observability | `@nestjs/observe` | `ObserveModule` + `ObserveInstrument`; structured JSON console logs in production with redaction | App is not linked yet (no `OBSERVE_APP_KEY`): telemetry unverified |
| Security headers, compression, CORS, body limit | middleware, security/helmet, security/cors | `helmet()`, `compression()`, `enableCors` (`ALLOWED_ORIGINS`, else `*` like legacy), JSON body 50 kb | — |
| Lifecycle | fundamentals/lifecycle-events | `enableShutdownHooks()`; keep-alive 65 s / headers 66 s for load balancers | — |
| Request id | middleware | `request-id.middleware.ts` echoes/sets `x-request-id` | — |

## 3. Global behavior

| Legacy | NestJS |
| --- | --- |
| `express.json({ limit: '50kb' })` | `app.useBodyParser('json', { limit: '50kb' })` |
| `trust proxy 1` | `TRUST_PROXY` (default `1`) |
| `cors()` | `enableCors`, origins from `ALLOWED_ORIGINS`, every origin when unset |
| `hpp({ whitelist })` | List queries take the last value of a repeated parameter and only accept whitelisted fields (`common/query/list-query.ts`) |
| `express-rate-limit` 50 / 15 min / IP, 429 body | `@nestjs/throttler`; the filter keeps the legacy 429 body |
| `compression()` | `compression()` |
| `morgan('dev')` | Nest `ConsoleLogger` (JSON in production) |
| 404 `Can not find this route: <url>` | Same message from the filter (no `stack`, no `error`) |
| `{ status, error, message, stack }` | `{ status, message }`: stack and raw error removed (D-01) |
| express-validator `{ errors: [...] }` | Same shape from `RequestValidationPipe` and the filter |

## 4. Middleware and helpers

| Legacy | NestJS |
| --- | --- |
| `authController.protect` | `LegacyJwtAuthProvider` behind the global authentication guard |
| `authController.allowedTo(...roles)` | `@Can(RolesPolicy, role)` |
| `validatorMiddleware` + `validators/*` | DTOs in `<feature>/dto` + global `RequestValidationPipe` |
| `errorMiddleware`, `utils/apiError.js` | `HttpExceptionFilter`, `ApiError`, `RequestValidationException` |
| `utils/apiFeatures.js` | `common/query/list-query.ts` (whitelisted filter/sort/fields, escaped keyword) |
| `controllerHandler.js` generic CRUD | One service + repository per feature, same response shapes |
| `utils/sendEmail.js` (nodemailer per send) | `shared/email` (`@nestjs/mail`, pooled transport) |
| `utils/createToken.js` | `modules/identity/credentials/access-token.service.ts` |
| `google-auth-library` | `GoogleIdTokenVerifier` (`JwtVerifier` against Google's JWKS, issuer and audience checked) |
| axios Paymob calls | `sales/payments/paymob.client.ts` (`fetch`, 10 s timeout, Zod-validated responses) |

## 5. Routes

All routes keep the `/api/v1` prefix, method, path, status code and body shape listed in `inventory.md`.
The modules that implement them:

| Legacy router | NestJS module |
| --- | --- |
| `auth` | `identity/auth` |
| `forgetPassword` | `identity/password` |
| `admin` | `identity/users` (`AdminUsersController`) |
| `users` | `identity/users` (`MeController`) |
| `categories`, `products`, `reviews` | `catalog/*` |
| `wishlists`, `addresses` | `customers/*` |
| `coupons`, `settings`, `carts`, `orders` | `sales/*` (+ `sales/payments`) |
| `affiliates`, `accountants` | `affiliates/*` |

## 6. Models, indexes, hooks and refs

Collection names, field names and refs are unchanged, so existing data is read as-is.

| Model | Indexes | Hooks / virtuals → where they live now |
| --- | --- | --- |
| User | `email` unique (kept) | pre-save bcrypt → `PasswordService` (scrypt, bcrypt still verified); post-init/post-save `profileImage` prefix → `UserPresenter` at response time (D-25) |
| Category | `name` unique (kept) | — |
| Product | none (kept) | pre-save `priceAfterDiscount` → `catalog/products/pricing.ts`; virtual `reviews` kept on the schema; pre-find populate → explicit populate in `ProductsRepository` |
| Review | none (kept) | post-save / post-findOneAndDelete rating recompute → `ReviewsService` after each write; pre-find populate user → `ReviewsRepository` |
| Coupon | `code` unique (kept) | — |
| Cart | `paymobOrderId` unique → **partial** unique `paymobOrderId_unique_when_set` (D-18); new index on `user` | — |
| Order | new partial unique `paymobOrderId`, new `{ customer: 1, createdAt: -1 }` | pre-find populate → `OrdersRepository` |
| Setting | `key` unique (kept) | — |
| Affiliate | `referralCode` unique (kept); new index on `user` | — |
| CommissionPayoutRequest | none (kept) | — |

The cart index change needs `npm run migrate` once on existing databases (`src/migrations/cart-paymob-order-index.ts`
drops the old non-partial index; Mongoose creates the new one). The migration is covered by
`test/contract/migrations.e2e-spec.ts`.

## 7. Deliberate behavior changes

### 7.1 Legacy defects (IDs from `inventory.md`)

| ID | Decision |
| --- | --- |
| D-01 | Error bodies are `{ status, message }` (or the `errors` array); stacks are logged, never returned |
| D-02 | `UserPresenter.sanitize` removes password hash, reset and 2FA fields from every user response |
| D-03 | DTOs list the accepted fields; the pipe strips the rest (`whitelist: true`). Admin update can't set the password |
| D-04 | `updateMyPassword` filters by `{ _id }` |
| D-05 | `GET /orders` returns the caller's orders; admins and accountants see all |
| D-06 | Webhook requires a valid Paymob HMAC (SHA-512, constant-time compare). Without `PAYMOB_HMAC_SECRET` it rejects every call. It is idempotent per Paymob order |
| D-07 | Codes come from `crypto.randomInt`, are stored as SHA-256, expire after 10 minutes and are single-use. With `email`, 5 wrong attempts clear the code. The legacy code-only path is still accepted (see 8) |
| D-08 | Cart routes resolve the cart by owner; another user's cart id is a 404 |
| D-09 | The review author is always the signed-in user |
| D-10 | Only the author updates a review (others get 403); author or admin deletes; `user`/`product` cannot be changed |
| D-11 | Address delete is scoped to the caller's addresses |
| D-12 | All coupon routes are admin-only |
| D-13 | `applyCoupon` requires `code` |
| D-14 | Affiliate orders are read from the affiliate's commission entries |
| D-15 | **Kept as legacy**: the payout request validates the amount and creates no record (decision pending, see 8) |
| D-16 | Payout requests follow `pending → approved/rejected`, `approved → paid` (compare-and-set); other moves are 409 |
| D-17 | The paid-orders report lists every order with `isPaid: true` and their revenue |
| D-18 | Partial unique index on carts plus a migration that drops the old index |
| D-19 | Invalid or expired tokens are 401 with the legacy message |
| D-20 | 2FA codes are hashed, expire in 5 minutes, allow 5 attempts, are single-use. `resend-2FA` only works while a password-verified sign-in is pending |
| D-21 | Only whitelisted fields are filtered or sorted; the keyword is regex-escaped; `results`/pagination count the filtered set |
| D-22 | An unknown product is a 404; quantity must be an integer ≥ 1 |
| D-23 | Google sign-in requires `email_verified` |
| D-24 | Mongoose validation errors become 400 `errors` bodies, cast errors 400, and duplicate keys that slip past the service checks 409 |
| D-25 | The URL prefix is applied only when presenting, never stored |

### 7.2 Status and shape normalizations

These are contract changes that the contract tests pin. All of them correct a status code that contradicted the
error, or remove internal data:

| Route | Legacy | Now |
| --- | --- | --- |
| Duplicate name/email on create (users, categories, coupons, reviews) | 404 for some duplicates | 400 `errors` body |
| Review update by a non-author | 401 | 403 |
| Reset password with mismatched confirmation | 403 | 400 `errors` body |
| `PUT /settings/:id` for a missing setting | 200 `{ setting: null }` | 404 |
| Cash order / checkout with an empty cart | order with zero total | 400 `Cart is empty` |
| Concurrent change to the same cart | last write wins | retried 3 times, then 409 |
| Every response | includes `__v` | `__v` removed |
| Review create | user id | populated `{ user: { name } }` like the other review responses |
| Product `reviews` virtual | populated `title product` | `[{ title }]` (the legacy shape could not be observed: the app could not run) |
| Orders | shipping address not stored | `shippingAddress` persisted on the order |

## 8. Open decisions (recorded, not changed)

These need a product owner's decision. The code keeps the legacy behavior until then:

1. **Reset-code verification without an email** (D-07). The legacy code-only path is kept, so clients don't
   break. It can't count attempts per user. Recommendation: require `email` on `verifyResetCode` and
   `resetCode` on `resetPassword`.
2. **Payout requests create no record** (D-15). Recommendation: create a `pending` request and reserve the amount.
3. **Stock is not reserved or decremented on order.** Only `sold` is incremented (legacy). Overselling is possible.
4. **Cart price snapshot uses `price`, not `priceAfterDiscount`** (legacy). Product discounts don't reach the cart.
5. **No unique index on `affiliates.user` or `reviews { user, product }`.** Duplicates are prevented in the
   services, but a concurrent race can still create one. Adding the indexes needs a duplicate scan on existing
   data first.
6. **The paid-orders report is unbounded** (same as the legacy intent). Pagination would change the response shape.

## 9. Conflicts with `init-str.yml`

`init-str.yml` was used as a shape reference only. Where it conflicts with the NestJS documentation or with this
codebase, the documentation and the legacy contract win:

| `init-str.yml` | Decision | Reason |
| --- | --- | --- |
| `identity/companies`, `shared/tenant`, `company-context.guard`, `add-company-id.script` | Not created | The legacy system has no tenants or companies. Isolation here is per user and is enforced in the services and repositories. Adding tenancy would be a new business model |
| `@nestjs/passport`, `passport-jwt`, `jwt.strategy.ts`, `@nestjs/jwt`, `jwt.config.ts` | `@nestjs/authentication` | First-party package that the docs recommend; it provides the global guard, `@Public`, `@CurrentUser` and `JwtSigner`/`JwtVerifier` |
| `refresh-token.dto.ts` | Not created | The legacy API issues one access token; refresh tokens would be a new API |
| `shared/cache`, `redis.config.ts`, `cache-manager`, `redis` | Not created | No cached reads in the legacy code. The charter forbids adding cache backends without a need |
| `winston`, `nest-winston` | Nest `ConsoleLogger` + `@nestjs/observe` | The built-in logger does JSON and redaction; Observe covers telemetry |
| `sanitize.pipe`, `sanitize.middleware`, `sanitize-html`, `dompurify` | Not created | The API stores and returns JSON, never renders HTML. Validation whitelists fields; the list query whitelists operators (no NoSQL injection) |
| `base.repository.ts` | Not created | Per-feature repositories expose only the queries each feature needs, so ownership filters can't be bypassed by a generic method |
| `axios`, `lodash`, `moment`, `uuid`, `joi` | Not installed | `fetch`, the standard library and Zod cover these needs |
| `@nestjs/schedule` | Not installed | No scheduled work exists |
| Empty placeholder files (`New-Item ... -Force`) | Not created | The charter forbids empty placeholders |
