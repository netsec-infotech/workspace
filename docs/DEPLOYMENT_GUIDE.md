# NetSec InfoTech ERP — Deployment Guide (Hostinger VPS / Ubuntu / Nginx / PM2 / Docker)

*(Full Dockerfiles, `docker-compose.yml`, Nginx config, PM2 `ecosystem.config.js`, and backup/restore scripts will be created in Phase 6.)*

## Required Production Environment Variables
See `server/.env.example` and `client/.env.example`. Never commit real `.env` files.

## Key Requirements Before Go-Live
1. Set a strong `JWT_SECRET` (32+ random characters).
2. Set `ALLOWED_ORIGINS` to your production HTTPS domain(s).
3. Configure PostgreSQL credentials (`DB_*`) and run versioned migrations.
4. Set `STORAGE_DRIVER=local` (with persistent volume mounted at `STORAGE_LOCAL_DIR`) or `s3`.
5. Configure `EMAIL_PROVIDER=smtp` with real SMTP credentials for password reset & notifications.
6. Confirm official Company Master Details in `/settings` (GSTIN, PAN, Address, Bank Details).
7. Enable HTTPS via Let's Encrypt / Certbot in Nginx and schedule daily `pg_dump` backups.
