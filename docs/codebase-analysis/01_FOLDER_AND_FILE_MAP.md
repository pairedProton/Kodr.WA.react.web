# 01 — Folder and File Map

## 1. Relevant Directory Tree

Excludes `node_modules`, `.git`, `dist`, `build`, and `coverage` (note: `client/node_modules` and `server/node_modules` were present/excluded from inspection; no `.git`, `dist`, `build`, or `.env` files were found on disk at inspection time).

```text
WA/
├── client/
│   ├── public/
│   │   ├── favicon.svg
│   │   └── icons.svg
│   ├── src/
│   │   ├── api/
│   │   │   └── auth.api.js
│   │   ├── assets/
│   │   │   ├── hero.png
│   │   │   ├── react.svg
│   │   │   └── vite.svg
│   │   ├── component/
│   │   │   └── SlideBar.jsx
│   │   ├── hook/
│   │   │   └── useAuth.jsx
│   │   ├── layout/
│   │   │   ├── app.layout.jsx
│   │   │   └── auth.layout.jsx
│   │   ├── pages/
│   │   │   ├── ChatApp.jsx
│   │   │   └── LoginGoogleScreen.jsx
│   │   ├── utils/
│   │   │   ├── axios.js
│   │   │   ├── env.js
│   │   │   ├── queryClient.jsx
│   │   │   └── store.js
│   │   ├── index.css
│   │   └── main.jsx
│   ├── .gitignore
│   ├── eslint.config.js
│   ├── index.html
│   ├── package.json
│   ├── pnpm-lock.yaml
│   ├── README.md
│   └── vite.config.js
└── server/
    ├── src/
    │   ├── config/
    │   │   ├── env.js
    │   │   └── logger.js
    │   ├── constant/
    │   │   └── app.constant.js
    │   ├── database/
    │   │   └── mongodb.js
    │   ├── middleware/
    │   │   ├── auth.middleware.js
    │   │   ├── errorHandler.middleware.js
    │   │   ├── googleOAuth.middleware.js
    │   │   ├── notFound.middleware.js
    │   │   └── security.middleware.js
    │   ├── model/
    │   │   ├── chat.model.js
    │   │   ├── group.model.js
    │   │   ├── message.model.js
    │   │   └── user.model.js
    │   ├── modules/
    │   │   └── public/
    │   │       └── auth/
    │   │           ├── auth.controller.js
    │   │           ├── auth.route.js
    │   │           └── auth.service.js
    │   ├── repository/
    │   │   └── user.repository.js
    │   ├── shared/
    │   │   ├── error/
    │   │   │   ├── app.error.js
    │   │   │   ├── notFound.error.js
    │   │   │   └── unAuthorize.error.js
    │   │   └── utils/
    │   │       ├── asyncHandler.js
    │   │       ├── buildFailuerResponse.js
    │   │       └── buildSuccessResponse.js
    │   ├── socket/
    │   │   └── socket.js
    │   ├── app.js
    │   └── server.js
    ├── chat.excalidraw
    ├── create-folder.ps1
    ├── create-folder.sh
    ├── package.json
    └── pnpm-lock.yaml
```

---

## 2. Directory & File Responsibilities

### Server (`server/`)

