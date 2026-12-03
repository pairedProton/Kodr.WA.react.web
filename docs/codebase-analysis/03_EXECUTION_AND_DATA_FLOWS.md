# 03 — Execution and Data Flows

All flows below are traced directly from the inspected source code. Unimplemented/stubbed paths are explicitly noted.

---

## 1. Server Startup Flow

1. **Entry (`server/src/server.js`)**:
   - Imports evaluate `config/env.js` (`dotenv/config` + `envSchema.safeParse(process.env)`), `config/logger.js` (`pino(...)`), and `app.js`.
   - `createApp()` (`server/src/app.js`) instantiates Express and registers:
     1. `morgan("dev")` when `env.NODE_ENV === "development"`
     2. `securityMiddleware(app)` (`helmet`, `cors`, `cookie-parser`, `rateLimit`, `hpp`, `compression`, `express.json`, `express.urlencoded`)
     3. `googleOAuthMiddleware(app)` (`passport.initialize()`, `GoogleStrategy`)
     4. `app.use("/api/auth", authRouter)`
     5. `app.use(notFound)`
     6. `app.use(errorHandlerMiddleware)`
   - `http.createServer(app)` wraps Express; `new Server(httpServer, { cors: ... })` wraps `httpServer` with Socket.IO.
   - `initSocket(io)` (`server/src/socket/socket.js`) is called synchronously (currently a no-op).
2. **DB Connection & HTTP Listen (`startServer()` in `server/src/server.js`)**:
   - Calls `connectDB()` (`server/src/database/mongodb.js`), which awaits `mongoose.connect(env.MONGO_URL)` and logs `"mongodb connected"`.
   - On fulfillment, calls `httpServer.listen(env.PORT, ...)` and logs `{ port: env.PORT }, "server running"`.
   - On rejection, logs `{ error: err }, "error while running server"` and does not start the HTTP listener.

---

## 2. Google OAuth 2.0 Login Flow

```mermaid
sequenceDiagram
    actor User
    participant Client as LoginGoogleScreen.jsx
    participant Server as Express (/api/auth)
    participant Passport as GoogleStrategy
    participant Google as Google OAuth
    participant Service as AuthService
    participant Repo as UserRepo / MongoDB

    User->>Client: Clicks "Continue with Google"
    Client->>Server: Browser navigates to GET ${BACKEND_URL}/auth/google
    Server->>Passport: passport.authenticate('google', { scope: ['profile', 'email'], prompt: 'select_account' })
    Passport-->>User: Redirects to Google consent screen
    User->>Google: Approves account
    Google-->>Server: Redirects to GET /api/auth/google/callback?code=...
    Server->>Passport: passport.authenticate('google', { session: false })
    Passport->>Google: Exchanges code for Google profile
    Passport->>Server: Verify callback next(null, profile) sets req.user
    Server->>Service: AuthController.GoogleCallback -> authService.CreateUser(req.user)
    Service->>Repo: userRepo.findByEmail(user.emails[0].value)
    alt User not found
        Service->>Repo: userRepo.create({ email, picture, name })
        Note right of Repo: User schema lacks picture; Mongoose strips it
    end
    Service->>Service: Signs refreshToken & accessToken JWTs
    Service-->>Server: { accessToken, refreshToken }
    Server-->>User: Sets refreshToken & accessToken cookies + res.redirect(env.REDIRECT_URL)
```

### Detailed Step-by-Step Trace
1. **Trigger**: User clicks `<a href="${BACKEND_URL}/auth/google">` in `client/src/pages/LoginGoogleScreen.jsx`.
2. **OAuth Redirect**: `GET /api/auth/google` (`server/src/modules/public/auth/auth.route.js:10`) invokes `passport.authenticate('google', { scope: ['profile', 'email'], prompt: 'select_account' })`.
3. **OAuth Callback**: Google redirects to `env.GOOGLE_CALLBACK_URL`, hitting `GET /api/auth/google/callback` (`auth.route.js:12`).
4. **Passport Verify**: `googleOAuthMiddleware` (`server/src/middleware/googleOAuth.middleware.js:11`) runs `(accessToken, refreshToken, profile, next) => next(null, profile)`, attaching Google's `profile` object to `req.user` with `{ session: false }`.
5. **Controller & Service**: `asyncHandler` wraps `authController.GoogleCallback.bind(authController)` (`auth.controller.js:21`), which calls `this.authService.CreateUser(req.user)` (`auth.service.js:19`):
   - Queries `this.userRepo.findByEmail(user.emails[0].value)` (`User.findOne({ email }).lean()`).
   - If not found, calls `this.userRepo.create({ email: user.emails[0].value, picture: user.photos[0].value, name: user.displayName })`. *(Verified gap: `userSchema` has no `picture` or `role` fields.)*
   - Builds JWT payload `data = { _id: result._id, email, picture, role: result.role, name }`.
   - Signs `refreshToken` (using `env.REFRESH_TOKEN_SECRET`, `app_config().jwt.refreshToken`) and `accessToken` (using `env.ACCESS_TOKEN_SECRET`, `app_config().jwt.accessToken`).
