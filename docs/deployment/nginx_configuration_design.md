# Nginx Configuration Design — `crm.designstudio16.co.in`

## 1. Design Goals

- Serve fingerprinted Vite static assets directly from Nginx with 1-year `immutable` caching.
- Never cache `index.html` (`no-cache, must-revalidate`) so new releases are picked up immediately.
- Proxy `/api/` and `/uploads/` to `upstream ds16_backend` (`/etc/nginx/conf.d/ds16-upstream.inc`), supporting zero-downtime blue-green switching and graceful `systemctl reload nginx`.
- Preserve Certbot HTTPS, `reachx.world` isolation, and authenticated `/uploads/` protection (never expose `server/uploads` as a static directory).

## 2. Caching Matrix

| Location / Resource | Cache-Control Policy | Handler |
|---|---|---|
| `/assets/*` (hashed JS/CSS/fonts) | `public, max-age=31536000, immutable` | Nginx `root` |
| Root static images (`/favicon.png`, `/logo.jpg`) | `public, max-age=86400` | Nginx `root` |
| `/index.html` & SPA fallback `/` | `no-cache, must-revalidate` | Nginx `try_files` |
| `/api/*` | Controlled by Express (`private, no-cache` / `ETag` / `no-store`) | `proxy_pass http://ds16_backend` |
| `/uploads/*` | `private, max-age=3600` (Express `authenticate` required) | `proxy_pass http://ds16_backend` |

## 3. Compression & Proxy Settings

- `gzip on; gzip_comp_level 5; gzip_min_length 1024; gzip_vary on;` for `text/plain`, `text/css`, `application/json`, `application/javascript`, `text/xml`, `application/xml`, `image/svg+xml`.
- `client_max_body_size 210M;` to match Multer's 200 MB upload limit.
- `proxy_http_version 1.1` with `keepalive 32` and `proxy_set_header Connection ""`.
- Reference template: `deploy/nginx/crm.designstudio16.co.in.conf` and `deploy/nginx/ds16-upstream.inc.example`.
