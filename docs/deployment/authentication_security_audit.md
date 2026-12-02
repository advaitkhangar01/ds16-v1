# Authentication & Cookie Security Audit — DS16

## 1. Current Authentication Architecture

- **JWT Signing (`server/middleware/auth.js`):** HS256 JWT with 7-day expiry (`expiresIn: '7d'`). `JWT_SECRET` is strictly required in `NODE_ENV=production`.
- **Dual Transport:**
  - `Authorization: Bearer <token>` header (used by Axios via `localStorage.getItem('ds16_token')`).
  - `ds16_token` HTTP-only cookie (`httpOnly: true`, `secure: isProd`, `sameSite: 'lax'`, `path: '/'`, `maxAge: 7d`), used by browser media elements (`<img>`, `<a>`) and now enabled on Axios (`withCredentials: true`).
  - Legacy `?token=` query parameter fallback on `/uploads` (retained for backward compatibility with existing tests and direct links during migration).
- **Per-Request DB Validation:** `authenticate` verifies `is_active !== false` in PostgreSQL on every request, ensuring deactivated accounts are blocked immediately.

## 2. Security Enhancements Implemented

1. **Auth Response Cache Prevention (`server/routes/auth.js`):**
   - `POST /api/auth/login` and `POST /api/auth/logout` now explicitly set `Cache-Control: no-store` and `Pragma: no-cache`.
   - `POST /api/auth/logout` clears `ds16_token` with matching cookie attributes (`httpOnly`, `secure`, `sameSite: 'lax'`, `path: '/'`).
2. **CSRF Origin Protection (`server/middleware/csrf.js`):**
   - Applied to all `/api` state-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`).
   - Requests carrying an `Authorization: Bearer` header pass through (immune to browser CSRF).
   - Requests relying on the `ds16_token` cookie without a Bearer header are rejected with `403` if `Sec-Fetch-Site: cross-site` or if `Origin`/`Referer` does not match the server host or `ALLOWED_ORIGINS`.
3. **Media Delivery Headers (`server/index.js`):**
   - `/uploads` remains behind `authenticate`, blocks path traversal, sets `X-Content-Type-Options: nosniff`, forces `Content-Disposition: attachment` on `.svg/.html/.htm/.xml`, and sets `Cache-Control: private, max-age=3600` + `Vary: Authorization, Cookie`.

## 3. Compatibility & Migration Path

- `localStorage` + `Bearer` support is preserved alongside `withCredentials: true` so zero existing client flows break.
- Removal of `localStorage` token storage can be performed in a subsequent dedicated release once all direct file-access links are confirmed cookie-only.
