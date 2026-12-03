# 06 — Error Handling and Security

---

## 1. Error Handling Architecture (`server/`)

### Custom Error Classes (`server/src/shared/error/`)
- **`AppError` (`app.error.js`)**: Extends `Error`. Constructor `(message, statusCode, details = "")` sets `this.statusCode`, `this.details`, and `this.name = "AppError"`.
- **`NotFound` (`notFound.error.js`)**: Extends `AppError` with `StatusCodes.NOT_FOUND` (`404`). *(Currently unused anywhere in the codebase.)*
- **`UnAuthorize` (`unAuthorize.error.js`)**: Extends `AppError` with `StatusCodes.UNAUTHORIZED` (`401`). Used by `AuthMiddleware` and `AuthService.RefreshAccessToken`.

### Async Wrapper (`server/src/shared/utils/asyncHandler.js`)
- `asyncHandler = (handler) => (req, res, next) => handler(req, res, next).catch((err) => next(err))`.
- Wraps async controller methods in `auth.route.js`.
- Note: Express `5.2.1` handles rejected async route promises natively, so `asyncHandler` is redundant for async functions and unsafe if passed a synchronous function that does not return a Promise.

### 404 & Global Error Middleware
- **`notFound` (`server/src/middleware/notFound.middleware.js`)**: Registered after routes in `app.js`; sends `404` `{ success: false, message: "Route not found" }`.
- **`errorHandlerMiddleware` (`server/src/middleware/errorHandler.middleware.js`)**: Registered last in `app.js`.
  - Reads `err.message`, `err.name` (unused), and `errStatus = err.statusCode || StatusCodes.INTERNAL_SERVER_ERROR`.
  - Calls `buildFailureResponse(res, errMessage, errStatus)` (`server/src/shared/utils/buildFailuerResponse.js`), returning `{ success: false, message }`.
  - **Gaps**:
    - Does not log errors to Pino (`logger.error`).
    - Does not map `jsonwebtoken` (`TokenExpiredError`, `JsonWebTokenError`), Mongoose `ValidationError`/`CastError`, or Mongo duplicate key (`11000`) errors to 4xx status codes.
    - Exposes raw `err.message` on `500` errors to HTTP clients (including internal/library error text).

### Client Error Handling (`client/src/utils/axios.js`)
- Axios response interceptor checks `error.response?.data?.message` and `error.response?.data?.success`.
- Handles `"Access token expired"` (attempts silent refresh once) and `"Refresh token expired"` (redirects to `"/"`).
- All other errors reject to the caller (`useQuery` in `useAuth.jsx`, which currently has `retry: false` and no `onError` UI state or React ErrorBoundary).

---

## 2. Authentication, JWTs & Cookie Behavior

### Token Creation (`AuthService.CreateUser`, `server/src/modules/public/auth/auth.service.js`)
- Payload: `{ _id, email, picture, role, name }` (`role` is `undefined` as `User` schema has no `role`).
- Secrets: `env.ACCESS_TOKEN_SECRET` and `env.REFRESH_TOKEN_SECRET`.
- TTLs (`app_config().jwt` in `server/src/constant/app.constant.js`):
  - `accessToken.expiresIn`: `"1H"` in `production`, `"15S"` otherwise.
  - `refreshToken.expiresIn`: `"30D"` in `production`, `"1D"` otherwise.

### Token Refresh (`AuthService.RefreshAccessToken`)
- Verifies `refreshToken` with `env.REFRESH_TOKEN_SECRET`.
- **Verified Bugs**:
  1. Passes the decoded `jwt.verify` payload directly to `jwt.sign(payload, env.ACCESS_TOKEN_SECRET)` **without** stripping `iat`/`exp` and **without** `app_config().jwt.accessToken`. The refreshed `accessToken` therefore keeps the `refreshToken`'s `exp` timestamp instead of getting a fresh short-lived TTL.
  2. Does not wrap `jwt.verify` in `try/catch`; an expired or invalid refresh token throws `TokenExpiredError` / `JsonWebTokenError`, causing a `500` response instead of `401` `"Refresh token expired"`.

### Token Verification (`AuthMiddleware`, `server/src/middleware/auth.middleware.js`)
- Reads `req.cookies.accessToken` and runs `jwt.verify(accessToken, env.ACCESS_TOKEN_SECRET)`.
- Attaches decoded payload to `req.user`.
- **Quirk / Gap**: Catch block returns `new UnAuthorize("Access token expired")` for **both** `TokenExpiredError` and all other errors (e.g., missing cookie or invalid signature). As a result, unauthenticated requests without any cookie trigger the client's `/auth/refreshToken` retry flow unnecessarily.

### Cookie Configuration (`app_config().cookie` in `server/src/constant/app.constant.js`)
- **`accessToken` cookie**:
  - `httpOnly`: `env.NODE_ENV === "production"` (`false` in development, `true` in production).
  - `secure`: `env.NODE_ENV === "production"`.
  - `sameSite`: `"lax"`.
  - `maxAge`: `3600000` (1 hour) in production, `15000` (15 seconds) otherwise.
- **`refreshToken` cookie**:
  - `httpOnly`: `true`.
  - `secure`: `env.NODE_ENV === "production"`.
  - `sameSite`: `"lax"`.
  - `maxAge`: `30 * 24 * 60 * 60 * 1000` (30 days) in production, `60 * 60 * 1000` (1 hour) otherwise *(note mismatch with 1-day JWT TTL in non-production)*.

---

## 3. Implemented vs. Missing Security Protections

### Implemented (`server/src/middleware/security.middleware.js` & `server/src/server.js`)
- **HTTP Headers**: `helmet()` with default configuration.
- **CORS**: Express `cors` configured with `origin: env.CORS_ORIGIN.split(",").map(s => s.trim())` and `credentials: true`. Socket.IO configures matching `origin`, `credentials: true`, and `methods: ["GET", "POST"]`.
- **Rate Limiting**: Global `express-rate-limit` using `env.RATELIMIT_WINDOWMS` (default 15 min) and `env.RATELIMIT` (default 1000 requests), with `legacyHeaders: true`.
- **HTTP Parameter Pollution**: `hpp()` middleware.
- **Body Limits**: `express.json({ limit: "3mb" })` and `express.urlencoded({ extended: true, limit: "3mb" })`.
- **Compression & Cookies**: `compression()` and `cookie-parser`.

### Missing / Unverified Protections
- **No Input Validation on Routes**: `zod` is used only for `env.js`; no request body/query/params validation middleware exists yet (no POST/PUT routes exist yet either).
- **No Logout / Token Revocation**: There is no `/logout` endpoint to clear cookies or revoke refresh tokens in DB/blacklist.
- **No CSRF Token Protection**: Relies solely on `sameSite: "lax"` cookies and CORS origin checks. Note `GET /api/auth/refreshToken` mutates state (issues cookie) via `GET`, though it only relies on cookie credentials and does not return tokens in JSON body.
- **No Socket.IO Authentication**: `initSocket(io)` is empty; no handshake auth middleware exists yet for WebSockets.
- **Rate Limiter Trust Proxy**: `app.set("trust proxy", ...)` is not configured; behind a reverse proxy, `express-rate-limit` would bucket all clients under the proxy IP.
- **Dev `httpOnly: false` on `accessToken`**: Access token cookie is readable by JS in non-production environments.
- **Env Validation Fail-Open Export**: `server/src/config/env.js` uses `safeParse` without aborting on failure, exporting `undefined`.
