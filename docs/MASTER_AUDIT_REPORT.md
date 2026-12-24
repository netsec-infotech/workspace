# NetSec InfoTech ERP — Master Audit Report

**Audit Date:** 2026-12-22  
**Repository Root:** `g:\NetSec InfoTech\Netsec_workplace`  
**Frontend:** Next.js 14.2.3 (App Router, React 18, TypeScript, Tailwind CSS)  
**Backend:** Node.js v24.21.0 + Express 4.19.2  
**Database:** PostgreSQL (live `netsec_db`, 19 tables verified)

---

## 1. Live Database Snapshot (Pre-Upgrade)

| Table | Rows | Notes |
| --- | ---: | --- |
| `clients` | 10 | Active client directory |
| `employee_attendance` | 1 | Only 1 row; route previously fabricated missing rows as `Present` |
| `employees` | 5 | Separate from `users` & `team_members` |
| `expense_categories` | 7 | Standard categories |
| `expenses` | 11 | Most complete module |
| `invoices` | 55 | Shared table (`doc_type = invoice | quotation`) |
| `leave_balances` | 1 | Only 1 row; no `leave_requests` table |
| `payments` | 9 | No transactional partial-payment reconciliation |
| `payroll_records` | 19 | Hardcoded defaults & flat ₹55,000 generation |
| `project_timeline` | 7 | Chart seed |
| `projects` | 26 | Tasks/files/activity stored as JSONB blobs |
| `reports` | 6 | Metadata only; no real file generation |
| `roles` | 11 | RBAC matrix stored in JSONB |
| `security_alerts` | 7 | Basic CRUD; no pagination/delete/webhook |
| `services` | 14 | Active catalog |
| `settings` | 3 | Conflicting hardcoded defaults (Noida vs Vadodara; 3 GSTINs) |
| `team_members` | 1 | Imperfectly synced duplicate of `users` |
| `tickets` | 24 | `PUT` ignored `description`; `Math.random()` ticket numbers |
| `users` | 2 | Plaintext passwords; no bcrypt/JWT |

## 2. Critical Security Findings (P0/P1)

- **P0:** Universal backdoor passwords (`admin@123`, `password123`) in `server/src/routes/auth.js`.
- **P0:** Plaintext password storage & leakage (`GET /api/auth/users/:id` returned `password`).
- **P0:** Unsigned dummy tokens (`token-${user.id}-${Date.now()}`) and zero server-side auth middleware on any route.
- **P0:** Client-side offline login bypass & prefilled credentials in `client/src/app/login/page.tsx`.
- **P0:** Fail-open RBAC in `client/src/utils/rbac.ts` (defaults to `fullAccessPermission` when logged out).
- **P1:** Open CORS (`*`), 50MB JSON body limit, no `helmet`, no rate limiting, no request validation, raw error leakage, fake `/api/health`.

## 3. Mock / `localStorage`-Only Modules Identified

- **Backend mocks:** `stats.js` (hardcoded JSON), `calendar.js` (5-item array), `files.js` (5-item array), `quotations.js` (in-memory array), `reports.js` (`Math.random()` sizes, dummy downloads).
- **Frontend-only / `localStorage`:** `/calendar`, `/calendar/add-event`, `/team/assign-task`, `/team/my-tasks` (`tasksStore.ts`), `/finance/reports`, `/hrms` dashboard, `/hrms/leave`, `/hrms/documents`, `/hrms/performance`, `/hrms/policies`, `/hrms/recruitment`, `/team/chat`, `/team/view`, `/team/create`, 15 `/employee/*` pages.
- **Hardcoded URLs & Alerts:** 37 files hardcoding `http://localhost:5000`; 52 `alert()` calls across 19 frontend files.
- **Stock/AI Images:** 14 files in `client/public/` (with duplicates/AI login banners) + 152 frontend and 104 backend `images.unsplash.com` references.

## 4. Product Scope & Route Evaluation (Section 12)

| Module / Route | Current State | Recommendation | Rationale |
| --- | --- | --- | --- |
| `/quotations` & `/api/quotations` | In-memory mock vs `invoices` table | **Consolidate (v1.0)** | Standardize on `/api/invoices?doc_type=quotation` |
| `/team/view`, `/team/create` | Static duplicates of `/team`, `/team/new` | **Consolidate (v1.0)** | Redirect/replace with unified `/team` DB-backed views |
| `/hrms/recruitment` | Static UI | **Implement DB API (v1.0)** | Requested in Phase 2 (`GET/POST/PUT/DELETE` jobs, candidates, interviews) |
| `/hrms/performance` | Static UI | **Implement DB API (v1.0)** | Requested in Phase 2 (goals, reviews, cycles) |
| `/team/chat` | Static UI + `alert()` | **v1.0 DB-backed basic chat OR hide** | Implement PostgreSQL-backed channels/messages API so no dead chat screen remains; real-time WebSocket upgrade documented for v1.1 |
| Google SSO button | Calls `alert()` | **Remove/hide button (v1.0)** | No OAuth credentials provided; hide until OAuth env vars are configured |
| `/employee/*` (15 pages) | Static duplicate headers | **Evaluate / Wire core routes** | Core redirects already exist in `next.config.js`; consolidate duplicates rather than maintaining two divergent UIs |
