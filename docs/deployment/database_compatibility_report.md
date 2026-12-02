# Database Compatibility & Pool Sizing Report — DS16

## 1. Connection Pool Budget (`server/db/index.js`)

- Default `DB_POOL_MAX`: `8` connections per Node.js process (`idleTimeoutMillis: 10000`, `connectionTimeoutMillis: 5000`, `options: "-c timezone=Asia/Kolkata"`).
- PostgreSQL default `max_connections` on Ubuntu is typically `100`.
- **Capacity Math:**
  - Single-instance Blue (`1` worker) + Green (`1` worker) during cutover: `8 + 8 = 16` max connections.
  - 2-worker Blue (`2 * 8 = 16`) + 2-worker Green (`2 * 8 = 16`) during cutover: `32` max connections (safely within PostgreSQL `100` limit).
  - Recommended `DB_POOL_MAX=6` if scaling beyond 2 workers per color.

## 2. Rolling / Zero-Downtime Migration Policy

- `server/utils/migrator.js` uses `pg_advisory_lock(987654321)` and `schema_migrations` tracking inside per-file transactions.
- **No automatic migrations on server startup:** Migrations are only executed when explicitly invoked (`node utils/migrator.js` or `--run-migrations`), preventing accidental schema locks during PM2 restarts.
- **Expand-and-Contract Rule:**
  1. **Expand:** Add nullable columns, new tables, or `CONCURRENTLY` indexes while both Blue and Green remain compatible.
  2. **Deploy:** Roll out the new release via blue-green switch.
  3. **Contract:** Drop legacy columns/tables only in a later release after the previous version is retired.

## 3. Compatibility Status

- This release introduces **zero destructive schema changes** and **zero required migrations**; Blue and Green share the exact existing PostgreSQL schema.
