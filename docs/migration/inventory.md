# Legacy Inventory (Express 5 + Mongoose 8, commit `0e231eb`)

Source of truth for the migration. Legacy code lived in `src/legacy/` until the global cutover (commit `3438599`); it is in git history before that commit.
All routes are mounted under `/api/v1`. "Auth" = `protect` (Bearer JWT `{ userId }`, user must exist and be
`active`, token `iat` must be after `changedPasswordAt`). "Roles" = `allowedTo(...)`.

The legacy app could not be run during the migration: its npm dependencies had already been removed from
`package.json` and it is CommonJS inside an ESM package. The contract below is therefore derived from the code
and frozen as e2e contract tests (`test/contract/*.e2e-spec.ts`), not recorded from a running server.

## 1. Global behavior

| Concern | Legacy | Notes |
| --- | --- | --- |
| Body parser | `express.json({ limit: '50kb' })` | |
| Trust proxy | `app.set('trust proxy', 1)` | |
| CORS | `cors()` (every origin) | |
| HPP | `hpp({ whitelist: [price, sold, quantity, ratingsAverage, ratingsQuantity] })` | |
| Rate limit | 50 requests / 15 min / IP on `/api`, 429 `{ status: 'fail', message: 'Too many requests from this IP, please try again later.' }` | |
| Compression | `compression()` | |
| Logging | `morgan('dev')` when `NODE_ENV=development` | |
| 404 | `{ status: 'fail', error, message: 'Can not find this route: <url>', stack }` | |
| Errors | `{ status: 'fail'|'error', error: <err>, message, stack }` with `err.statusCode` or 500 | Leaks stack traces (D-01) |
| Validation errors | `{ errors: [{ type, value, msg, path, location }] }`, status 400 or the rejected object's `statusCode` | |

## 2. Routes

Response shapes use `{data}` = the Mongoose document serialized with `toJSON()`.
Generic handlers (`controllerHandler.js`):

- create → 201 `{ data }`
- getAll → 200 `{ results, paginationResult: { currentPage, limit, numberOfPages, next?, prev? }, data }`
- getSpecific → 200 `{ data }`, 404 `No document For This id : <id>`
- update → 200 `{ data }` (strips `password` from body, `Object.assign` + `save()`), 404 `No document For This Id : <id>`
- delete → 202 `{ msg: 'document Deleted Successfully' }`, 404 `No document For This Id : <id>`

### auth — `/auth`

| Method | Path | Auth | Validation | Handler behavior | Response |
| --- | --- | --- | --- | --- | --- |
| POST | `/logIn` | public | email, password (bcrypt compare in validator; 400 `E-Mail or password is wrong`) | 403 if inactive; 6-digit OTP (5 min) stored on user, emailed | 200 `{ message }` |
| POST | `/signUp` | public | name 3–32, email unique (400), password ≥ 6 = passwordConfirmation, phone EG/SA optional | create user | 201 `{ data: {id,name,email}, token }` |
| POST | `/signUp-google` | public | none | verify Google idToken; 400 if email used by password account; create or reuse | 200 `{ data, token }` |
| POST | `/verify-2FA` | public | email, OTP 6 digits | 404 unknown user, 400 expired, 401 wrong | 200 `{ data, token }` |
| POST | `/resend-2FA` | public | email | 404 unknown, 403 inactive; new OTP | 200 `{ message }` |

### forgetPassword — `/forgetPassword`

| Method | Path | Auth | Validation | Behavior | Response |
| --- | --- | --- | --- | --- | --- |
| POST | `/sendResetCode` | public | email | 404 unknown; 6-digit code (sha256 stored, 10 min); 500 when mail fails | 200 `{ status, message }` |
| POST | `/verifyResetCode` | public | resetCode | user found by code hash **only** (D-07); 401 invalid | 200 `{ status }` |
| PUT | `/resetPassword` | public | email, newPassword ≥ 6 = confirmNewPassword (403 mismatch) | 404 unknown, 400 not verified | 200 `{ status, message, token }` |

### admin — `/admin` (Auth, role `admin`)

