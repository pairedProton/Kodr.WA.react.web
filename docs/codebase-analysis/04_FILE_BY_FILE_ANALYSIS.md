# 04 — File-by-File Analysis

Every first-party source file in `server/` and `client/` is analysed below, grouped by area.

---

## Part A — Server (`server/`)

### 1. Root & Scripts

#### `server/package.json`
- **Responsibility**: Package manifest for backend.
- **Key Config**: `"type": "module"`, `"main": "./src/server.js"`, `"scripts": { "dev": "nodemon ./src/server.js" }`, `"packageManager": "pnpm@11.24.0"`.
- **Risks**: `morgan` is in `devDependencies` while `server/src/app.js` imports it unconditionally at top level; `nodemon` is in `dependencies` instead of `devDependencies`; no `start`, `lint`, or `test` scripts.

#### `server/create-folder.ps1` & `server/create-folder.sh`
- **Responsibility**: Directory scaffolding scripts for `server/src/`.
- **Important Logic**: Create `config`, `constant`, `database`, `middleware`, `model`, `modules/private/user`, `modules/public/auth`, `repository`, `shared/error`, `shared/utils`, `socket`.
- **Observations**: `modules/private/user` does not currently exist on disk under `server/src/modules/`.

#### `server/chat.excalidraw`
- **Responsibility**: Excalidraw diagram documenting planned data models (`User`, `Group`, `Chat`, `Message`) and a 2-query aggregation plan (find group IDs where user is a member, then fetch chats from `Chat` model).

---

### 2. Entry Points & Bootstrap (`server/src/`)

#### `server/src/server.js`
- **Responsibility**: Application bootstrapper for HTTP, Socket.IO, and MongoDB.
- **Important Logic**:
  - Calls `createApp()`, wraps it in `http.createServer(app)`, creates Socket.IO `Server` with `cors.origin` split by `","` and trimmed, `methods: ["GET", "POST"]`, `credentials: true`.
  - Calls `initSocket(io)`.
  - `startServer()` calls `connectDB().then(() => httpServer.listen(env.PORT, ...)).catch(...)`.
- **Dependencies**: `app.js`, `config/env.js`, `socket.io`, `config/logger.js`, `http`, `database/mongodb.js`, `socket/socket.js`.
- **Edge Cases / Risks**:
  - Calls `env.CORS_ORIGIN.split(",")` at module evaluation time; crashes immediately if `env` is `undefined` (when `envSchema.safeParse` fails) or `CORS_ORIGIN` is absent.
  - `startServer()` swallows DB connection failures after logging; process exits naturally with code 0 instead of non-zero exit code if nothing else keeps the event loop alive.

#### `server/src/app.js`
- **Responsibility**: Configures Express app instance (`export default function createApp()`).
- **Important Logic**: Conditionally attaches `morgan("dev")` if `env.NODE_ENV === "development"`; calls `securityMiddleware(app)` and `googleOAuthMiddleware(app)`; mounts `authRouter` at `/api/auth`; mounts `notFound` and `errorHandlerMiddleware`.
- **Dependencies**: `express`, `config/env.js`, `morgan`, `middleware/security.middleware.js`, `middleware/notFound.middleware.js`, `middleware/errorHandler.middleware.js`, `modules/public/auth/auth.route.js`, `middleware/googleOAuth.middleware.js`.
- **Callers**: `server/src/server.js`.
- **Risks**: Unconditional `import morgan from "morgan"` fails if `devDependencies` are omitted; accesses `env.NODE_ENV` directly without null-check if `env` failed parsing.

---

### 3. Configuration, Constants & Database

