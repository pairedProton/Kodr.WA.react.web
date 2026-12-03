# 09 — Analysis Status

**Analysis Date**: 2026-12-01  
**Scope**: Full static inspection of `server/` and `client/` (excluding `node_modules` and lockfiles).  
**Code Modifications**: None (all application files left untouched; only `docs/codebase-analysis/` created).

---

## 1. Files & Directories Inspected

### Directories Inspected
- `server/` (`src/config`, `src/constant`, `src/database`, `src/middleware`, `src/model`, `src/modules/public/auth`, `src/repository`, `src/shared/error`, `src/shared/utils`, `src/socket`)
- `client/` (`public`, `src/api`, `src/assets`, `src/component`, `src/hook`, `src/layout`, `src/pages`, `src/utils`)

### Files Fully Analysed (Line-by-Line Read)
- **Server (`26` files)**:
  - `server/package.json`, `server/create-folder.ps1`, `server/create-folder.sh`
  - `server/src/server.js`, `server/src/app.js`
  - `server/src/config/env.js`, `server/src/config/logger.js`
  - `server/src/constant/app.constant.js`
  - `server/src/database/mongodb.js`
  - `server/src/middleware/auth.middleware.js`, `errorHandler.middleware.js`, `googleOAuth.middleware.js`, `notFound.middleware.js`, `security.middleware.js`
  - `server/src/model/chat.model.js`, `group.model.js`, `message.model.js`, `user.model.js`
  - `server/src/modules/public/auth/auth.controller.js`, `auth.route.js`, `auth.service.js`
  - `server/src/repository/user.repository.js`
  - `server/src/shared/error/app.error.js`, `notFound.error.js`, `unAuthorize.error.js`
  - `server/src/shared/utils/asyncHandler.js`, `buildFailuerResponse.js`, `buildSuccessResponse.js`
  - `server/src/socket/socket.js`
- **Client (`18` files)**:
  - `client/package.json`, `client/vite.config.js`, `client/eslint.config.js`, `client/index.html`, `client/.gitignore`, `client/README.md`
  - `client/src/index.css`, `client/src/main.jsx`
  - `client/src/api/auth.api.js`
  - `client/src/component/SlideBar.jsx`
  - `client/src/hook/useAuth.jsx`
  - `client/src/layout/app.layout.jsx`, `client/src/layout/auth.layout.jsx`
  - `client/src/pages/ChatApp.jsx`, `client/src/pages/LoginGoogleScreen.jsx`
  - `client/src/utils/axios.js`, `client/src/utils/env.js`, `client/src/utils/queryClient.jsx`, `client/src/utils/store.js`

### Files Partially Analysed
- `server/chat.excalidraw`: Text labels extracted via regex search; full Excalidraw geometry/metadata JSON not read.

### Files Intentionally Excluded / Not Analysed
- Lockfiles: `server/pnpm-lock.yaml`, `client/pnpm-lock.yaml`
- Dependencies: `server/node_modules/`, `client/node_modules/`
- Static image/SVG assets: `client/public/favicon.svg`, `client/public/icons.svg`, `client/src/assets/hero.png`, `client/src/assets/react.svg`, `client/src/assets/vite.svg`

---

## 2. Features & Execution Paths Traced

- [x] Server bootstrap (`server.js` -> `app.js` -> `connectDB()` -> `httpServer.listen()`)
- [x] Security, CORS, Rate Limiting, and Google OAuth middleware registration
- [x] Google OAuth 2.0 login flow (`/api/auth/google` -> `/api/auth/google/callback` -> `AuthService.CreateUser` -> `UserRepo`)
- [x] Authenticated session check (`/api/auth/me` -> `AuthMiddleware` -> `AuthController.getMe`)
- [x] Silent token refresh flow (`axiosInstance` interceptor -> `/api/auth/refreshToken` -> `AuthService.RefreshAccessToken`)
- [x] Express 404 & global error propagation (`notFound` & `errorHandlerMiddleware`)
- [x] Client routing, provider wiring, and `SlideBar` local UI state