| Method | Path | Validation | Response |
| --- | --- | --- | --- |
| PUT | `/changePassword` | currentPassword (admin's own), newPassword ≥ 6 = newPasswordConfirm, target `email` | 200 `{ data: user }` (D-02) |
| GET | `/` | — | getAll (keyword searches `name`) |
| POST | `/` | name unique 3–32, email unique, password ≥ 6 = passwordConfirmation, phone, profileImage | create |
| GET | `/:id` | mongoId | getSpecific |
| PUT | `/:id` | mongoId exists, name unique, email unique, phone | update (any field except password: D-03) |
| DELETE | `/:id` | mongoId | delete |

### users — `/users` (Auth, any role)

| Method | Path | Behavior | Response |
| --- | --- | --- | --- |
| GET | `/getMyData` | current user | 200 `{ data }` (D-02) |
| PUT | `/updateMyData` | name, email, phone, profileImage (validator mounted after handler: never ran) | 200 `{ data }` |
| PUT | `/updateMyPassword` | currentPassword, newPassword ≥ 6 = newPasswordConfirm; `findOneAndUpdate(req.user._id, …)` (D-04) | 200 `{ data, token }` |
| DELETE | `/deactivateMyUser` | `active = false` | 200 `{ message: 'Deactivated Success' }` |

### categories — `/categories`

| Method | Path | Auth | Notes |
| --- | --- | --- | --- |
| GET | `/` | public | getAll, keyword on `name` |
| POST | `/` | admin | name 3–32 (schema max 30), slug, image |
| GET | `/:id` | public | getSpecific |
| PUT | `/:id` | admin | update |
| DELETE | `/:id` | admin | delete |

### products — `/products`

| Method | Path | Auth | Notes |
| --- | --- | --- | --- |
| GET | `/` | public | getAll, keyword on `title`/`description` |
| POST | `/` | admin | title ≥ 3, description, quantity, price rounded up to a multiple of 5, priceAfterDiscount, colors, category exists, ratings |
| GET | `/:id` | public | getSpecific |
| PUT | `/:id` | admin | update |
| DELETE | `/:id` | admin | delete |
| * | `/:productId/reviews/...` | | nested review routes (mergeParams) |

Every product query auto-populates `category` (`name`) and the virtual `reviews` (`title`); `toJSON` includes virtuals (`id`, `reviews`).

### reviews — `/reviews` and `/products/:productId/reviews`

| Method | Path | Auth | Notes |
| --- | --- | --- | --- |
| GET | `/` | public | getAll filtered by `productId` when nested (404 if product missing) |
| POST | `/` | customer | title?, rating 1–5, `user`/`product` from body or params (D-09), one review per user+product (404 status) |
| GET | `/:id` | public | getSpecific (user populated: `name`) |
| PUT | `/:id` | customer | owner only (401), rating required |
| DELETE | `/:id` | any authenticated | ownership checked only for role `user`, which does not exist (D-10) |

Review save/delete recomputes `product.ratingsAverage` and `ratingsQuantity`.

### coupons — `/coupons`

| Method | Path | Auth | Notes |
| --- | --- | --- | --- |
| GET | `/` | admin | getAll |
| POST | `/` | admin | code 8 chars uppercased, unique; discount 1–100; expire `MM/DD/YYYY` in the future |
| GET | `/:id` | **public** (D-12) | getSpecific |
| PUT | `/:id` | admin | update |
| DELETE | `/:id` | admin | delete |

### wishlists — `/wishlists` (Auth, customer)

| Method | Path | Notes | Response |
| --- | --- | --- | --- |
| GET | `/` | populated products | 200 `{ status, results, data }` |
| POST | `/` | productId must exist (404) | 200 `{ status, message, data: [ids] }` |
| DELETE | `/:id` | product must exist (404) | 200 `{ status, message, data: [ids] }` |

### addresses — `/addresses` (Auth, customer)

| Method | Path | Notes | Response |
| --- | --- | --- | --- |
| GET | `/` | | 200 `{ status, results, data }` |
| POST | `/` | alias 3–10, details 10–40, phone EG/SA, country, postalCode, city | 200 `{ status, message, data }` |
| DELETE | `/:id` | existence checked in **any** user's addresses (D-11) | 200 `{ status, message, data }` |

### carts — `/carts` (Auth, customer)

| Method | Path | Notes | Response |
| --- | --- | --- | --- |
| GET | `/` | 404 when no cart | 200 `{ status, results, data }` |
| POST | `/` | productId, color; price snapshot = `product.price`; same product+color increments quantity | 200 `{ status, results, message, data }` |
| DELETE | `/` | delete cart | 202 `{ status, message }` |
| PUT | `/applyCoupon` | code optional (D-13), discount rounded up to a multiple of 5 | 200 `{ status, results, message, data }` |
| PUT | `/:id` | item id, quantity (unvalidated) | 200 `{ status, results, message, data }` |
| DELETE | `/:id` | item id | 200 `{ status, message, data }` |

Cart total = `ceil(Σ price × quantity / 5) × 5`; any change clears `totalPriceAfterDiscount`.

### orders — `/orders`

| Method | Path | Auth | Notes |
| --- | --- | --- | --- |
| POST | `/webhook-paymob` | **public, unsigned** (D-06) | paid TRANSACTION → order from cart by `paymobOrderId`, user by billing email |
| GET | `/` | any authenticated | filter only for role `user`, which does not exist (D-05) |
| POST | `/:id` | customer | cash order from cart `:id` with **no owner check** (D-08); taxes % and shipping from settings; stock `$inc`; cart deleted → 201 `{ message: 'Order complete', data }` |
| GET | `/checkout-session/:id` | customer | Paymob auth → order → payment key; cart `:id` with no owner check (D-08) → 200 `{ message: 'success', data: { iframeURL } }` |
| PUT | `/:id` | admin | `isPaid` → paid now; `status` (delivered sets `deliveredAt`) → 200 `{ message, data }` |
| DELETE | `/:id` | admin | delete |

Every order query auto-populates `customer` (`name email addresses`) and `items.product` (`title imageCover`).

### affiliates — `/affiliates`

| Method | Path | Auth | Notes |
| --- | --- | --- | --- |
| POST | `/register` | customer, affiliate | 400 if exists; referral code (8 chars); role → `affiliate` → 201 `{ message, referralCode }` |
| GET | `/dashboard` | affiliate | `{ referralCode, totalClicks, totalConversions, totalCommission, recentCommissions }` |
| GET | `/commissions` | affiliate | `{ commissions }` |
| GET | `/orders` | affiliate | queries the **Affiliate** model by `referralCodeUsed` (D-14) → `{ orders }` |
| POST | `/track-click/:referralCode` | public | `totalClicks += 1` (read-modify-write) → `{ message: 'Click tracked' }` |
| POST | `/request-payout` | affiliate | 404 if `totalCommission < 50`; **creates nothing** (D-15) → `{ message }` |

### accountants — `/accountants` (Auth, accountant)

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/commission-requests` | all requests, affiliate.user populated → `{ requests }` |
| PUT | `/commission-requests/:requestId/review` | action `approved|rejected`, notes; no state check (D-16) → `{ message, request }` |
| PUT | `/commission-requests/:requestId/pay` | → `paid` from any state (D-16) → `{ message, request }` |
| GET | `/paid-orders` | `status: 'paid'` (not in enum), `totalAmount` (no such field) (D-17) → `{ totalRevenue, count, orders }` |
| GET | `/affiliate-commissions` | report per affiliate → `{ report }` |

### settings — `/settings` (Auth, admin)

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/` | 200 `{ status, data }` |
| POST | `/` | `create(req.body)` unvalidated → 201 `{ setting }` |
| PUT | `/:id` | value → 200 `{ message, setting }` (null when missing) |

## 3. Models (collections)

| Model | Fields | Indexes | Hooks / virtuals | Refs |
| --- | --- | --- | --- | --- |
| User (`users`) | name (3–30, req), slug, email (req, unique, lowercase), password (bcrypt, cost 8), changedPasswordAt, passwordResetCode (sha256), passwordResetCodeExpiresAt, passwordResetCodeVerified, twoFactorCode (Number, plaintext), twoFactorExpires, phone, profileImage, role (admin/accountant/seller/customer/affiliate, default customer), active (default true), wishlist [Product], addresses [{ id, alias, phone, details, country, city, postalCode }], googleId, timestamps | email unique | pre-save bcrypt; post-init/post-save prefix `profileImage` with `${BASE_URL}/users/` | Product |
| Category (`categories`) | name (3–30, unique), slug, image, timestamps | name unique | — | |
| Product (`products`) | title (3–100), slug, description (10–500), quantity (≥ 1), sold, price (≤ 250000), discountPercentage (0–100), priceAfterDiscount, colors, imageCover (req), images, category (req), ratingsAverage (1–5), ratingsQuantity, timestamps | — | pre-save `priceAfterDiscount = ceil(price × (1 − discount/100))`; virtual `reviews`; pre-find populate | Category, Review |
| Review (`reviews`) | title, rating (1–5, req), user (req), product (req), timestamps | — | post-save / post-findOneAndDelete recompute product ratings; pre-find populate user name | User, Product |
| Coupon (`coupons`) | code (unique, trim), discount (0–100), expire | code unique | — | |
| Cart (`carts`) | cartItems [{ product, quantity (1), color, price }], user, totalPrice, totalPriceAfterDiscount, paymobOrderId (unique, **not sparse**: D-18), timestamps | paymobOrderId unique | — | Product, User |
| Order (`orders`) | customer, items [...], cartPrice, taxes, shipping, totalOrderPrice, paymentMethod (cash on delivery/online payment/Paymob), isPaid, paidAt, status (pending/Approved/delivered/cancelled), deliveredAt, timestamps | — | pre-find populate customer + items.product | User, Product |
| Setting (`settings`) | key (unique), value (Mixed), timestamps | key unique | — | |
| Affiliate (`affiliates`) | user (req), referralCode (unique), totalClicks, totalConversions, totalCommission, commissions [{ order, amount, createdAt }], timestamps | referralCode unique | — | User, Order |
| CommissionPayoutRequest (`commissionpayoutrequests`) | affiliate (req), amount (req), status (pending/approved/rejected/paid), reviewedBy, notes, timestamps | — | — | Affiliate, User |

## 4. External integrations

| Integration | Legacy implementation | Credentials |
| --- | --- | --- |
| SMTP email (OTP, reset code) | nodemailer transport created per send | `Email_HOST`, `Email_PORT`, `Email_SECURE`, `EMAIL_USER`, `EMAIL_PASSWORD`, `EMAIL_FROM` |
| Google sign-in | `google-auth-library` `verifyIdToken` | `GOOGLE_CLIENT_ID` |
| Paymob | axios: `/api/auth/tokens`, `/api/ecommerce/orders`, `/api/acceptance/payment_keys`, iframe URL; webhook | `PAYMOB_API_KEY`, `PAYMOB_INTEGRATION_ID`, `PAYMOB_IFRAME_ID` |

## 5. Environment variables

| Legacy | New (`.env.example`) |
| --- | --- |
| `PORT` | `PORT` |
| `NODE_ENV` | `NODE_ENV` |
| `MONGO_URI` | `MONGODB_URI` |
| `JWT_SECRET` | `JWT_SECRET` |
| `JWT_EXPIRE_IN` | `JWT_ACCESS_EXPIRE` |
| `Email_HOST/PORT/SECURE`, `EMAIL_USER/PASSWORD` | `SMTP_URL` |
| `EMAIL_FROM` | `MAIL_FROM` |
| `BASE_URL` | `BASE_URL` (added) |
| `GOOGLE_CLIENT_ID` | `GOOGLE_CLIENT_ID` |
| `PAYMOB_*` | `PAYMOB_*` + `PAYMOB_HMAC_SECRET` (added, D-06) |

## 6. Mapping

| Legacy | NestJS |
| --- | --- |
| `routes/authRoute.js`, `controller/authController.js` | `modules/identity/auth` (`AuthController`, `AuthService`, `LegacyJwtAuthProvider`) |
| `routes/forgetPasswordRoute.js` | `modules/identity/password` |
| `routes/adminRoute.js` | `modules/identity/users` (`AdminUsersController`) |
| `routes/userRoute.js` | `modules/identity/users` (`MeController`) |
| `routes/addressRoute.js` | `modules/customers/addresses` |
| `routes/wishlistRoute.js` | `modules/customers/wishlists` |
| `routes/categoryRoute.js` | `modules/catalog/categories` |
| `routes/productRoute.js` | `modules/catalog/products` |
| `routes/reviewRoute.js` | `modules/catalog/reviews` |
| `routes/couponRoute.js` | `modules/sales/coupons` |
| `routes/cartRoute.js` | `modules/sales/carts` |
| `routes/orderRoute.js` | `modules/sales/orders` (+ `payments/paymob`) |
| `routes/settingRoute.js` | `modules/sales/settings` |
| `routes/affiliateRoute.js` | `modules/affiliates/affiliates` |
| `routes/accountantRoute.js` | `modules/affiliates/accountants` |
| `models/*.js` | `<feature>/entities/*.schema.ts` (`@nestjs/mongoose` `@Schema`/`@Prop`) |
| `utils/apiFeatures.js` | `common/query/list-query.ts` |
| `utils/apiError.js`, `middleWares/errorMiddleware.js` | `common/filters/http-exception.filter.ts` |
| `middleWares/validatorMiddleware.js` + `validators/*` | class-validator DTOs + global `ValidationPipe` |
| `utils/sendEmail.js` | `shared/email` (`@nestjs/mail`) |
| `utils/createToken.js` | `modules/identity/credentials/access-token.service.ts` (`JwtSigner`/`JwtVerifier` from `@nestjs/authentication`) |

## 7. Defects found in the legacy code

Each defect has a decision in `equivalence.md` ("Deliberate behavior changes").

| ID | Severity | Defect |
| --- | --- | --- |
| D-01 | High | Error responses include `stack` and the raw error object |
| D-02 | Critical | User responses (`getMyData`, admin routes, `updateMyPassword`, `changePassword`) include the password hash, reset-code hash and 2FA code |
| D-03 | High | Admin update and generic update `Object.assign` the whole body (mass assignment of any field) |
| D-04 | Critical | `updateMyPassword` calls `findOneAndUpdate(req.user._id, …)` with a bare id as the filter |
| D-05 | Critical | `GET /orders` returns every customer's orders: the filter checks role `user`, which does not exist |
| D-06 | Critical | Paymob webhook is unauthenticated: anyone can post a "paid" transaction and create paid orders |
| D-07 | Critical | `verifyResetCode` looks up any user by code alone, and `resetPassword` only checks a flag; codes from `Math.random()`, no attempt limit |
| D-08 | Critical | Cash order and checkout session use cart `:id` without an owner check (IDOR: order or pay for another user's cart, and delete it) |
| D-09 | High | Review create accepts `user` from the body (impersonation) |
| D-10 | High | Any authenticated user can delete any review; any customer can change `user`/`product` of their review |
| D-11 | Medium | Address delete checks existence in any user's addresses |
| D-12 | Medium | `GET /coupons/:id` is public and exposes coupon codes |
| D-13 | High | `applyCoupon` without `code` applies the first non-expired coupon |
| D-14 | Low | Affiliate orders query the Affiliate model (always empty) |
| D-15 | Medium | Payout request creates no request |
| D-16 | High | Commission request review and payment have no state transitions (rejected → paid) |
| D-17 | Medium | Paid-orders report filters on a status and field that do not exist (always empty) |
| D-18 | High | `carts.paymobOrderId` unique but not sparse: only one cart without a Paymob order can exist |
| D-19 | High | Invalid/expired JWT returns 500 (thrown `JsonWebTokenError`) |
| D-20 | High | `logIn` 2FA code stored in plaintext; no attempt limit; `resend-2FA` sends a sign-in code to any email without a prior password check |
| D-21 | Medium | List filtering passes raw query keys to MongoDB (`$regex` search unescaped: ReDoS); pagination counts the whole collection, not the filtered set |
| D-22 | Medium | `addProductToCart` with an unknown product throws a 500; quantity update is unvalidated |
| D-23 | Low | Google sign-in does not require `email_verified` |
| D-24 | Medium | Unhandled Mongoose validation errors and duplicate keys become 500s |
| D-25 | Low | `profileImage` URL prefix applied on load and save (double prefix when a loaded user is saved) |
