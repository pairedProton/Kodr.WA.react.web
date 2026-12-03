# 00 — Project Overview

## 1. Project Purpose & Main Features

This repository (`WA`) is a full-stack real-time chat application skeleton structured as two independent subprojects—a Node.js/Express backend (`server/`) and a React/Vite single-page frontend (`client/`).

### Verified Implemented Features
- **Google OAuth 2.0 Authentication (`server/` & `client/`)**:
  - Users initiate login from the client (`LoginGoogleScreen.jsx`) via `<a href="${BACKEND_URL}/auth/google">`.
  - The server authenticates via Passport's `passport-google-oauth20` strategy (stateless `{ session: false }`), upserts/finds the user in MongoDB by email (`AuthService.CreateUser`), issues JWT `accessToken` and `refreshToken` HTTP cookies, and redirects to `env.REDIRECT_URL`.
- **JWT Session Verification & Silent Access Token Refresh**:
  - `GET /api/auth/me` protected by `AuthMiddleware` verifies the `accessToken` cookie and returns the decoded JWT payload.
  - `GET /api/auth/refreshToken` verifies the `refreshToken` cookie and issues a new `accessToken` cookie.
  - The client Axios response interceptor (`client/src/utils/axios.js`) intercepts `"Access token expired"` errors, calls `/auth/refreshToken`, retries the original request once (`_retry`), and redirects to `"/"` on failure or `"Refresh token expired"`.
- **Security & HTTP Baseline (`server/src/middleware/security.middleware.js`)**:
  - Helmet headers, CORS with credentials, cookie parsing, IP rate limiting, HPP parameter pollution protection, response compression, and 3 MB JSON/URL-encoded body limits.
- **Database Connection & Core Data Schemas (`server/src/database/mongodb.js`, `server/src/model/`)**:
  - MongoDB connection via Mongoose on startup.
  - Defined Mongoose models: `User`, `Chat`, `Group`, and `Message`.
- **Frontend Chat Sidebar Prototype (`client/src/component/SlideBar.jsx`)**:
  - Renders a responsive sidebar with search filtering and tab filtering (`All`, `Direct`, `Groups`) backed by hardcoded mock data (`SAMPLE_CHATS`).

### Planned / Stubbed Features (Not Yet Implemented)
- **Real-time Socket.IO Messaging**: `server/src/server.js` attaches a Socket.IO `Server` to the HTTP server and calls `initSocket(io)` in `server/src/socket/socket.js`, which is currently an empty function. `socket.io-client` is not yet installed in `client/package.json`.
- **Chat, Group, and Message APIs**: `Chat`, `Group`, and `Message` models exist, and `server/chat.excalidraw` sketches a two-step aggregation query (`Group` membership lookup -> `Chat` lookup), but no repositories, services, controllers, or routes exist for chats, groups, or messages.
- **User Private Module**: Scaffolding scripts (`server/create-folder.ps1`, `server/create-folder.sh`) reference `modules/private/user`, which does not exist on disk yet.
- **Chat Conversation Panel & Redux State**: `client/src/pages/ChatApp.jsx` renders an empty fragment (`<></>`), and `client/src/utils/store.js` configures a Redux store with an empty `reducer: {}`.

---

## 2. Technology Stack & Important Dependencies

### Backend (`server/package.json`)
- **Runtime / Module System**: Node.js (ESM via `"type": "module"`), package manager `pnpm@11.24.0`.
- **Web Framework & HTTP**: `express` (`^5.2.1`), `cors` (`^2.8.6`), `compression` (`^1.8.1`), `cookie-parser` (`^1.4.7`), `cookie` (`^1.1.1`), `http-status-codes` (`^2.3.0`).
- **Real-time**: `socket.io` (`^4.8.3`).
- **Database**: `mongoose` (`^9.6.3`) for MongoDB.
- **Authentication & Security**: `passport` (`^0.7.0`), `passport-google-oauth20` (`^2.0.0`), `jsonwebtoken` (`^9.0.3`), `helmet` (`^8.2.0`), `express-rate-limit` (`^8.5.2`), `hpp` (`^0.2.3`).
- **Validation & Config**: `zod` (`^4.4.3`), `dotenv` (`^17.4.2`).
- **Logging**: `pino` (`^10.3.1`), `pino-pretty` (`^13.1.3`), `morgan` (`^1.11.0`, listed in `devDependencies` yet imported unconditionally in `server/src/app.js`).
- **Dev Runner**: `nodemon` (`^3.1.14`, listed in `dependencies`).

### Frontend (`client/package.json`)
- **UI Framework & Build**: `react` (`^19.3.1`), `react-dom` (`^19.3.1`), `vite` (`^8.4.0`), `@vitejs/plugin-react` (`^6.3.0`).
- **Routing**: `react-router` (`^8.5.3`) using `createBrowserRouter` and `RouterProvider`.
- **Styling**: `tailwindcss` (`^4.3.5`) via `@tailwindcss/vite` (`^4.3.5`).
- **Data Fetching & State**: `@tanstack/react-query` (`^5.108.4`), `@reduxjs/toolkit` (`^2.15.0`), `react-redux` (`^9.3.1`), `axios` (`^1.21.1`).
- **Linting**: `eslint` (`^10.15.0`), `@eslint/js` (`^10.0.1`), `eslint-plugin-react-hooks` (`^7.1.1`), `eslint-plugin-react-refresh` (`^0.5.8`), `globals` (`^17.14.0`).

---

## 3. Application Entry Points

