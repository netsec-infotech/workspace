# NetSec InfoTech ERP — API Documentation

**Base URL:** `http://localhost:5000/api` (or `NEXT_PUBLIC_API_URL`)  
**Auth Header:** `Authorization: Bearer <jwt>` (required on all routes except `/api/health`, `/api/auth/login`, `/api/auth/forgot-password`, `/api/auth/reset-password`, and authenticated webhook `/api/alerts/webhook`)

*(Endpoint inventory updated as each phase completes.)*

## Core Endpoints
- `GET /api/health` — Live DB connectivity check (`SELECT 1`)
- `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `POST /api/auth/change-password`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`
- `GET/POST/PUT/DELETE /api/auth/users`, `GET/POST/PUT /api/auth/roles`
- `GET /api/stats` — Live PostgreSQL executive dashboard metrics
- `GET/POST/DELETE /api/files`, `GET /api/files/:id/download` — Authenticated multipart upload & download
- `GET/POST/PUT/PATCH/DELETE /api/invoices` (supports `?doc_type=quotation|invoice`), `POST /api/invoices/convert-from-quotation/:id`
- `GET /api/payments/stats`, `GET/POST/DELETE /api/payments` — Transactional invoice reconciliation
- `GET/POST /api/reports`, `GET /api/reports/:id/download`, `GET /api/reports/finance/summary`, `GET /api/reports/finance/export?format=csv|xlsx|pdf`
- `GET/POST/PUT/DELETE /api/tasks`, `POST /api/tasks/:id/comments`
- `GET/POST/PUT/DELETE /api/calendar`
- `GET/POST/PUT/DELETE /api/leaves`, `PATCH /api/leaves/:id/status`, `GET /api/leaves/balances`, `GET/POST /api/leaves/holidays`
- `GET/POST/PUT/DELETE /api/hrms/documents`, `GET/POST/PUT/DELETE /api/hrms/policies`, `POST /api/hrms/policies/:id/acknowledge`
- `GET/POST/PUT/DELETE /api/performance/goals`, `GET/POST/PUT/DELETE /api/performance/reviews`, `GET/POST /api/performance/cycles`
- `GET/POST/PUT/DELETE /api/recruitment/jobs`, `GET/POST/PUT/DELETE /api/recruitment/candidates`, `GET/POST/PUT /api/recruitment/interviews`
- `GET/POST/PUT/DELETE /api/tickets`, `GET/POST /api/tickets/:id/comments`
- `GET/POST/PATCH/DELETE /api/alerts`, `POST /api/alerts/webhook`
- `GET /api/notifications`, `PATCH /api/notifications/:id/read`, `PATCH /api/notifications/read-all`
- `GET /api/search?q=<term>` — Role-aware global search
- `GET/POST /api/chat/channels`, `GET/POST /api/chat/channels/:id/messages`
- Existing DB-backed modules: `/api/clients`, `/api/services`, `/api/projects`, `/api/expenses`, `/api/employees`, `/api/team`, `/api/attendance`, `/api/payroll`, `/api/settings`
