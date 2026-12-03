# 08 — Testing and Setup

---

## 1. Installation & Startup Commands

Both `server/` and `client/` specify `pnpm` (`server/package.json` declares `"packageManager": "pnpm@11.24.0"` and `devEngines` for pnpm; both contain `pnpm-lock.yaml`).

### Backend (`server/`)
From `server/`:
- Install dependencies: `pnpm install` *(inferred standard pnpm step; `server/pnpm-lock.yaml` is present)*
- Start dev server (auto-reload):
  ```sh
  pnpm dev
  ```
  Executes `nodemon ./src/server.js` (verified in `server/package.json`).
- *(No `start`, `build`, `lint`, or `test` scripts exist in `server/package.json`.)*

### Frontend (`client/`)
From `client/`:
- Install dependencies: `pnpm install`
- Start Vite dev server:
  ```sh
  pnpm dev
  ```
- Build production bundle:
  ```sh
  pnpm build
  ```
- Preview production build:
  ```sh
  pnpm preview
  ```
- Run ESLint:
  ```sh
  pnpm lint
  ```
  Executes `eslint .` (verified in `client/package.json`).

---

## 2. Required Environment Variable Names (Values Omitted)

No `.env` or `.env.example` files exist in the repository. Variable names below are verified from `server/src/config/env.js` and `client/src/utils/env.js`.

### Server (`server/.env`)

| Variable | Required in `envSchema`? | Default (from `app.constant.js`) | Purpose |
|---|---|---|---|
| `PORT` | Optional (coerced number) | `3000` | HTTP + Socket.IO server listening port |
| `MONGO_URL` | Optional (string) | `"mongodb://localhost:27017"` | MongoDB connection URI passed to `mongoose.connect` |
| `NODE_ENV` | Optional (string) | `"development"` | Controls `morgan` dev logging, JWT TTLs, and cookie `httpOnly`/`secure`/`maxAge` |
| `LOGGER_LEVEL` | Optional (string) | `"info"` | Pino log level (`server/src/config/logger.js`) |
| `RATELIMIT_WINDOWMS` | Optional (coerced number) | `900000` (15 min) | Express rate-limit window in milliseconds |
| `RATELIMIT` | Optional (coerced number) | `1000` | Max requests per IP per window |
| `CORS_ORIGIN` | **Required** (string) | *None* | Comma-separated allowed origins for Express CORS and Socket.IO CORS |
| `GOOGLE_CLIENT_ID` | **Required** (string) | *None* | Google OAuth 2.0 client ID |
| `GOOGLE_CLIENT_SECRET` | **Required** (string) | *None* | Google OAuth 2.0 client secret |
| `GOOGLE_CALLBACK_URL` | **Required** (string) | *None* | Google OAuth 2.0 callback URL (must match `GET /api/auth/google/callback`) |
| `REFRESH_TOKEN_SECRET` | **Required** (string) | *None* | Secret key for signing and verifying refresh JWTs |
| `ACCESS_TOKEN_SECRET` | **Required** (string) | *None* | Secret key for signing and verifying access JWTs |
| `REDIRECT_URL` | **Required** (string) | *None* | Post-OAuth browser redirect target (e.g., client `/app` URL) |

### Client (`client/.env`)

| Variable | Required? | Default | Purpose |
|---|---|---|---|
| `VITE_BACKEND_URL` | Required for API/OAuth calls | *None (`undefined`)* | Base URL for `axiosInstance` and Google OAuth link. Because client calls `/auth/...` and server mounts at `/api/auth`, this URL must include the `/api` suffix (e.g., `http://localhost:3000/api`). |

---

## 3. Existing Tests, Linting & Verification Attempts

### Existing Test Files & Test Commands
- **Backend**: **No test files** and **no `test` script** in `server/package.json`.
- **Frontend**: **No test files** and **no `test` script** in `client/package.json`.

### Linting & Checks Performed During Analysis
- Attempted `pnpm run lint` in `client/` -> blocked by Windows PowerShell script execution policy on `pnpm.ps1`.
- Attempted `pnpm.cmd run lint` in `client/` -> failed in the offline sandbox because `client/node_modules` had an incompatible virtual store location requiring registry fetches from `registry.npmjs.org` (`ERR_PNPM_TARBALL_FETCH_TARBALL`, `'eslint' is not recognized`).
- Server runtime startup and live OAuth/MongoDB flows were **not executed** during this static analysis (no `.env` files or live MongoDB/Google credentials present in workspace).

---

## 4. How to Verify Major Features Manually (Once `.env` & MongoDB Are Configured)

1. **Server Startup**: Ensure MongoDB is running, populate `server/.env` with all required variables, run `pnpm dev` in `server/`, and confirm Pino logs `"mongodb connected"` and `"server running"`.
2. **Client Build / Lint**: Run `pnpm install`, `pnpm lint`, and `pnpm build` in `client/`.
3. **Google OAuth Flow**: Start `client` (`pnpm dev`) with `VITE_BACKEND_URL` pointing to `http://localhost:<PORT>/api`, open `/`, click **"Continue with Google"**, complete Google login, and confirm redirect to `/app` with `accessToken` and `refreshToken` cookies set.
4. **Session & Refresh**: Inspect DevTools Network on `/app` for `GET /api/auth/me` returning `200` with `data`, and verify behavior after `accessToken` expires (`15s` in dev).

---

## 5. Missing Tests & Important Unverified Behavior

- **Zero Automated Test Coverage**: No unit tests (e.g., `AuthService`, `AuthMiddleware`, error handlers, Axios interceptor) or integration/E2E tests exist.
- **Unverified Runtime Paths**:
  - `server/src/modules/public/auth/*` OAuth callback against real Google OAuth endpoints.
  - `Chat`, `Group`, `Message` Mongoose models (never instantiated or queried at runtime).
  - `client` Vite production build (`pnpm build`) and ESLint (`pnpm lint`) execution in a network-enabled environment with installed `node_modules`.
  - Socket.IO connection behavior (stubbed).
