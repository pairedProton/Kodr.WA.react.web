# 02 — Architecture and Dependencies

## 1. Module Dependency Graph

### Server Dependency Flow

```mermaid
flowchart TD
    server["src/server.js"] --> app["src/app.js"]
    server --> env["src/config/env.js"]
    server --> logger["src/config/logger.js"]
    server --> db["src/database/mongodb.js"]
    server --> socket["src/socket/socket.js"]

    app --> env
    app --> sec["src/middleware/security.middleware.js"]
    app --> oauth["src/middleware/googleOAuth.middleware.js"]
    app --> authRoute["src/modules/public/auth/auth.route.js"]
    app --> notFound["src/middleware/notFound.middleware.js"]
    app --> errHandler["src/middleware/errorHandler.middleware.js"]

    env <-->|"Circular import!"| const["src/constant/app.constant.js"]
    logger --> env
    db --> env
    db --> logger
    sec --> env
    oauth --> env

    authRoute --> authCtrl["auth.controller.js"]
    authRoute --> asyncH["shared/utils/asyncHandler.js"]
    authRoute --> authMw["middleware/auth.middleware.js"]

    authCtrl --> authSvc["auth.service.js"]
    authCtrl --> const
    authCtrl --> env
    authCtrl --> okResp["shared/utils/buildSuccessResponse.js"]

    authSvc --> userRepo["repository/user.repository.js"]
    authSvc --> unAuthErr["shared/error/unAuthorize.error.js"]
    authSvc --> env
    authSvc --> const

    userRepo --> userModel["model/user.model.js"]
    authMw --> env
    authMw --> unAuthErr
    errHandler --> failResp["shared/utils/buildFailuerResponse.js"]

    unAuthErr --> appErr["shared/error/app.error.js"]
    notFoundErr["shared/error/notFound.error.js"] --> appErr
```

> **Unreferenced Server Files**: `model/chat.model.js`, `model/group.model.js`, `model/message.model.js`, and `shared/error/notFound.error.js` are currently **not imported anywhere** in `server/src/`.

### Client Dependency Flow

```mermaid
flowchart TD
    main["src/main.jsx"] --> authLayout["layout/auth.layout.jsx"]
    main --> appLayout["layout/app.layout.jsx"]
    main --> login["pages/LoginGoogleScreen.jsx"]
    main --> chatApp["pages/ChatApp.jsx"]
    main --> qc["utils/queryClient.jsx"]
    main --> store["utils/store.js"]
    main --> css["index.css"]

    login --> cEnv["utils/env.js"]
    appLayout --> useAuth["hook/useAuth.jsx"]
    appLayout --> slideBar["component/SlideBar.jsx"]

    useAuth --> authApi["api/auth.api.js"]
    authApi --> axiosUtil["utils/axios.js"]
    axiosUtil --> cEnv
```

---

## 2. Major Components & Layering

### Server Layers
1. **Transport & Bootstrap (`server.js`, `app.js`, `socket/socket.js`)**: Owns HTTP server, Socket.IO server lifecycle, Express middleware pipeline, and database startup gating.
2. **Configuration & Constants (`config/env.js`, `config/logger.js`, `constant/app.constant.js`)**: Owns environment validation, logger creation, default values, and dynamic JWT/cookie settings (`app_config()`).
3. **Middleware (`middleware/*`)**: Owns cross-cutting security headers/CORS/rate-limiting (`security.middleware.js`), Passport Google strategy setup (`googleOAuth.middleware.js`), JWT cookie verification (`auth.middleware.js`), 404 fallback (`notFound.middleware.js`), and error serialization (`errorHandler.middleware.js`).
4. **Feature Modules (`modules/public/auth/*`)**: Strictly separated into route wiring (`auth.route.js`), HTTP transport/cookies/redirects (`auth.controller.js`), and auth business logic (`auth.service.js`).
5. **Data Access (`repository/user.repository.js`, `model/*.model.js`, `database/mongodb.js`)**: Isolates Mongoose calls inside `UserRepo`.
6. **Shared Kernel (`shared/error/*`, `shared/utils/*`)**: Reusable error types and response/async helpers.

