# NETSEC WORKSPACE — RELEASE 2 API INVENTORY

## Reused Release 1 APIs (`/api/crm`)
- `GET /api/crm/meta` · `GET /api/crm/reports` · `GET /api/crm/leads/export/csv`
- `GET/POST/PUT/DELETE /api/crm/leads` · `PATCH /api/crm/leads/:id/stage` · `POST /api/crm/leads/bulk-import` · `POST /api/crm/leads/bulk-delete`
- `GET/POST/DELETE /api/crm/leads/:id/followups` · `PATCH /api/crm/followups/:id`
- `POST /api/crm/leads/:id/activities` · `POST /api/crm/leads/:id/ai-draft`
- `GET/POST/DELETE /api/crm/companies` · `POST /api/crm/companies/bulk-delete`
- `GET /api/crm/contacts` · `POST /api/crm/contacts/bulk-delete`
- `GET/POST/DELETE /api/crm/campaigns` · `POST /api/crm/campaigns/:id/launch`
- `GET /api/crm/scraper/jobs` · `POST /api/crm/scraper/run` · `POST /api/crm/scraper/jobs/:id/import`
- `GET/POST/DELETE /api/crm/suppression`

## New Release 2 APIs (`/api/crm/r2`)
- `GET /api/crm/r2/dashboard` — KPIs, monthly trends, industry/country/source breakdowns
- `GET/POST/PUT/DELETE /api/crm/r2/meetings` — meeting & appointment management
- `GET/POST/PUT/DELETE /api/crm/r2/quotations` — CRM quotations & line items (decimal-safe)
- `GET/POST/PATCH/DELETE /api/crm/r2/automations` — automation rules CRUD
- `GET /api/crm/r2/automations/logs` — execution history
- `POST /api/crm/r2/automations/run-overdue` — scans overdue follow-ups & creates notifications/logs idempotently
- `GET/PUT /api/crm/r2/scoring-rules` · `POST /api/crm/r2/scoring/recalculate`
- `GET /api/crm/r2/team-performance` · `GET/POST /api/crm/r2/targets`
- `POST /api/crm/r2/assistant` — authorized natural-language CRM query assistant
- `GET /api/crm/r2/integrations/status` — honest credential/configuration health check
