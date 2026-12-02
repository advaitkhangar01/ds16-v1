# Emergency & Controlled Rollback Runbook — DS16

## 1. Application Rollback (Zero-Downtime Traffic Restore)

Because the previous instance (`ds16-blue` on `3002` or `ds16-green` on `3004`) remains running during the observation window, rolling back takes ~1 second with zero dropped sessions:

```bash
cd /var/www/ds16-final-version
bash deploy/rollback.sh
```

What `deploy/rollback.sh` does:
1. Verifies the standby/previous port passes `/api/health/live` and `/api/health/ready` (or restarts it from `release-previous` if already stopped).
2. Restores `release-current` symlink to `release-previous`.
3. Atomically rewrites `/etc/nginx/conf.d/ds16-upstream.inc` to the previous port.
4. Runs `sudo nginx -t` and `sudo systemctl reload nginx`.

## 2. Database Rollback (Only If Needed)

- **Important:** Application rollback does **not** automatically revert database changes.
- Because all migrations follow the **expand-and-contract** pattern, the previous application release remains compatible with expanded schemas, so DB restore is normally unnecessary.
- If a full point-in-time DB restore is ever required, locate the verified pre-deploy snapshot in `~/ds16_backups/ds16_pre_deploy_*.sql` and restore during a maintenance window.
