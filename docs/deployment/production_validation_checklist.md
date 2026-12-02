# Production Validation Checklist — DS16

## Pre-Release Gate (Local / CI)
- [x] `server/tests/health.test.js` passing
- [x] `server/tests/schedulerSafety.test.js` passing (concurrent advisory lock verified)
- [x] `server/tests/etagAndCsrf.test.js` passing
- [x] `server/tests/uploadsSecurity.test.js` & `apiAndFileReliability.test.js` passing
- [x] `client` Vite production build succeeds with 0 >500 kB chunk warnings
- [ ] Full `server` Jest test suite reviewed and passing
- [ ] Changes reviewed and committed to Git (`main`)

## VPS Cutover Gate (Live Server)
- [ ] `reachx` (port `3003`, `reachx.world`) verified untouched before and after deploy
- [ ] `deploy/preflight.sh` passes and pre-deploy `pg_dump` backup verified (`>= 1 KB`)
- [ ] `deploy/build.sh` creates immutable release with symlinked `server/.env` and `server/uploads`
- [ ] Standby instance (`ds16-green` on `3004`) passes 5 consecutive `/api/health/live` and `/api/health/ready` checks
- [ ] `sudo nginx -t` passes and `sudo systemctl reload nginx` completes without dropping connections
- [ ] Authenticated API, `/uploads/` image & PDF download, and Excel/PDF exports verified on `https://crm.designstudio16.co.in`
- [ ] `ETag` / `304 Not Modified` and `Cache-Control: public, max-age=31536000, immutable` on `/assets/*` verified via `curl -I`
- [ ] Rollback drill (`bash deploy/rollback.sh`) verified
- [ ] `bash deploy/cleanup-releases.sh` executed only after observation window passes cleanly
