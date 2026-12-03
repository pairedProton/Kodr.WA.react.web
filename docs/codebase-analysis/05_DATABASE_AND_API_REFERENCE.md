# 05 — Database and API Reference

---

## 1. Database Technology & Connection Setup

- **Database**: MongoDB via **Mongoose** (`^9.6.3`).
- **Connection Module**: `server/src/database/mongodb.js`
  - `connectDB()` runs `await mongoose.connect(env.MONGO_URL)` and logs `"mongodb connected"` via `logger.info`.
- **Startup Integration**: Called inside `startServer()` (`server/src/server.js`) before `httpServer.listen(env.PORT)`. No explicit Mongoose connection options, pooling limits, or graceful shutdown disconnect handlers are configured.

---

## 2. Mongoose Models, Schemas, Relationships & Indexes

```mermaid
erDiagram
    User ||--o{ Group : "members[]"
    User ||--o{ Message : "senderId"
    User ||--o{ Message : "receiverId (nullable)"
    Chat ||--o{ Message : "ChatId"
    Chat }o--|| User : "Id when type='user' (intended)"
    Chat }o--|| Group : "Id when type='group' (intended)"
```

### `User` (`server/src/model/user.model.js`)
- **Model Name**: `"User"` (via `model("User", userSchema)`).
- **Fields**:
  - `name`: `String`, `required: true`, `trim: true`
  - `email`: `String`, `required: true`, `unique: true`, `lowercase: true`, `trim: true`
  - `password`: `String` (optional; unused in current OAuth-only flow)
- **Timestamps**: Not enabled.
- **Indexes**: Unique index on `email`.
- **Code Mismatch**: `AuthService.CreateUser` (`server/src/modules/public/auth/auth.service.js`) passes `picture` on `create()` and reads `result.role`, neither of which is defined in `userSchema`.

### `Chat` (`server/src/model/chat.model.js`)
- **Model Name**: `'Chat'` (via `mongoose.model('Chat', chatSchema)`).
- **Fields**:
  - `type`: `String`, `enum: ['group', 'user']`, `required: true`
  - `Id`: `mongoose.Schema.Types.ObjectId`, `required: true`, `refPath: 'type'`
  - `initials`: `String`, `required: true`
- **Timestamps**: `{ timestamps: true }` (`createdAt`, `updatedAt`).
- **Indexes**: None beyond default `_id`.
- **Verified Bug / Risk**: `refPath: 'type'` resolves dynamically to `'group'` or `'user'` (lowercase), whereas the registered model names are `'Group'` and `'User'` (capitalized). Populating `Id` will fail unless aligned.
- **Usage**: Currently **not imported or queried** anywhere.

### `Group` (`server/src/model/group.model.js`)
- **Model Name**: `'Group'` (via `mongoose.model('Group', groupSchema)`).
- **Fields**:
  - `name`: `String`, `required: true`, `trim: true`
  - `members`: Array of `mongoose.Schema.Types.ObjectId`, `ref: 'User'`
- **Timestamps**: `{ timestamps: true }`.
- **Indexes**: None beyond default `_id`.
- **Usage**: Currently **not imported or queried** anywhere.

### `Message` (`server/src/model/message.model.js`)
- **Model Name**: `'Message'` (via `mongoose.model('Message', messageSchema)`).
- **Fields**:
  - `ChatId`: `mongoose.Schema.Types.ObjectId`, `ref: 'Chat'`, `required: true`
  - `senderId`: `mongoose.Schema.Types.ObjectId`, `ref: 'User'`, `required: true`
  - `receiverId`: `mongoose.Schema.Types.ObjectId`, `ref: 'User'`, `default: null`
  - `text`: `String`, `trim: true`, `required: true`
  - `read_status`: `Boolean`, `default: false`
- **Timestamps**: `{ timestamps: true }`.
- **Indexes**: None beyond default `_id`.
- **Usage**: Currently **not imported or queried** anywhere.