| Path | Responsibility |
|---|---|
| `server/package.json` | Defines ESM (`"type": "module"`), `pnpm@11.24.0`, `dev` script (`nodemon ./src/server.js`), and backend dependencies. |
| `server/pnpm-lock.yaml` | Lockfile managed by `pnpm` (do not edit manually). |
| `server/create-folder.ps1` / `create-folder.sh` | One-time PowerShell/Bash scaffolding scripts that create the `src/` directory layout (including planned `modules/private/user`). |
| `server/chat.excalidraw` | Excalidraw architecture/data-model sketch outlining `User`, `Group`, `Chat`, `Message`, and a 2-query chat aggregation idea. |
| `server/src/server.js` | **Server entry point**. Instantiates Express app, HTTP server, Socket.IO server, initializes sockets, connects MongoDB, and starts listening on `env.PORT`. |
| `server/src/app.js` | Express application factory (`createApp`): configures dev logging, security middleware, Google OAuth, `/api/auth` router, 404 handler, and global error handler. |
| `server/src/config/env.js` | Loads `.env` via `dotenv/config` and validates environment variables against a Zod schema (`envSchema`). |
| `server/src/config/logger.js` | Configures and exports the Pino logger (`pino-pretty` transport, level from `env.LOGGER_LEVEL`). |
| `server/src/constant/app.constant.js` | Default configuration constants (`PORT`, `MONGO_URL`, `LOGGER_LEVEL`, `NODE_ENV`, `RATELIMIT_WINDOWMS`, `RATELIMIT`) and `app_config()` factory for JWT TTLs and cookie options. |
| `server/src/database/mongodb.js` | Exports `connectDB()` to connect Mongoose to `env.MONGO_URL`. |
| `server/src/middleware/security.middleware.js` | Applies `helmet`, `cors`, `cookie-parser`, `express-rate-limit`, `hpp`, `compression`, `express.json`, and `express.urlencoded`. |
| `server/src/middleware/googleOAuth.middleware.js` | Initializes Passport and registers the `GoogleStrategy` for OAuth 2.0. |
| `server/src/middleware/auth.middleware.js` | Exports `AuthMiddleware` to verify the `accessToken` cookie via `jsonwebtoken` and attach `req.user`. |
| `server/src/middleware/notFound.middleware.js` | Terminal fallback middleware returning HTTP 404 JSON for unmatched routes. |
| `server/src/middleware/errorHandler.middleware.js` | Express 4-arg error middleware delegating error formatting to `buildFailureResponse`. |
| `server/src/model/user.model.js` | Mongoose `User` schema (`name`, `email`, `password`). |
| `server/src/model/chat.model.js` | Mongoose `Chat` schema (`type`, `Id`, `initials`, timestamps). |
| `server/src/model/group.model.js` | Mongoose `Group` schema (`name`, `members`, timestamps). |
| `server/src/model/message.model.js` | Mongoose `Message` schema (`ChatId`, `senderId`, `receiverId`, `text`, `read_status`, timestamps). |
| `server/src/modules/public/auth/auth.route.js` | Express router defining `/google`, `/google/callback`, `/refreshToken`, and `/me`. |
| `server/src/modules/public/auth/auth.controller.js` | `AuthController` handling HTTP request/cookie/redirect glue for auth endpoints. |
| `server/src/modules/public/auth/auth.service.js` | `AuthService` implementing user lookup/creation on Google OAuth and JWT generation/refresh. |
| `server/src/repository/user.repository.js` | `UserRepo` encapsulating Mongoose `User` queries (`create`, `findByEmail`). |
| `server/src/shared/error/app.error.js` | Base `AppError` class extending `Error` with `statusCode` and `details`. |
| `server/src/shared/error/notFound.error.js` | `NotFound` (`404`) subclass of `AppError`. |
| `server/src/shared/error/unAuthorize.error.js` | `UnAuthorize` (`401`) subclass of `AppError`. |
| `server/src/shared/utils/asyncHandler.js` | Promise `.catch(next)` wrapper for async route handlers. |
| `server/src/shared/utils/buildSuccessResponse.js` | Standard `{ success: true, message?, data? }` JSON response helper. |
| `server/src/shared/utils/buildFailuerResponse.js` | Standard `{ success: false, message }` JSON response helper *(note filename spelling: `buildFailuerResponse.js`)*. |
| `server/src/socket/socket.js` | Empty `initSocket(io)` stub for future Socket.IO event registration. |

### Client (`client/`)