6. **Cookies & Redirect**: `AuthController.GoogleCallback` sets cookies `"refreshToken"` and `"accessToken"` using `app_config().cookie.*` options, then calls `res.redirect(env.REDIRECT_URL)` (intended to redirect to client `/app`).

---

## 3. Authenticated Session Check & Silent Token Refresh Flow

```mermaid
sequenceDiagram
    actor User
    participant AppLayout as AppLayout / useAuth.jsx
    participant Axios as axiosInstance (axios.js)
    participant Server as Express (/api/auth)
    participant AuthMw as AuthMiddleware
    participant AuthSvc as AuthService

    User->>AppLayout: Visits /app
    AppLayout->>AppLayout: Calls useAuth() -> useQuery(['me'], getMe)
    AppLayout->>Axios: api.get('/auth/me') (withCredentials: true)
    Axios->>Server: GET ${BACKEND_URL}/auth/me (sends cookies)
    Server->>AuthMw: AuthMiddleware(req, res, next)
    alt Valid accessToken cookie
        AuthMw->>AuthMw: jwt.verify(accessToken, ACCESS_TOKEN_SECRET) -> req.user
        AuthMw->>Server: next() -> AuthController.getMe
        Server-->>Axios: 200 { success: true, message: "User Verified", data: req.user }
        Axios-->>AppLayout: Resolves response (useAuth logs data)
    else Missing, invalid, or expired accessToken
        AuthMw-->>Server: Throws UnAuthorize("Access token expired")
        Server-->>Axios: 401 { success: false, message: "Access token expired" }
        Axios->>Server: GET ${BACKEND_URL}/auth/refreshToken (raw axios, withCredentials: true)
        alt Valid refreshToken cookie
            Server->>AuthSvc: AuthService.RefreshAccessToken(req.cookies.refreshToken)
            AuthSvc-->>Server: { accessToken } (re-signed payload without new expiresIn)
            Server-->>Axios: 200 Set-Cookie: accessToken + { success: true }
            Axios->>Server: Retries original request (_retry = true)
        else Missing refreshToken cookie
            AuthSvc-->>Server: Throws UnAuthorize("Refresh token expired")
            Server-->>Axios: 401 { success: false, message: "Refresh token expired" }
            Axios->>AppLayout: catch -> window.location.href = "/"
        else Expired/invalid refreshToken cookie
            AuthSvc--xServer: jwt.verify throws unhandled TokenExpiredError / JsonWebTokenError
            Server-->>Axios: 500 { success: false, message: "..." }
            Axios->>AppLayout: catch -> window.location.href = "/"
        end
    end
```

### Key Observations on This Flow
- **Protected Routes on Client**: `/app` does not have a dedicated route-guard wrapper component yet; protection occurs implicitly when `AppLayout` mounts `useAuth()` -> `getMe()` -> 401 -> failed refresh -> `window.location.href = "/"`.
- **Single-Attempt Guard**: `originalRequest._retry = true` prevents infinite retry loops per request, though there is no concurrent-request refresh queue if multiple queries fail with 401 simultaneously.
- **Unmapped JWT Error in Refresh**: If `req.cookies.refreshToken` exists but is expired/malformed, `AuthService.RefreshAccessToken` does not catch `jwt.verify` errors, so Express `errorHandlerMiddleware` responds with HTTP `500` rather than `401`. The client `catch` block still redirects to `"/"`.

---

## 4. Client UI & Chat Sidebar Flow (`client/src/component/SlideBar.jsx`)

1. `AppLayout` (`client/src/layout/app.layout.jsx`) renders `<SlideBar />` beside `<main><Outlet /></main>` (where `Outlet` renders `ChatApp`, currently `<></>`).
2. `SlideBar` holds `SAMPLE_CHATS` (6 hardcoded user/group objects) and filters them client-side in-memory by:
   - `activeTab` (`"all"`, `"users"`, or `"groups"`)
   - `searchQuery` (case-insensitive substring match on `chat.name`)
3. Clicking a chat row updates `selectedChatId` in local state; no API requests, Redux dispatches, or Socket.IO emissions occur yet.

---

## 5. Error Propagation Flow (`server/`)

1. Synchronous throws in middleware (e.g., `AuthMiddleware`) or rejected promises caught by `asyncHandler` in route handlers propagate to Express error handling.
2. Unmatched routes reach `notFound` (`server/src/middleware/notFound.middleware.js`), which responds directly with HTTP `404` `{ success: false, message: "Route not found" }` (does not call `next(new NotFound(...))`).
3. Errors forwarded to `errorHandlerMiddleware(err, req, res, next)` (`server/src/middleware/errorHandler.middleware.js`) compute `errStatus = err.statusCode || StatusCodes.INTERNAL_SERVER_ERROR` and invoke `buildFailureResponse(res, err.message, errStatus)`, returning `{ success: false, message }`.
