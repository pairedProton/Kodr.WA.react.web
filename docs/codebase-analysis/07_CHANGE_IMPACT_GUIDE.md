# 07 — Change Impact Guide

Recommendations below are derived strictly from the existing module boundaries and observed code behavior.

---

## Common Feature-Change Scenarios

### Scenario 1: Fixing/Updating User Profile Fields (e.g., `picture`, `role`) or Auth JWT Claims
- **Files to Modify**:
  - `server/src/model/user.model.js` (add `picture`, `role`, `timestamps` if needed)
  - `server/src/modules/public/auth/auth.service.js` (`CreateUser` payload & `RefreshAccessToken` payload sanitization/TTL)
  - `client/src/hook/useAuth.jsx` / Redux slice under `client/src/utils/` (if storing user profile in client state)
- **Affected Dependencies**: `AuthController.getMe`, `AuthMiddleware` (`req.user` shape), `client/src/api/auth.api.js` callers.
- **Regression Risks**: Changing error message strings `"Access token expired"` or `"Refresh token expired"` in `AuthMiddleware` or `AuthService` will break the `switch (errMessage)` in `client/src/utils/axios.js`.
- **Verification**: Exercise `GET /api/auth/google` -> callback -> `GET /api/auth/me` -> wait past `accessToken` expiry (`15S` in dev) -> confirm `GET /api/auth/refreshToken` issues a new `accessToken` with the intended short expiry.

### Scenario 2: Adding New Private REST APIs (Chats, Groups, Messages)
- **Existing Conventions**:
  - Scaffolding scripts (`server/create-folder.ps1`, `server/create-folder.sh`) establish `server/src/modules/private/<feature>/` alongside `server/src/repository/`.
  - Follow the `auth` module pattern: `<feature>.route.js` -> `<feature>.controller.js` -> `<feature>.service.js` -> `repository/<feature>.repository.js` -> `model/<feature>.model.js`.
- **Files to Modify / Create**:
  - Fix `server/src/model/chat.model.js` `refPath` mismatch (`'group'`/`'user'` vs `'Group'`/`'User'`) before populating `Chat.Id`.
  - Create repositories in `server/src/repository/` and modules in `server/src/modules/private/`.
  - Protect routes with `AuthMiddleware` (`server/src/middleware/auth.middleware.js`).
  - Mount routers in `server/src/app.js` **before** `app.use(notFound)` and `app.use(errorHandlerMiddleware)`.
  - Add corresponding client API wrappers in `client/src/api/`, React Query hooks in `client/src/hook/`, and UI in `client/src/component/` or `client/src/pages/`.
- **Regression Risks**:
  - Mounting a router *after* `app.use(notFound)` in `server/src/app.js` will make all new routes return `404`.
  - Missing `.js` extensions in relative server imports will crash Node ESM with `ERR_MODULE_NOT_FOUND`.

### Scenario 3: Implementing Real-Time Messaging via Socket.IO
- **Files to Modify**:
  - `server/src/socket/socket.js` (`initSocket(io)` — add `io.use(...)` JWT cookie/handshake auth and event handlers).
  - `server/src/server.js` (if passing additional config or sharing auth helpers with `io`).
  - `client/package.json` (add `socket.io-client`) and new client socket hook/context in `client/src/`.
- **Affected Dependencies**: `server/src/config/env.js` (`CORS_ORIGIN` is already shared by Express CORS and Socket.IO CORS in `server.js`).
- **Regression Risks**: Unauthenticated socket connections if `io.use(...)` auth middleware is omitted; CORS mismatches if `CORS_ORIGIN` does not list the Vite dev origin (e.g., `http://localhost:5173`).

### Scenario 4: Adding or Modifying Server Environment Variables
- **Files to Modify**:
  - `server/src/config/env.js` (update `envSchema`).
  - `server/src/constant/app.constant.js` (if adding default fallback values).
- **Regression Risks**:
  - **Circular dependency hazard**: Never read `env.*` at top-level module scope in `server/src/constant/app.constant.js`; keep `env.*` reads inside functions like `app_config()`.
  - Remember `envSchema.safeParse` currently returns `undefined` on missing required vars instead of exiting cleanly.

### Scenario 5: Connecting `SlideBar.jsx` and `ChatApp.jsx` to Live Data & Redux
- **Files to Modify**:
  - `client/src/utils/store.js` (add slices/reducers).
  - `client/src/hook/useAuth.jsx` (fix `gctime` -> `gcTime`, return query state `{ data, isLoading, isError }` or sync to Redux).
  - `client/src/component/SlideBar.jsx` (replace `SAMPLE_CHATS` with API/React Query data and lift or share `selectedChatId` via Redux or URL params).
  - `client/src/pages/ChatApp.jsx` (implement conversation view).
  - `client/src/main.jsx` (remove stray comma on line 43; consider protected route wrapper around `/app`).
- **Regression Risks**: Firing multiple protected queries simultaneously on `/app` mount when `accessToken` is expired will trigger duplicate `/auth/refreshToken` calls unless `axios.js` is updated with a refresh queue/promise lock.

---

## Safe Extension Points Summary
- **Backend Middleware**: Insert app-level middleware in `server/src/app.js` between `googleOAuthMiddleware(app)` and `notFound`.
- **Backend Route Validation**: Add Zod validation middleware in `server/src/middleware/` and apply per-route in `modules/**/**.route.js`.
- **Backend Errors**: Subclass `AppError` in `server/src/shared/error/` so `errorHandlerMiddleware` automatically preserves `statusCode`.
- **Frontend APIs**: Create feature-specific `*.api.js` modules in `client/src/api/` importing `axiosInstance` from `client/src/utils/axios.js` so cookie credentials and 401 refresh apply automatically.