| Side | Entry File | Bootstrap Sequence |
|---|---|---|
| **Server** | `server/src/server.js` (configured in `server/package.json` `main` & `dev` script) | Calls `createApp()` (`server/src/app.js`) -> wraps in Node `http.createServer` -> initializes Socket.IO `Server` -> calls `initSocket(io)` -> connects to MongoDB (`connectDB()`) -> listens on `env.PORT`. |
| **Client** | `client/index.html` -> `client/src/main.jsx` | Mounts React 19 `createRoot` on `#root` wrapped in `QueryClientProvider` (`queryClient`), Redux `Provider` (`store`), and `RouterProvider` (`/` -> `AuthLayout` + `LoginGoogleScreen`, `/app` -> `AppLayout` + `ChatApp`). |

---

## 4. High-Level Architecture

```mermaid
flowchart LR
    subgraph Client ["client/ (React 19 + Vite)"]
        UI["Pages & Components\n(LoginGoogleScreen, AppLayout, SlideBar, ChatApp)"]
        Hook["useAuth (TanStack Query)"]
        Axios["axiosInstance\n(withCredentials + refresh interceptor)"]
        UI --> Hook --> Axios
    end

    subgraph Server ["server/ (Express 5 + Socket.IO)"]
        HTTP["http.Server"]
        Express["Express App (app.js)\nSecurity + Passport + /api/auth"]
        Socket["Socket.IO Server\ninitSocket (stub)"]
        AuthMod["Auth Module\n(Route -> Controller -> Service)"]
        Repo["UserRepo"]
        Models["Mongoose Models\n(User, Chat, Group, Message)"]
        HTTP --> Express
        HTTP --> Socket
        Express --> AuthMod --> Repo --> Models
    end

    subgraph External ["External Services & DB"]
        Google["Google OAuth 2.0"]
        Mongo["MongoDB"]
    end

    Axios -- "HTTP + Cookies (/api/auth/*)" --> Express
    UI -- "Browser redirect (/auth/google)" --> Google
    Express -- "passport-google-oauth20" --> Google
    Models --> Mongo
```

---

## 5. Setup & Execution Commands

Verified from `server/package.json` and `client/package.json`:

- **Server (`server/`)**:
  - `pnpm dev` -> runs `nodemon ./src/server.js`
  - *(No `start`, `build`, `lint`, or `test` scripts defined in `server/package.json`.)*
- **Client (`client/`)**:
  - `pnpm dev` -> runs `vite`
  - `pnpm build` -> runs `vite build`
  - `pnpm lint` -> runs `eslint .`
  - `pnpm preview` -> runs `vite preview`
  - *(No `test` scripts defined in `client/package.json`.)*

---

## 6. Important Architectural Patterns

1. **Layered Backend Module Structure**: `Route -> Controller -> Service -> Repository -> Mongoose Model` (currently implemented for `auth` + `UserRepo`; `Chat`, `Group`, `Message` have no repositories or modules yet).
2. **Public vs. Private Module Split**: `server/src/modules/public/` holds unauthenticated/auth routes (`auth`); `modules/private/` is planned per scaffolding scripts.
3. **Centralized Fail-Fast-Intended Env Schema (`server/src/config/env.js`)**: Zod validates `process.env` at import time (though on failure it logs and exports `undefined` rather than exiting).
4. **Custom Error Hierarchy + Express Error Middleware**: `AppError` base class (`NotFound`, `UnAuthorize` subclasses) caught by `errorHandler.middleware.js` and formatted via `buildFailureResponse`.
5. **Cookie-Based Dual-Token Auth**: Short-lived `accessToken` + long-lived `refreshToken` HTTP cookies paired with an Axios 401 refresh-and-retry interceptor on the client.

---

## 7. Known Limitations & Unresolved Questions

- **Incomplete Env Failure Handling**: `server/src/config/env.js` logs Zod errors without `process.exit(1)`, exporting `undefined` for `parsed.data` when required env vars are missing, causing immediate `TypeError` crashes downstream.
- **Circular Import (`env.js` <-> `app.constant.js`)**: Works only because `app.constant.js` reads `env.NODE_ENV` inside `app_config()` rather than at top-level evaluation.
- **Unfinished Features**: `initSocket`, `ChatApp`, Redux `store` reducers, and `Chat`/`Group`/`Message` APIs are stubs or schema-only.
- **Schema/Auth Mismatches**: `AuthService.CreateUser` attempts to persist `picture` and read `result.role`, neither of which exists in `userSchema` (`server/src/model/user.model.js`); `Chat.Id` uses `refPath: 'type'` with lowercase enum `['group', 'user']` while registered model names are capitalized `'Group'` and `'User'`.
- **Refresh Token Bugs**: `AuthService.RefreshAccessToken` re-signs the decoded `jwt.verify` payload (preserving the refresh token's `exp`/`iat`) without `expiresIn` options and without catching expired/invalid refresh token errors into `UnAuthorize`.
- **Client `VITE_BACKEND_URL` Convention Assumption**: Client calls `${BACKEND_URL}/auth/...` while server mounts `authRouter` at `/api/auth`, so `VITE_BACKEND_URL` must include the `/api` suffix (e.g., `http://localhost:3000/api`)—unverified via `.env` since no `.env` files exist in the repo.
- **`morgan` Dependency Placement**: `server/src/app.js` imports `morgan` unconditionally at top level even though `morgan` is listed in `devDependencies`, which will fail in production installs with `--prod`.