---

## 3. Important Discoveries & Suspected Bugs

1. **Env validation fail-open bug (`server/src/config/env.js`)**: Failed `envSchema.safeParse` logs and exports `undefined` as `env`, crashing importing modules with `TypeError`.
2. **Circular import (`server/src/config/env.js` <-> `server/src/constant/app.constant.js`)**: Safe at runtime only because `app.constant.js` accesses `env.NODE_ENV` lazily inside `app_config()`.
3. **Refresh token bugs (`server/src/modules/public/auth/auth.service.js`)**:
   - `RefreshAccessToken` re-signs `jwt.verify` output (keeping refresh token's `exp`/`iat`) without `app_config().jwt.accessToken` (`expiresIn`).
   - `RefreshAccessToken` does not catch expired/invalid refresh token errors into `UnAuthorize`, returning HTTP `500` instead of `401`.
4. **Auth user schema mismatch (`auth.service.js` vs `user.model.js`)**: `CreateUser` passes `picture` (not in `userSchema`) and reads `result.role` (`undefined`).
5. **`AuthMiddleware` error masking (`server/src/middleware/auth.middleware.js`)**: Returns `"Access token expired"` for all verification failures (including missing cookies), triggering unnecessary refresh calls from `client/src/utils/axios.js`.
6. **`Chat` model `refPath` mismatch (`server/src/model/chat.model.js`)**: `type` enum is `['group', 'user']` (lowercase) while registered models are `'Group'` and `'User'`.
7. **`morgan` in `devDependencies` (`server/package.json` vs `server/src/app.js`)**: Imported unconditionally at top level of `app.js`.
8. **Cookie vs JWT TTL mismatch (`server/src/constant/app.constant.js`)**: Non-prod `refreshToken` cookie `maxAge` is 1 hour while JWT `expiresIn` is `"1D"`.
9. **Client minor bugs**:
   - `client/src/hook/useAuth.jsx` uses `gctime` instead of `gcTime` (TanStack Query v5) and returns `null`.
   - `client/src/main.jsx` line 43 has a trailing comma `,` inside JSX after `<RouterProvider router={router} />`.
   - `client/src/utils/axios.js` has no concurrent-refresh mutex/queue.
10. **Stubs / Incomplete Areas**: `server/src/socket/socket.js` (`initSocket`), `client/src/pages/ChatApp.jsx`, `client/src/utils/store.js`, `Chat`/`Group`/`Message` APIs, and `modules/private/user`.

---

## 4. Open Questions & Coverage Limitations

- **Runtime & `.env` values unverified**: No `.env` files exist in the repository; live MongoDB connection, Google OAuth redirect, and `VITE_BACKEND_URL` configuration were not tested at runtime.
- **Lint & Build unverified**: `pnpm.cmd run lint` failed in the offline sandbox because `client/node_modules` could not be synced without npm registry DNS access.
- **Filename typos in source**: `server/src/shared/utils/buildFailuerResponse.js` (`Failuer`) and `client/src/component/SlideBar.jsx` (`SlideBar` vs sidebar) exist in the repo and are documented verbatim.

---

## 5. Recommended Next Analysis / Engineering Steps

1. Run `pnpm install`, `pnpm lint`, and `pnpm build` in `client/` (and `pnpm dev` in `server/` with valid `.env` files) in a connected environment to establish a live runtime baseline.
2. Address the high-priority verified bugs (`RefreshAccessToken` JWT `exp` / error handling, `env.js` exit-on-failure, `Chat` `refPath` casing, `User` schema fields, `useAuth` `gcTime`, and `main.jsx` stray comma) before building chat/socket features on top.
3. Re-run codebase analysis once `modules/private/` and `socket/socket.js` are implemented.