#### `server/src/config/env.js`
- **Responsibility**: Loads `.env` (`import "dotenv/config"`) and validates environment variables with Zod (`envSchema`).
- **Exports**: Default export `parsed.data`.
- **Important Logic**: Defines defaults from `appConstant` for `PORT`, `MONGO_URL`, `NODE_ENV`, `LOGGER_LEVEL`, `RATELIMIT_WINDOWMS`, `RATELIMIT`; requires `CORS_ORIGIN`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL`, `REFRESH_TOKEN_SECRET`, `ACCESS_TOKEN_SECRET`, `REDIRECT_URL`. Uses `safeParse(process.env)`.
- **Callers**: `server.js`, `app.js`, `logger.js`, `app.constant.js`, `mongodb.js`, `security.middleware.js`, `googleOAuth.middleware.js`, `auth.middleware.js`, `auth.controller.js`, `auth.service.js`.
- **Bugs / Risks**:
  - On validation failure, logs `parsed.error.message` to `console.log` and **does not throw or exit**. `parsed.data` is `undefined`, causing cryptic `TypeError`s in every importer.
  - Circular import with `constant/app.constant.js`.

#### `server/src/config/logger.js`
- **Responsibility**: Configures and exports the Pino logger instance.
- **Exports**: Default `pino({ level: env.LOGGER_LEVEL, transport: { target: "pino-pretty" } })`.
- **Callers**: `server.js`, `database/mongodb.js`.
- **Risks**: `transport: { target: "pino-pretty" }` relies on `pino-pretty` being installed in production dependencies (it currently is in `dependencies`).

#### `server/src/constant/app.constant.js`
- **Responsibility**: Holds default app config values and `app_config()` dynamic config builder.
- **Exports**:
  - Default object: `{ PORT: 3000, MONGO_URL: "mongodb://localhost:27017", LOGGER_LEVEL: "info", NODE_ENV: "development", RATELIMIT_WINDOWMS: 900000, RATELIMIT: 1000 }`.
  - Named `app_config()`: returns `{ jwt: { accessToken, refreshToken }, cookie: { accessToken, refreshToken } }` conditioned on `env.NODE_ENV === "production"`.
- **Callers**: `config/env.js`, `auth.controller.js`, `auth.service.js`.
- **Risks**:
  - Circular import with `config/env.js` (safe only while `env` is accessed solely inside `app_config()`).
  - Non-production `cookie.accessToken.httpOnly` is `false` (`env.NODE_ENV === "production"`), exposing the access token cookie to `document.cookie` in dev.
  - Non-production `cookie.refreshToken.maxAge` (`60 * 60 * 1000` = 1 hour) mismatches `jwt.refreshToken.expiresIn` (`"1D"` = 24 hours).

#### `server/src/database/mongodb.js`
- **Responsibility**: Database connector.
- **Exports**: Named `connectDB()`.
- **Important Logic**: `await mongoose.connect(env.MONGO_URL); logger.info("mongodb connected");`.
- **Callers**: `server/src/server.js`.
- **Error Handling**: Throws/rejects to caller (`startServer` `.catch()`).

---

### 4. Middleware (`server/src/middleware/`)

#### `server/src/middleware/security.middleware.js`
- **Responsibility**: Registers HTTP security, parsing, compression, and rate-limiting middleware on Express.
- **Exports**: Default `securityMiddleware(app)`.
- **Important Logic**: Applies `helmet()`, `cors({ origin: env.CORS_ORIGIN.split(",").map(...), credentials: true })`, `CookieParser()`, `rateLimit({ windowMs, limit, legacyHeaders: true, message })`, `hpp()`, `compression()`, `express.json({ limit: "3mb" })`, `express.urlencoded({ extended: true, limit: "3mb" })`.
- **Callers**: `server/src/app.js`.
- **Risks**: `env.CORS_ORIGIN.split(",")` throws if `CORS_ORIGIN` is undefined; `legacyHeaders: true` enables deprecated `X-RateLimit-*` headers.

#### `server/src/middleware/googleOAuth.middleware.js`
- **Responsibility**: Initializes Passport and registers Google OAuth 2.0 strategy.
- **Exports**: Default `googleOAuthMiddleware(app)`.
- **Important Logic**: Calls `app.use(passport.initialize())` and `passport.use(new GoogleStrategy({ clientID, clientSecret, callbackURL }, (accessToken, refreshToken, profile, next) => next(null, profile)))`.
- **Callers**: `server/src/app.js`.
- **Notes**: Passes raw Google `profile` to `req.user` without session persistence.

#### `server/src/middleware/auth.middleware.js`
- **Responsibility**: JWT cookie authentication middleware for protected routes.
- **Exports**: Named `AuthMiddleware(req, res, next)`.
- **Important Logic**: Reads `req.cookies.accessToken`, verifies with `jwt.verify(accessToken, env.ACCESS_TOKEN_SECRET)`, sets `req.user = payload`, calls `next()`.
- **Callers**: `auth.route.js` (`GET /api/auth/me`).
- **Bugs / Edge Cases**: Both branches of the `catch` block (`error.name === 'TokenExpiredError'` and `else`) throw `new UnAuthorize("Access token expired")`, masking missing/malformed token errors (`JsonWebTokenError`).

#### `server/src/middleware/notFound.middleware.js`
- **Responsibility**: Fallback handler for unmatched Express routes.
- **Exports**: Default `notFound(req, res, next)`.
- **Behavior**: Returns HTTP `404` `{ success: false, message: "Route not found" }`.

#### `server/src/middleware/errorHandler.middleware.js`
- **Responsibility**: Global Express error handler.
- **Exports**: Default `errorMiddleware(err, req, res, next)`.
- **Important Logic**: Reads `err.message`, `err.name` (unused), `errStatus = err.statusCode || StatusCodes.INTERNAL_SERVER_ERROR`, and calls `buildFailureResponse(res, errMessage, errStatus)`.
- **Risks**: Does not log errors via Pino `logger`, does not inspect `err.details`, and returns `500` for unhandled `jsonwebtoken` or `mongoose` errors that lack `.statusCode`.

---

### 5. Models & Repositories (`server/src/model/`, `server/src/repository/`)

#### `server/src/model/user.model.js`
- **Responsibility**: Mongoose `User` model (`"User"` collection).
- **Fields**: `name` (String, required, trim), `email` (String, required, unique, lowercase, trim), `password` (String, optional). No `timestamps`, no `picture`, no `role`.
- **Callers**: `repository/user.repository.js`.

#### `server/src/model/chat.model.js`
- **Responsibility**: Mongoose `Chat` model (`"Chat"` collection) representing a 1:1 or group conversation reference.
- **Fields**: `type` (`'group' | 'user'`, required), `Id` (ObjectId, required, `refPath: 'type'`), `initials` (String, required), `timestamps: true`.
- **Callers**: None yet.
- **Bug / Risk**: `refPath: 'type'` uses `'group'`/`'user'` while Mongoose models are registered as `'Group'` and `'User'`, which will break `.populate('Id')`.

#### `server/src/model/group.model.js`
- **Responsibility**: Mongoose `Group` model (`"Group"` collection).
- **Fields**: `name` (String, required, trim), `members` (`[ObjectId]` ref `'User'`), `timestamps: true`.
- **Callers**: None yet.

#### `server/src/model/message.model.js`
- **Responsibility**: Mongoose `Message` model (`"Message"` collection).
- **Fields**: `ChatId` (ObjectId ref `'Chat'`, required), `senderId` (ObjectId ref `'User'`, required), `receiverId` (ObjectId ref `'User'`, default `null`), `text` (String, trim, required), `read_status` (Boolean, default `false`), `timestamps: true`.
- **Callers**: None yet.

#### `server/src/repository/user.repository.js`
- **Responsibility**: Data access class `UserRepo` for `User`.
- **Methods**: `create(data)` (`userModel.create(data)`), `findByEmail(email)` (`userModel.findOne({ email }).lean()`).
- **Callers**: `modules/public/auth/auth.service.js`.

---

### 6. Auth Module (`server/src/modules/public/auth/`)

#### `server/src/modules/public/auth/auth.route.js`
- **Responsibility**: Mounts auth endpoints on an Express `Router`.
- **Routes**:
  - `GET /google` -> `passport.authenticate('google', { scope: ['profile', 'email'], prompt: "select_account" })`
  - `GET /google/callback` -> `passport.authenticate('google', { session: false })`, `asyncHandler(authController.GoogleCallback.bind(authController))`
  - `GET /refreshToken` -> `asyncHandler(authController.refreshAccessToken.bind(authController))`
  - `GET /me` -> `AuthMiddleware`, `asyncHandler(authController.getMe.bind(authController))`
- **Callers**: `server/src/app.js` (mounted at `/api/auth`).

#### `server/src/modules/public/auth/auth.controller.js`
- **Responsibility**: `AuthController` bridging HTTP requests/cookies/redirects to `AuthService`.
- **Methods**:
  - `refreshAccessToken(req, res)`: calls `this.authService.RefreshAccessToken(req.cookies.refreshToken)`, sets `"accessToken"` cookie, calls `buildSuccessResponse(res)`.
  - `getMe(req, res)`: returns `buildSuccessResponse(res, "User Verified", req.user)`.
  - `GoogleCallback(req, res)`: calls `this.authService.CreateUser(req.user)`, sets `"refreshToken"` and `"accessToken"` cookies, calls `res.redirect(env.REDIRECT_URL)`.

#### `server/src/modules/public/auth/auth.service.js`
- **Responsibility**: `AuthService` implementing token refresh and OAuth user creation/token issuance.
- **Methods**:
  - `RefreshAccessToken(refreshToken)`: checks `!refreshToken` -> throws `UnAuthorize("Refresh token expired")`; calls `jwt.verify(refreshToken, env.REFRESH_TOKEN_SECRET)`; signs `jwt.sign(payload, env.ACCESS_TOKEN_SECRET)`.
  - `CreateUser(user)`: looks up user by `user.emails[0].value`; creates user if absent; signs `refreshToken` and `accessToken` with `app_config().jwt.*`.
- **Bugs / Risks**:
  - `RefreshAccessToken` passes `jwt.verify` output (containing `exp` & `iat`) directly to `jwt.sign` **without** `app_config().jwt.accessToken` (`expiresIn`), so refreshed access tokens keep the refresh token's `exp`.
  - `RefreshAccessToken` does not catch `TokenExpiredError` / `JsonWebTokenError` from `jwt.verify`, resulting in HTTP 500 instead of HTTP 401.
  - `CreateUser` passes `picture: user.photos[0].value` (dropped by `userSchema`) and reads `result.role` (`undefined`), and indexes `[0]` on `user.emails` and `user.photos` without null guards.

---

### 7. Shared & Socket (`server/src/shared/`, `server/src/socket/`)

#### `server/src/shared/error/app.error.js`
- **Exports**: Default `AppError` (`message`, `statusCode`, `details = ""`, `name = "AppError"`).

#### `server/src/shared/error/notFound.error.js`
- **Exports**: Default `NotFound` extending `AppError` with `StatusCodes.NOT_FOUND` (404). Currently unused.

#### `server/src/shared/error/unAuthorize.error.js`
- **Exports**: Default `UnAuthorize` extending `AppError` with `StatusCodes.UNAUTHORIZED` (401). Used by `AuthMiddleware` and `AuthService`.

#### `server/src/shared/utils/asyncHandler.js`
- **Exports**: Default `asyncHandler = (handler) => (req, res, next) => handler(req, res, next).catch((err) => next(err))`.
- **Edge Case**: Assumes `handler` always returns a Promise; synchronous handlers would throw `.catch is not a function`.

#### `server/src/shared/utils/buildSuccessResponse.js`
- **Exports**: Named `buildSuccessResponse(res, message, data, statusCode)`. Returns `{ success: true, ...(message && { message }), ...(data && { data }) }` with `statusCode || 200`. *(Edge case: falsy `data` like `0`, `false`, or `""` is omitted because of `if (data)`.)*

#### `server/src/shared/utils/buildFailuerResponse.js`
- **Exports**: Named `buildFailureResponse(res, message, statusCode)`. Returns `res.status(statusCode).json({ success: false, message })`. *(Note typo in filename: `buildFailuerResponse.js`.)*

#### `server/src/socket/socket.js`
- **Exports**: Default `initSocket(io)` — currently empty stub.

---

## Part B — Client (`client/`)

### 1. Root & Config

#### `client/package.json`
- **Responsibility**: Frontend manifest (`react` 19, `vite` 8, `@tailwindcss/vite` 4, `react-router` 8, `@tanstack/react-query` 5, `@reduxjs/toolkit`, `react-redux`, `axios`, ESLint 10). Scripts: `dev`, `build`, `lint`, `preview`.

#### `client/vite.config.js`
- **Responsibility**: Configures Vite plugins `react()` and `tailwindcss()`.

#### `client/eslint.config.js`
- **Responsibility**: ESLint flat config ignoring `dist`, applying JS recommended, `react-hooks` flat recommended, and `react-refresh` Vite rules to `**/*.{js,jsx}`.

#### `client/index.html` & `client/src/index.css`
- **Responsibility**: Root HTML document (`#root`, module script `/src/main.jsx`) and Tailwind v4 CSS entry (`@import "tailwindcss";`).

#### `client/README.md` & `client/.gitignore`
- **Responsibility**: Default Vite React template docs and Git ignore rules.

---

### 2. Entry, Layouts, Pages & Components (`client/src/`)

#### `client/src/main.jsx`
- **Responsibility**: Application entry point, router setup, and provider tree.
- **Important Logic**: Creates `createBrowserRouter` with `/` (`AuthLayout` -> index `LoginGoogleScreen`) and `/app` (`AppLayout` -> index `ChatApp`). Renders `QueryClientProvider` -> `Provider` -> `RouterProvider`.
- **Bug / Glitch**: Line 43 has a stray comma after `<RouterProvider router={router} />,` inside JSX, rendering a literal `,` text character.

#### `client/src/layout/auth.layout.jsx`
- **Responsibility**: Wrapper layout for `/` rendering `<Outlet />`.

#### `client/src/layout/app.layout.jsx`
- **Responsibility**: Authenticated app shell. Calls `useAuth()`, renders `<SlideBar />` and `<main className="flex-1"><Outlet /></main>`.

#### `client/src/pages/LoginGoogleScreen.jsx`
- **Responsibility**: Google login UI page. Renders a styled card with an `<a>` tag pointing to `${BACKEND_URL}/auth/google`.

#### `client/src/pages/ChatApp.jsx`
- **Responsibility**: Placeholder page for `/app` index route; currently returns `<></>`.

#### `client/src/component/SlideBar.jsx`
- **Responsibility**: Left sidebar UI displaying chat search, filter tabs (`All`, `Direct`, `Groups`), and a scrollable list of chats.
- **State**: Component-local `activeTab`, `searchQuery`, `selectedChatId`, backed by hardcoded `SAMPLE_CHATS`.
- **Gaps**: No integration with backend APIs, `useAuth`, Redux `store`, or Socket.IO; clicking a chat only highlights it locally.

---

### 3. Hooks, API & Utilities (`client/src/`)

#### `client/src/hook/useAuth.jsx`
- **Responsibility**: React Query hook calling `getMe` under key `["me"]` (`retry: false`, `staleTime: 30m`, `refetchOnWindowFocus: false`).
- **Important Logic**: Logs `data` in `useEffect` and returns `null`.
- **Bugs / Gaps**:
  - Uses `gctime` (lowercase `t`) instead of TanStack Query v5's `gcTime`, so custom GC time is ignored.
  - Does not expose user data, loading state, or dispatch user state to Redux.

#### `client/src/api/auth.api.js`
- **Responsibility**: Defines `getMe = () => api.get("/auth/me")`.

#### `client/src/utils/axios.js`
- **Responsibility**: Configures `axiosInstance` (`baseURL: BACKEND_URL`, `withCredentials: true`) and response interceptor.
- **Important Logic**: On error where `!error.response?.data?.success`:
  - If `errMessage === 'Access token expired'` and `!originalRequest._retry`: sets `_retry = true`, requests `GET ${BACKEND_URL}/auth/refreshToken` with raw `axios` (`withCredentials: true`), and retries `axiosInstance(originalRequest)`. On catch, redirects to `"/"` (if not already on `"/"`).
  - If `errMessage === "Refresh token expired"`: redirects to `"/"` and rejects.
- **Risks**: No refresh mutex/queue for concurrent 401 calls; relies on `BACKEND_URL` containing `/api` prefix and exact error message strings.

#### `client/src/utils/env.js`
- **Responsibility**: Exports `BACKEND_URL = import.meta.env.VITE_BACKEND_URL`.

#### `client/src/utils/queryClient.jsx`
- **Responsibility**: Exports singleton `new QueryClient()`.

#### `client/src/utils/store.js`
- **Responsibility**: Exports Redux Toolkit `configureStore({ reducer: {} })` (empty placeholder).