| Path | Responsibility |
|---|---|
| `client/package.json` | Defines React 19 + Vite 8 + Tailwind v4 + TanStack Query + Redux Toolkit + React Router dependencies and scripts (`dev`, `build`, `lint`, `preview`). |
| `client/pnpm-lock.yaml` | Lockfile managed by `pnpm` (do not edit manually). |
| `client/vite.config.js` | Vite configuration enabling `@vitejs/plugin-react` and `@tailwindcss/vite`. |
| `client/eslint.config.js` | ESLint 10 flat config (`@eslint/js`, `react-hooks`, `react-refresh`). |
| `client/index.html` | HTML shell loading `/src/main.jsx` and mounting `#root`. |
| `client/.gitignore` | Standard Vite/Node ignore rules (`node_modules`, `dist`, `*.local`, editor files). |
| `client/README.md` | Default Vite React template README. |
| `client/public/*` | Static public assets (`favicon.svg`, `icons.svg`). |
| `client/src/index.css` | Tailwind CSS v4 entry (`@import "tailwindcss";`). |
| `client/src/main.jsx` | **Client entry point**. Configures `createBrowserRouter` routes (`/` and `/app`) and wraps app in `QueryClientProvider` and Redux `Provider`. |
| `client/src/layout/auth.layout.jsx` | Minimal layout wrapper rendering `<Outlet />` for public/auth routes (`/`). |
| `client/src/layout/app.layout.jsx` | Authenticated app shell calling `useAuth()`, rendering `SlideBar`, and `<Outlet />` for `/app`. |
| `client/src/pages/LoginGoogleScreen.jsx` | Google OAuth landing page linking directly to `${BACKEND_URL}/auth/google`. |
| `client/src/pages/ChatApp.jsx` | Empty placeholder page component (`<></>`) for `/app` index route. |
| `client/src/component/SlideBar.jsx` | Chat sidebar UI with search input, `All`/`Direct`/`Groups` filter tabs, and hardcoded `SAMPLE_CHATS`. |
| `client/src/hook/useAuth.jsx` | TanStack Query hook querying `["me"]` via `getMe`; currently only logs `data` to console and returns `null`. |
| `client/src/api/auth.api.js` | Exports `getMe()` calling `api.get("/auth/me")`. |
| `client/src/utils/axios.js` | Configures `axiosInstance` (`baseURL: BACKEND_URL`, `withCredentials: true`) and a response interceptor for access-token refresh and login redirect. |
| `client/src/utils/env.js` | Exports `BACKEND_URL` from `import.meta.env.VITE_BACKEND_URL`. |
| `client/src/utils/queryClient.jsx` | Instantiates and exports the singleton TanStack `QueryClient`. |
| `client/src/utils/store.js` | Configures and exports Redux Toolkit `store` with an empty `reducer: {}`. |
| `client/src/assets/*` | Default Vite/React template image/SVG assets (`hero.png`, `react.svg`, `vite.svg`), unused by source code. |

---

## 3. Entry Points & Initialization Sequence

### Server Initialization (`server/src/server.js`)
1. Module imports evaluate `config/env.js` (loading `.env` via `dotenv/config` and parsing `process.env` via Zod) and `config/logger.js` (initializing Pino).
2. `createApp()` (`server/src/app.js`) constructs Express app and attaches middleware in strict order:
   - `morgan("dev")` (if `env.NODE_ENV === "development"`)
   - `securityMiddleware(app)` (`helmet`, `cors`, `cookieParser`, `rateLimit`, `hpp`, `compression`, `express.json`, `express.urlencoded`)
   - `googleOAuthMiddleware(app)` (`passport.initialize()` + `GoogleStrategy`)
   - `app.use("/api/auth", authRouter)`
   - `app.use(notFound)`
   - `app.use(errorHandlerMiddleware)`
3. `http.createServer(app)` wraps the Express app.
4. `new Server(httpServer, { cors: ... })` creates the Socket.IO instance and passes it to `initSocket(io)` (`server/src/socket/socket.js`).
5. `startServer()` awaits `connectDB()` (`mongoose.connect(env.MONGO_URL)`), then calls `httpServer.listen(env.PORT, ...)` and logs `"server running"`, or logs `"error while running server"` on rejection.

### Client Initialization (`client/src/main.jsx`)
1. `client/index.html` executes `<script type="module" src="/src/main.jsx">`.
2. `main.jsx` evaluates `queryClient`, `store`, and `router` (`createBrowserRouter` with `/` -> `AuthLayout`/`LoginGoogleScreen` and `/app` -> `AppLayout`/`ChatApp`).
3. `createRoot(document.getElementById('root')).render(...)` mounts `QueryClientProvider` -> `Provider` -> `RouterProvider`.

---

## 4. Important Configuration Files & Non-Editable / Generated Files

- **Configuration files**: `server/package.json`, `server/src/config/env.js`, `server/src/constant/app.constant.js`, `client/package.json`, `client/vite.config.js`, `client/eslint.config.js`, `client/index.html`.
- **Generated / lock / dependency files (do not edit manually)**: `server/pnpm-lock.yaml`, `client/pnpm-lock.yaml`, `server/node_modules/`, `client/node_modules/`.
- **Design / asset / scaffolding files**: `server/chat.excalidraw` (JSON diagram inspected for text labels only), `client/public/*.svg`, `client/src/assets/*` (binary PNG / SVGs not inspected line-by-line).

---

## 5. Files Not Analysed Line-by-Line

- Lockfiles (`server/pnpm-lock.yaml`, `client/pnpm-lock.yaml`) and `node_modules/` directories (intentionally excluded).
- Binary/vector assets (`client/public/favicon.svg`, `client/public/icons.svg`, `client/src/assets/hero.png`, `client/src/assets/react.svg`, `client/src/assets/vite.svg`).
- `server/chat.excalidraw`: Excalidraw JSON coordinates/styles were not read in full; text node contents were extracted and reviewed.