---

## 3. Query Logic, Aggregations & Transactions

- **Implemented Queries (`server/src/repository/user.repository.js`)**:
  - `UserRepo.findByEmail(email)`: `userModel.findOne({ email }).lean()`.
  - `UserRepo.create(data)`: `userModel.create(data)`.
- **Aggregations / Transactions**: None implemented in source code. (`server/chat.excalidraw` contains design notes for a planned 2-query lookup: find group IDs where the user is in `members`, then fetch chats from `Chat`.)

---

## 4. API Endpoints Reference

All implemented routes are mounted in `server/src/app.js` under prefix `/api/auth` (`authRouter` from `server/src/modules/public/auth/auth.route.js`).

### `GET /api/auth/google`
- **Purpose**: Initiates Google OAuth 2.0 consent flow.
- **Auth / Middleware**: `passport.authenticate('google', { scope: ['profile', 'email'], prompt: "select_account" })`.
- **Request**: No query/body parameters expected from client; browser navigation endpoint.
- **Response**: `302` redirect to Google OAuth consent URL.

### `GET /api/auth/google/callback`
- **Purpose**: Google OAuth 2.0 callback handler; creates/finds user, issues JWT cookies, redirects to frontend.
- **Auth / Middleware**: `passport.authenticate('google', { session: false })`, `asyncHandler(authController.GoogleCallback)`.
- **Request**: OAuth `code` query parameter handled by Passport.
- **Response**:
  - Sets cookies `refreshToken` and `accessToken` (`app_config().cookie.*`).
  - `302` redirect to `env.REDIRECT_URL`.
- **Error Responses**: Passport OAuth failures or unhandled DB/JWT errors propagate to `errorHandlerMiddleware` (`500` unless an `AppError` with `statusCode` is thrown).

### `GET /api/auth/refreshToken`
- **Purpose**: Issues a new `accessToken` cookie using the `refreshToken` cookie.
- **Auth / Middleware**: `asyncHandler(authController.refreshAccessToken)` (reads `req.cookies.refreshToken`).
- **Response (200 OK)**:
  - Sets cookie `accessToken` (`app_config().cookie.accessToken`).
  - JSON body from `buildSuccessResponse(res)`: `{ "success": true }`.
- **Error Responses**:
  - Missing `refreshToken` cookie -> `401 Unauthorized`: `{ "success": false, "message": "Refresh token expired" }`.
  - Expired/invalid `refreshToken` cookie -> Currently **500 Internal Server Error** because `jwt.verify` error is not caught into `UnAuthorize`.

### `GET /api/auth/me`
- **Purpose**: Returns the verified user payload extracted from the `accessToken` cookie.
- **Auth / Middleware**: `AuthMiddleware`, `asyncHandler(authController.getMe)`.
- **Response (200 OK)**:
  - JSON body:
    ```json
    {
      "success": true,
      "message": "User Verified",
      "data": {
        "_id": "<ObjectId>",
        "email": "<string>",
        "picture": "<string>",
        "name": "<string>",
        "iat": 0,
        "exp": 0
      }
    }
    ```
    *(Note: `role` is also assigned in `CreateUser` as `result.role`, which is `undefined` and thus omitted in JSON serialization.)*
- **Error Responses**:
  - Missing, invalid, or expired `accessToken` cookie -> `401 Unauthorized`: `{ "success": false, "message": "Access token expired" }`.

### Unmatched Routes (Fallback)
- **Handler**: `notFound` (`server/src/middleware/notFound.middleware.js`).
- **Response (404 Not Found)**: `{ "success": false, "message": "Route not found" }`.

---

## 5. External API Integrations

- **Google OAuth 2.0** (`passport-google-oauth20` in `server/src/middleware/googleOAuth.middleware.js`):
  - Uses `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL`.
  - Requests scopes `['profile', 'email']` with `prompt: "select_account"`.