### Client Layers
1. **App Root & Providers (`main.jsx`, `utils/queryClient.jsx`, `utils/store.js`)**: Wires React Router, TanStack Query, and Redux Toolkit.
2. **Layouts (`layout/auth.layout.jsx`, `layout/app.layout.jsx`)**: Route shells using `<Outlet />`. `AppLayout` hosts the persistent `SlideBar` and triggers `useAuth()`.
3. **Pages & Components (`pages/*`, `component/SlideBar.jsx`)**: Presentational views; `SlideBar` owns local UI state (`activeTab`, `searchQuery`, `selectedChatId`) and static sample chats.
4. **Hooks & API Client (`hook/useAuth.jsx`, `api/auth.api.js`, `utils/axios.js`, `utils/env.js`)**: Encapsulates server communication, `withCredentials`, and 401 token-refresh orchestration.

---

## 3. Dependency Direction, Business Logic, and State Ownership

- **Dependency Direction**:
  - Server flows top-down: `server.js -> app.js -> routes -> controllers -> services -> repositories -> models`. Cross-cutting config (`env.js`, `app.constant.js`) and `shared/*` are imported horizontally.
  - Client flows top-down: `main.jsx -> layouts/pages -> hooks -> api -> utils/axios -> utils/env`.
- **Where Business Logic Resides**:
  - Currently all backend business logic lives in `AuthService` (`server/src/modules/public/auth/auth.service.js`): user existence check, user creation, JWT signing, and token refresh.
  - Client token-refresh retry logic lives in the Axios response interceptor (`client/src/utils/axios.js`).
- **State Management & Data Ownership**:
  - **Server**: Stateless HTTP (Passport `{ session: false }`, JWTs stored in client cookies). Persistent user state lives in MongoDB (`User` collection).
  - **Client**:
    - Server auth cache intended for TanStack Query (`["me"]` query key in `useAuth.jsx`), though currently unused beyond `console.log(data)`.
    - Global client store (`store.js` via Redux Toolkit) has an empty `reducer: {}`.
    - Sidebar state (`activeTab`, `searchQuery`, `selectedChatId`) is component-local in `SlideBar.jsx`.

---

## 4. External Integrations

1. **Google OAuth 2.0**: Integrated in `server/src/middleware/googleOAuth.middleware.js` (`passport-google-oauth20`) and invoked by `auth.route.js` (`/api/auth/google` and `/api/auth/google/callback`) and `client/src/pages/LoginGoogleScreen.jsx`.
2. **MongoDB**: Connected via `mongoose.connect(env.MONGO_URL)` in `server/src/database/mongodb.js`.

---

## 5. Circular Dependencies & Architectural Risks

### Verified Circular Dependency: `server/src/config/env.js` <-> `server/src/constant/app.constant.js`
- `env.js` line 3 imports `appConstant` (default export) from `../constant/app.constant.js` to supply `.default(...)` values in `envSchema`.
- `app.constant.js` line 1 imports `env` from `../config/env.js` so `app_config()` can inspect `env.NODE_ENV`.
- **Why it does not crash right now**: `app.constant.js` only reads `env.NODE_ENV` inside the `app_config()` function body (evaluated later at request time), not during top-level module initialization.
- **Risk**: Any top-level access to `env` inside `app.constant.js` will trigger an ESM Temporal Dead Zone `ReferenceError` (`Cannot access 'env' before initialization`), depending on which module is imported first.

### Other Architectural Coupling & Risks
- **Strict Coupling on Error Message Strings**: `client/src/utils/axios.js` switches strictly on exact error strings `"Access token expired"` and `"Refresh token expired"` returned by `AuthMiddleware` and `AuthService`. Changing those message strings on the server silently breaks client auto-refresh and login redirection.
- **Unvalidated `parsed.data` Export (`server/src/config/env.js`)**: If any required env var is missing, `envSchema.safeParse` fails, logs to stdout, and exports `undefined` as `env`, crashing modules at import time (`server.js`, `security.middleware.js`, `logger.js`) with `TypeError` instead of a clean startup validation exit.
- **`VITE_BACKEND_URL` Path Coupling**: `client` appends `/auth/...` while `server` mounts `authRouter` under `/api/auth`, requiring `VITE_BACKEND_URL` to include `/api`.
- **Dev Dependency Imported in App Runtime**: `server/src/app.js` statically imports `morgan` (listed under `devDependencies` in `server/package.json`) outside the `if (env.NODE_ENV === 'development')` guard.
- **Missing Client Socket & Error Boundary**: `server` initializes Socket.IO (`io`), while `client` has no `socket.io-client` dependency or socket connection manager.
