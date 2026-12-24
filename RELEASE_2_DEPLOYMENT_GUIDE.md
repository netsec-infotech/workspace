# NETSEC WORKSPACE — RELEASE 2 DEPLOYMENT GUIDE

## 1. Apply Database Migrations (in order)
```bash
cd server
node src/db/migrate_production_v1.js
node src/db/migrate_nexus_tasks_v2.js
node src/db/migrate_nexus_crm_v3.js
node src/db/migrate_nexus_itsm_v4.js
node src/db/migrate_nexus_v5.js
node src/db/migrate_nexus_chat_comments_v6.js
node src/db/migrate_release_2_crm.js
```

## 2. Required Environment Variables (`server/.env`)
Core (required): `NODE_ENV=production`, `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `JWT_SECRET` (32+ chars), `ALLOWED_ORIGINS`.

External Integrations (optional — status shown honestly on `/crm/settings`):
- **Email (SMTP / Gmail / M365):** `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`
- **WhatsApp Business Cloud API:** `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID`
- **Google Places Lead API:** `GOOGLE_PLACES_API_KEY`
- **LinkedIn Research API:** `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET`

## 3. Build & Start
```bash
cd client && npm.cmd run build && npm.cmd start
cd server && npm.cmd start
```
