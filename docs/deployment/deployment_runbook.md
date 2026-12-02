# Zero-Downtime Deployment Runbook — DS16

> **Important:** Do not execute on production until the approved Git commit is pushed and reviewed. Never modify `reachx` (`port 3003`).

## 1. One-Time VPS Directory & Nginx Preparation (First Release Only)

```bash
# 1. Create release and shared directories
sudo mkdir -p /var/www/ds16-releases /var/www/ds16-shared/shared-config /var/log/ds16
sudo chown -R advait:advait /var/www/ds16-releases /var/www/ds16-shared /var/log/ds16

# 2. Copy production .env and link existing uploads (do NOT delete or move live uploads abruptly)
cp /var/www/ds16-final-version/server/.env /var/www/ds16-shared/shared-config/server.env
chmod 600 /var/www/ds16-shared/shared-config/server.env
ln -sfn /var/www/ds16-final-version/server/uploads /var/www/ds16-shared/uploads

# 3. Install Nginx upstream include & virtual host (preserving existing Certbot certs)
sudo cp deploy/nginx/ds16-upstream.inc.example /etc/nginx/conf.d/ds16-upstream.inc
# Merge/apply deploy/nginx/crm.designstudio16.co.in.conf into /etc/nginx/sites-available/crm.designstudio16.co.in
sudo nginx -t && sudo systemctl reload nginx
```

## 2. Standard Blue-Green Release Procedure

```bash
cd /var/www/ds16-final-version
git fetch origin main
git checkout main
git pull --ff-only origin main

# Run full zero-downtime deployment (preflight + DB backup + immutable build + standby start + 5x health gate + Nginx reload)
bash deploy/deploy-blue-green.sh HEAD
```

If backward-compatible expand migrations are included in the release:
```bash
bash deploy/deploy-blue-green.sh HEAD --run-migrations
```

## 3. Post-Deployment Observation & Old Instance Retirement

1. Monitor logs and metrics for 10–15 minutes:
   - `pm2 list`
   - `pm2 logs ds16-green --lines 50` (or `ds16-blue`)
   - `sudo tail -n 50 /var/log/nginx/error.log`
   - `curl -s https://crm.designstudio16.co.in/api/health/ready`
2. Once confirmed stable, gracefully retire the previous standby instance and prune old releases (always keeping `release-current` and `release-previous`):
   ```bash
   bash deploy/cleanup-releases.sh
   ```
