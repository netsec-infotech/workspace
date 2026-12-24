# NetSec InfoTech Platform — Complete Workspace Audit & Production-Readiness Scope of Work (SOW)

**Workspace:** `g:\NetSec InfoTech\Netsec_workplace`  
**Audit Date:** 2026-12-22  
**Tech Stack:** Next.js 14.2.3 (App Router, React 18, TypeScript, Tailwind CSS, Recharts, Lucide, `html2pdf.js`) · Node.js + Express 4.19.2 · PostgreSQL (`pg` 8.12.0)  
**Purpose:** Establish a factual baseline of what is completed vs. pending across frontend, backend, database, security, and media assets, and define a phased Scope of Work to take the platform to production readiness (including removal of all AI-generated and stock placeholder images).

> [!NOTE]
> This document is strictly an audit and SOW. **No application code or image assets were modified or deleted** during this audit.

---

## 1. Executive Summary & Audit Verdict

| Metric | Count / Result | Notes |
| --- | --- | --- |
| Frontend App Router pages (`page.tsx`) | **83** | Mix of DB-connected pages, mock/`localStorage` prototypes, redirects, and tiny stubs |
| Frontend UI components (`src/components/*.tsx`) | **30** | Includes dashboard charts, Sidebar, Header, Expenses sub-components, Invoice/Tax/Role views |
| Backend REST route modules (`server/src/routes/*.js`) | **19** | 15 use PostgreSQL; **4 return hardcoded/in-memory mock data** |
| Database migration & seed scripts (`server/src/db/*.js`) | **23** | Unmanaged loose scripts (no ordered migration runner or tracking table) |
| Static assets in `client/public/` | **14** | Includes duplicate copies (identical SHA-256 hashes) & AI-generated login hero banners |
| Hardcoded `images.unsplash.com` URLs | **256** | **152** in `client/src` + **104** in `server/src` |
| Files with hardcoded `http://localhost:5000` | **37** | No environment-driven API base URL helper |
| Browser `alert()` placeholder dialogs | **52** | Across 19 frontend files (login SSO/forgot password, uploads, CRUD notices, etc.) |
| Frontend TypeScript check (`tsc.cmd --noEmit`) | **PASS (0 errors)** | Type-checks cleanly |
| Backend JS syntax check (`node --check`) | **PASS (0 errors)** | All `server/src/**/*.js` parse cleanly |
| DevOps / Security Baseline | **NOT STARTED** | No `.env`, `.env.example`, `.gitignore`, Dockerfile, CI/CD, ESLint config, or tests |

### Overall Production-Readiness Verdict: **Prototype / Partial MVP — NOT Production-Ready**

While the UI coverage is extensive and the codebase compiles cleanly (`tsc` and `node --check` pass), **critical security holes**, **mock/static backend endpoints**, **disconnected frontend modules**, **duplicate data models (3 separate user/employee tables)**, and **extensive AI-generated/stock placeholder media** block production deployment.

---

## 2. Module-by-Module Completion Matrix

Legend:
- **DB-Connected** — Reads/writes PostgreSQL end-to-end (still requires auth, validation, and hardening before production)
- **Partial / Mixed** — Connected to DB/API, but has major missing features, mock fallbacks, race conditions, or disconnected sub-pages
- **Mock / `localStorage` Only** — UI exists, but **no real backend persistence**
- **Stub / Redirect / Orphan** — Empty/tiny wrapper, redirect, or unlinked legacy route

### 2.1 Backend API Modules (`server/src/routes/`)

| Module / File | Status | Endpoints Present | Key Audit Findings & Gaps |
| --- | --- | --- | --- |
| `expenses.js` (1,188 lines) | **DB-Connected (Needs Hardening)** | Categories CRUD, summary, list/detail/create/update/delete, approve/reject/resubmit/pay, recurring toggle/generate, receipt attach/delete | Most complete backend module. Runs DDL/migrations inline at runtime (`ensureTable()`). Receipt upload stores metadata/URL strings — **no real multipart file upload (`multer` / S3 / disk)**. Needs auth, validation, and clean migration separation. |
| `clients.js` | **DB-Connected (Needs Hardening)** | `GET/POST/PUT/DELETE` | Missing `GET /:id`, validation, unique email/GSTIN checks, pagination, auth, and relational linkage to projects/invoices. |
| `services.js` | **DB-Connected (Needs Hardening)** | `GET/GET :id/POST/PUT/PATCH :id/status/DELETE` | `active_projects` is a static stored number instead of computed from `projects`. Missing validation & auth. |
| `projects.js` | **Partial / Mixed** | `GET/GET :id/POST/PUT/PATCH/DELETE` | `project_code` uses `COUNT(*) + 1` (race condition / duplicates after delete). Runs `ALTER TABLE` on startup. `tasks`, `files`, and `activity_log` are stored as JSONB blobs instead of normalized tables. `DELETE` returns `{ success: true }` even when ID doesn't exist. `PUT` only accepts numeric `id` while `GET` accepts `id` or `project_code`. |
| `tickets.js` | **Partial / Mixed** | `GET/POST/GET :id/PUT/DELETE` | `PUT` destructures `description` but ignores it (also ignores `subtitle`, `project`, `assignee_avatar`). `ticket_no` uses `Math.random()`. Hardcoded default assignee (`'Himanshu'`) and Unsplash avatar URL. No comments/activity/SLA backend. |
| `invoices.js` | **Partial / Mixed** | `GET /next-number`, `GET/POST`, `POST /convert-from-quotation/:id`, `PATCH /:id/status`, `DELETE` | **Missing `PUT /:id` (edit invoice/quotation).** Race condition in `getNextDocumentNumber` (no DB sequence/locking). Hardcoded fallback bank details (`HDFC0001234` / `50200038914567`). Quotations share the `invoices` table while `/api/quotations` is a separate mock route. |
| `payments.js` | **Partial / Mixed** | `GET /stats`, `GET/POST/DELETE` | `receipt_no` uses `Math.random()` with hardcoded FY `24-25`. Hardcoded fallback GSTIN `24AAACZ7769A1Z9`. Marking an invoice `'Paid'` ignores partial payments / amount mismatches and has no DB transaction. |
| `settings.js` | **Partial / Mixed** | `GET/PUT`, `GET/PUT /tax`, `PUT /:section`, `GET/POST /bank-accounts` | `PUT /:section` allows writing **any arbitrary key** into `settings` table. Bank account numbers stored unmasked in JSON; DB failures silently return `DEFAULT_BANK_ACCOUNTS` with HTTP 200. Conflicting hardcoded defaults (Noida UP address vs. Vadodara Gujarat; multiple GSTINs). |
| `team.js` | **Partial / Mixed** | `GET/GET :id/POST/PUT/DELETE` | Imperfectly synced duplicate of `users` and `employees`. `POST` sets plaintext `'Admin@123'`. `PUT` and `DELETE` do **not** sync back to `users` or `employees`. No uniqueness validation. |
| `employees.js` | **Partial / Mixed** | `GET/GET :id/POST/PUT/DELETE` | Completely separate from `users` and `team_members`. `POST` injects hardcoded fake defaults (`₹85,000`, `₹5,10,000`, `{present: 20, absent: 3...}`, `performanceScore: 85`). |
| `attendance.js` | **Partial / Mixed** | `GET /organization`, `POST /record`, `GET /`, `POST /check-in`, `POST /check-out`, `POST /notes` | Hardcoded default date `'2026-10-30'`. `LEFT JOIN` + `COALESCE` fabricates missing attendance rows as `'Present'` (`09:00 AM`–`06:00 PM`, `9h 00m`)! Hardcoded fallback `attendanceRate = 92`. Unsplash avatar fallback. |
| `payroll.js` | **Partial / Mixed** | `GET /`, `PUT /:id/status`, `POST /generate` | Runs `CREATE TABLE` + hardcoded seed on import. `POST /generate` hardcodes identical salary (`55000 / 7500 / 5800 / 56700`) for every user. Hardcoded `'October 2026'` / `'November 2026'`. No edit/delete, payslip PDF, tax/PF/ESI calculation, or attendance/leave integration. |
| `alerts.js` | **Partial / Mixed** | `GET /`, `PATCH /:id/status`, `POST /` | Basic CRUD only; simulated SOC trigger; no delete, filtering pagination, audit trail, or real SIEM/webhook ingestion. |
| `reports.js` | **Partial / Mixed** | `GET /`, `POST /generate` | Fake report generation — creates DB metadata with `Math.random()` file size and **never generates a real PDF/XLSX file**. |
| `auth.js` | **CRITICAL — INSECURE** | `POST /login`, `GET /me`, Roles CRUD + duplicate, Users CRUD | Plaintext passwords, **universal backdoor passwords**, unsigned dummy tokens, no auth/RBAC middleware anywhere, `GET /api/auth/users/:id` leaks `password`, `GET /api/auth/me` defaults to Super Admin. (See Section 4.) |
| `stats.js` | **Mock / Static Only** | `GET /` | **100% hardcoded JSON object** — does NOT query PostgreSQL at all (static `28 projects`, `56 clients`, `₹12,48,000`, `May 2024` dates). |
| `calendar.js` | **Mock / Static Only** | `GET /` | **100% hardcoded 5-item array** — no DB, no POST/PUT/DELETE. |
| `files.js` | **Mock / Static Only** | `GET /` | **100% hardcoded 5-item array** — no DB, no upload/download/delete, no storage integration. |
| `quotations.js` | **Mock / In-Memory Only** | `GET /`, `POST /` | **In-memory JS array** that resets on server restart; conflicts with `invoices.js` (`doc_type = 'quotation'`). |

#### Completely Missing Backend Modules
- **Leave Management API** (`/api/leaves` — requests, approvals, balances, holiday calendar)
- **HRMS Documents & Policies API** (`/api/hrms/documents`, `/api/hrms/policies`)
- **Performance Management API** (`/api/performance` — KPIs, appraisals, goals, reviews)
- **Recruitment / ATS API** (`/api/recruitment` — jobs, candidates, interviews)
- **Tasks API** (`/api/tasks` — normalized relational tasks linked to projects & users; currently `localStorage`-only via `tasksStore.ts`)
- **Internal Team Chat API + WebSocket/Realtime** (`/api/chat` + Socket.io / SSE)
- **Notifications API** (`/api/notifications` — header badge `5` is hardcoded)
- **Global Search API** (`/api/search` — `Ctrl+K` search)
- **Audit Log API** (`/api/audit-logs`)
- **Real File Upload & Storage Service** (`multer` + local disk / S3 / R2 / GCS + signed URLs + MIME/size validation)
- **Password Reset / Email / Notification Service** (`nodemailer` / Resend / SES)
- **Google SSO / OAuth 2.0** (if required; button currently calls `alert()`)

---

### 2.2 Frontend Modules (`client/src/app/` — 83 `page.tsx` routes)

#### A. DB/API-Connected Pages (Require Hardening: Auth, Env API URL, Validation, Toast instead of `alert()`)
- `/clients` — Connected to `/api/clients`
- `/services`, `/services/new`, `/services/[id]`, `/services/[id]/edit` — Connected to `/api/services`
- `/projects`, `/projects/new`, `/projects/[id]`, `/projects/[id]/edit` — Connected to `/api/projects` & `/api/clients` (also uses `localStorage` in detail view)
- `/tickets`, `/tickets/new`, `/tickets/[id]`, `/tickets/[id]/edit` — Connected to `/api/tickets` (**not linked in `Sidebar.tsx`**)
- `/security-alerts` — Connected to `/api/alerts` (**not linked in `Sidebar.tsx`**)
- `/invoices` — Connected to `/api/invoices`, `/api/clients`, `/api/settings/tax`, `/api/settings/bank-accounts` (PDF export via client-side `html2pdf.js`)
- `/payments` — Connected to `/api/payments`
- `/finance/expenses` — Connected to `/api/expenses`, `/api/employees`, `/api/projects`
- `/hrms/attendance` — Connected to `/api/attendance` (note: also uses `localStorage` & default `'2026-10-30'`)
- `/hrms/payroll` — Connected to `/api/payroll`
- `/hrms/employees`, `/hrms/employees/new`, `/hrms/employees/[id]`, `/hrms/employees/[id]/edit` — Indirectly wired via `employeesStore.ts` to `/api/employees`, **but `hrms/employees/page.tsx` calls synchronous `getStoredEmployees()` (`localStorage`) with fallback `INITIAL_EMPLOYEES`** rather than reliably syncing from server
- `/team`, `/team/new`, `/team/[id]`, `/team/[id]/edit`, `/team/users/[id]`, `/team/users/[id]/edit` — Connected to `/api/team`, `/api/auth/users`, `/api/auth/roles`
- `/settings` — Connected to `/api/settings`
- `/profile` — Connected to `/api/auth/me`, `/api/auth/users/:id`
- `/login` — Connected to `/api/auth/login` (**contains insecure offline bypass & prefilled credentials**)

#### B. Connected to Mock/Fake Backend Endpoints (Look Wired, Actually Static/Fake)
- `/` (Dashboard) — Fetches `/api/stats` (100% hardcoded) + has hardcoded fallback metrics + hardcoded `dateStr="Mon, 16 May 2024"` + dead `MoreVertical` button on Recent Projects
- `/files` — Fetches `/api/files` (static array); Upload & Download buttons just trigger `alert()` (**not linked in `Sidebar.tsx`**)
- `/reports` — Fetches `/api/reports` (DB metadata only); download button generates a dummy client file (**comment literally says "Generate dummy file download"**)

#### C. Frontend-Only Prototypes (ZERO Backend API — Pure Static / `localStorage`)
| Route(s) | Data Source | Status / Needed |
| --- | --- | --- |
| `/calendar`, `/calendar/add-event` | `localStorage` (`netsec_calendar_events`) | Needs DB-backed `/api/calendar` CRUD + attendee invites |
| `/finance/reports` | Hardcoded arrays in page | Needs real aggregation queries across `invoices`, `payments`, `expenses`, `payroll` + real CSV/PDF export |
| `/hrms` (HRMS Dashboard) | Hardcoded static data | Needs live `/api/hrms/stats` aggregation |
| `/hrms/leave` | Hardcoded state | Needs `/api/leaves` backend |
| `/hrms/documents` | Hardcoded state + `alert()` | Needs `/api/hrms/documents` + real file upload/storage |
| `/hrms/performance` | Hardcoded state + `alert()` | Needs `/api/performance` backend |
| `/hrms/policies` | Hardcoded state + `alert()` | Needs `/api/hrms/policies` backend |
| `/hrms/recruitment` | Hardcoded state | Needs `/api/recruitment` backend |
| `/team/view`, `/team/view/[id]` | Hardcoded static data | Duplicate of `/team`; unify with DB-backed `/api/team` / unified users API |
| `/team/create` | Static form + `alert()` | Duplicate of `/team/new`; consolidate into one DB-backed flow |
| `/team/assign-task`, `/team/my-tasks` | `tasksStore.ts` (`localStorage`, `INITIAL_TASKS`) | Needs normalized `/api/tasks` backend synced with project tasks |
| `/team/chat` | Hardcoded UI + `alert()` | Needs `/api/chat` + realtime WebSocket/SSE (or descope if not MVP) |
| `/employee/*` (15 non-redirected pages: `apply-leave`, `completed-tasks`, `holidays`, `leave-history`, `my-calendar`, `my-documents`, `my-performance`, `my-projects`, `my-tasks`, `notifications`, `service-reports`, `service-visits`, `settings`, `support-tickets`, `task-board`) | Hardcoded static UI with duplicated fake Header (`Mon, 16 May 2024`, `"Himanshu Chavda"`, Unsplash avatar) | Decide whether to **wire to real APIs** (with shared `Header`) or **remove/redirect** duplicate routes (`my-tasks`, `my-projects`, `my-calendar` already redirect in `next.config.js` despite dead `page.tsx` files existing!) |
| `/employee/profile` | Fetches `/api/auth/me` + `localStorage` | Consolidate with `/profile` or secure properly |

#### D. Tiny Wrapper / Redirect / Placeholder Pages (< 1 KB)
- `/calendar/events/new/page.tsx` (48 B)
- `/hrms/users/page.tsx` (58 B)
- `/team/roles/new/page.tsx` (42 B)
- `/team/roles/create/page.tsx` (757 B)
- `/team/users/edit/page.tsx` (164 B), `/team/users/view/page.tsx` (173 B)
- `/hrms/employees/edit/page.tsx` (176 B), `/hrms/employees/view/page.tsx` (177 B)
- `/employee/page.tsx` (622 B — redirected in `next.config.js`), `/employee/attendance/page.tsx` (639 B — redirected in `next.config.js`)
- `/finance/expenses/categories/page.tsx` (654 B), `/finance/expenses/new/page.tsx` (634 B), `/finance/tax-configuration/page.tsx` (614 B)
- `/invoices/configure-tax/page.tsx` (610 B), `/invoices/new/page.tsx` (652 B)
- `/quotations/page.tsx` (651 B), `/quotations/new/page.tsx` (663 B)

#### E. Global Shell Issues (`Header.tsx`, `Sidebar.tsx`, `layout.tsx`)
- `Sidebar.tsx` omits links to `/tickets`, `/security-alerts`, and `/files` (orphaned from main nav).
- `Header.tsx` notification bell shows a static hardcoded dropdown/badge (`"All notifications marked as read"` toast only — no backend).
- `Header.tsx` calls `fetch('http://localhost:5000/api/auth/me...')` without an auth token.
- `Header.tsx` links to `/`, `/login`, `/profile`, `/settings` only; global `Ctrl+K` search needs real backend search integration audit.
- `client/src/app/globals.css` / `layout.tsx`: loads Google Fonts (`Plus Jakarta Sans`) via external `<link>` instead of `next/font/google` (suboptimal performance & breaks offline/strict CSP).
- Missing React Error Boundaries (`error.tsx`, `global-error.tsx`) and loading skeletons (`loading.tsx`) across App Router segments.

---

## 3. Pending Work: AI-Generated & Stock Image Removal Plan

Per your request, **all AI-generated images, stock photos, and redundant duplicate assets must be removed** and replaced with clean, authentic NetSec InfoTech brand assets or code-based UI avatars/SVGs.

### 3.1 Inventory of `client/public/` (14 files)

| File | Size | SHA-256 (12-char) | Audit Classification | Recommended Action |
| --- | ---: | --- | --- | --- |
| `login-banner.jpg` | 233,373 B | `A868FA56D4F9` | **Duplicate / AI-generated login hero** (identical to `login-theme-hero.jpg`) | **Remove** |
| `login-theme-hero.jpg` | 233,373 B | `A868FA56D4F9` | **Duplicate / AI-generated login hero** (fallback in `login/page.tsx`) | **Remove** |
| `login-laptop-hero.jpg` | 49,008 B | `1A02692A0BDB` | **AI-generated / stock login hero** (rendered in `login/page.tsx:176`) | **Remove** — replace with clean SVG/CSS architectural graphic or real NetSec-approved illustration |
| `login-left-banner.jpg` | 72,292 B | `D4739F513CB5` | **Unused AI-generated / stock login banner** | **Remove** |
| `logo-black.png` | 292,442 B | `CC28E9E5CF3A` | **Duplicate logo** (identical to `logo-original.png`, `logo-uploaded.png`) | **Consolidate / Remove duplicates** |
| `logo-original.png` | 292,442 B | `CC28E9E5CF3A` | **Duplicate logo** | **Remove** (keep master outside `public/` if needed) |
| `logo-uploaded.png` | 292,442 B | `CC28E9E5CF3A` | **Duplicate logo** | **Remove** |
| `logo.png` | 91,421 B | `3C2CA7A06D99` | Active full logo (identical to `logo-transparent.png`) | **Verify brand ownership**; keep single canonical logo |
| `logo-transparent.png` | 91,421 B | `3C2CA7A06D99` | **Duplicate of `logo.png`** | **Remove** |
| `logo-icon.png` | 32,749 B | `10F0A839BE67` | Active icon logo (identical to `netsec-logo.png`, `netsec-ni-logo.png`) | **Verify brand ownership**; keep single canonical icon |
| `netsec-logo.png` | 32,749 B | `10F0A839BE67` | **Duplicate of `logo-icon.png`** | **Remove** |
| `netsec-ni-logo.png` | 32,749 B | `10F0A839BE67` | **Duplicate of `logo-icon.png`** | **Remove** |
| `netsec-theme-logo.png` | 30,835 B | `D8F586F16E17` | Used on `login/page.tsx:152,246` | **Verify** — keep only if official NetSec asset, else consolidate to `/logo.png` |
| `favicon.ico` | 261,336 B | `74D29E9D7169` | Oversized favicon (also duplicated at `client/src/app/favicon.ico`) | **Optimize & deduplicate** (single small multi-size `.ico` or `.png`/`.svg` icon) |

> **Target end state for `client/public/`:** 2–3 verified official brand assets only (`logo.png`, `logo-icon.png`, optimized `favicon.ico`). Zero AI-generated banners, zero duplicate copies.

### 3.2 External Stock Photo URLs (`images.unsplash.com`) — **256 Total Occurrences**

Every `https://images.unsplash.com/...` URL must be removed from source code, seed scripts, and live PostgreSQL records (`users.avatar_img`, `team_members.avatar_img`, `employees.avatar_img`, `tickets.assignee_avatar`, `payroll_records.avatar`).

- **Frontend (`client/src/` — 152 occurrences):**
  - Pages: `calendar/add-event`, `employee/*` (all 16 files), `hrms/documents`, `hrms/employees`, `hrms/leave`, `hrms/page.tsx`, `hrms/payroll`, `hrms/performance`, `hrms/recruitment`, `login`, `profile`, `projects/page.tsx`, `projects/new`, `projects/[id]`, `projects/[id]/edit`, `settings`, `team/page.tsx`, `team/chat`, `team/[id]/edit`, `team/users/[id]/edit`, `team/view/[id]`, `tickets/page.tsx`, `tickets/new`, `tickets/[id]`, `tickets/[id]/edit`
  - Components: `AddCalendarEventModal.tsx`, `ClientDetailsView.tsx`, `Header.tsx`, `RolesAndPermissionsView.tsx`, `Sidebar.tsx`
  - Stores: `utils/employeesStore.ts`, `utils/tasksStore.ts`
- **Backend (`server/src/` — 104 occurrences):**
  - Runtime routes/entry: `index.js`, `routes/auth.js`, `routes/attendance.js`, `routes/payroll.js`, `routes/tickets.js`
  - DB scripts: `db/migrate_auth_and_attendance.js`, `db/migrate_employees.js`, `db/seed_projects_exact.js`, `db/seed_team_exact.js`, `db/seed_tickets_exact.js`

### 3.3 Replacement Strategy
1. Build a reusable `<UserAvatar name={...} src={...} />` component that renders:
   - Real uploaded profile photo (served from verified local/object storage) if present, **or**
   - Deterministic colored **initials badge** (zero external network requests, GDPR/offline-safe).
2. Remove all `images.unsplash.com` fallbacks from backend routes and seed scripts (`avatar_img = NULL` by default).
3. Run a one-time DB cleanup migration to replace any stored `images.unsplash.com` URLs with `NULL`.
4. Replace `login/page.tsx` hero image with a clean CSS/Lucide/brand SVG visual (no AI-generated raster images).
5. Verify with grep/regex check = **0 hits** for stock/AI image domains and unused files in `public/`.

---

## 4. Critical Security & Production Blockers (Must Fix Before Launch)

> [!CAUTION]
> The system currently has **Critical (P0)** authentication and authorization vulnerabilities. It MUST NOT be exposed to the internet or real client/employee data in its current state.

| Severity | Finding | Exact Location(s) | Required Fix |
| --- | --- | --- | --- |
| **P0** | **Universal backdoor passwords** — `'admin@123'` and `'password123'` (case-insensitive) unlock **every** account | `server/src/routes/auth.js:6-21` | Remove hardcoded backdoors; verify strictly via `bcrypt`/`argon2` hash |
| **P0** | **Plaintext password storage & leakage** — passwords stored unhashed; `GET /api/auth/users/:id` returns `password` in JSON | `server/src/index.js:101`, `server/src/routes/auth.js:505-515`, `server/src/routes/team.js:143` | Hash passwords with `bcrypt`/`argon2`; never select/return `password` column; add change-password flow |
| **P0** | **No real authentication tokens or middleware** — token is `token-${user.id}-${Date.now()}` and **zero backend routes verify auth** | `server/src/routes/auth.js:183`, all 19 files in `server/src/routes/` | Implement signed JWT (short-lived access + refresh token or HttpOnly `Secure` `SameSite` cookie) & protect every API route |
| **P0** | **Fail-open RBAC & client-only enforcement** — `checkModulePermission()` returns `fullAccessPermission` when logged out or role unknown | `client/src/utils/rbac.ts:81-83,193` | Enforce fail-closed RBAC **on the server** via middleware (`requirePermission('module', 'action')`) + fail-closed UI checks + Next.js route guard middleware |
| **P0** | **Client-side offline login bypass + prefilled admin credentials** | `client/src/app/login/page.tsx:22-23,79-127` | Remove prefilled email/password and remove the entire offline login bypass block |
| **P0** | **Privilege escalation via `/api/auth/me` & unauthenticated role/user mutations** | `server/src/routes/auth.js:198-241,255-343,360-668` | `/me` must read identity strictly from verified JWT; require admin permissions for user/role CRUD |
| **P1** | **Wide-open CORS** (`origin: '*'`) & **50MB JSON body limit** | `server/src/index.js:10-16` | Restrict CORS via `ALLOWED_ORIGINS` env var; reduce JSON limit (e.g. `1mb`–`2mb`) and use multipart uploads for files |
| **P1** | **Missing HTTP security headers, rate limiting, and request validation** | `server/package.json`, `server/src/index.js` | Add `helmet`, `express-rate-limit` (stricter on `/api/auth/login`), and schema validation (`zod` or `joi`) on all endpoints |
| **P1** | **Arbitrary settings key write & unmasked bank details** | `server/src/routes/settings.js:167-184,186-239` | Whitelist valid section keys; restrict settings/bank endpoints to authorized admins; mask bank account numbers on read |
| **P1** | **Raw error details leaked in API responses** | `server/src/index.js:77-84`, multiple routes | Hide internal stack/DB messages in production (`NODE_ENV === 'production'`); use structured logger (`pino`/`winston`) |
| **P1** | **Fake health check** — always claims `'PostgreSQL 18 connected'` | `server/src/index.js:62-69` | Execute real `SELECT 1` DB check and return `503` if DB is unreachable |

---

## 5. Architecture, Data Integrity & Code Quality Debt

1. **Duplicate / Unsynced User Models:** `users`, `team_members`, and `employees` exist as 3 separate tables with partial/one-way syncs. Consolidate into a single normalized identity model (`users` + optional `employee_profiles` FK) so login, RBAC, team roster, HRMS, attendance, payroll, and task assignment share one source of truth.
2. **Hardcoded `http://localhost:5000` in 37 Frontend Files:** Introduce a centralized `client/src/lib/api.ts` wrapper reading `process.env.NEXT_PUBLIC_API_URL` (or using relative `/api/*` via `next.config.js` rewrite configured by env var) that automatically attaches auth headers and handles `401` redirects.
3. **Conflicting Hardcoded Company / Tax Metadata:**
   - `settings.js` mixes Noida, UP address (`Suite 808, Cyber Plaza`) with Vadodara, Gujarat (`24`)
   - Three different GSTINs appear in code (`24ABCDE1234F1Z5`, `24AAACC7769A1Z9`, `24AAACZ7769A1Z9`)
   - Bank details are hardcoded in both `settings.js` and `invoices.js`
   - Fix: Single authoritative seed/settings record configured via admin Settings UI and `.env` bootstrap.
4. **Database Schema & Migrations Hygiene:** 23 loose scripts in `server/src/db/` plus inline `CREATE TABLE` / `ALTER TABLE` executed at runtime in `projects.js`, `payroll.js`, and `expenses.js`. Move to a versioned migration runner (e.g., `node-pg-migrate`, `knex`, or numbered SQL runner with `schema_migrations` table) and separate dev seed data from prod bootstrap.
5. **Race Conditions on Document Numbers:** Replace `COUNT(*) + 1` (`projects.js`) and `Math.random()` (`tickets.js`, `payments.js`) and non-locking max-suffix scan (`invoices.js`) with atomic PostgreSQL sequences / counter table inside transactions.
6. **Huge Monolithic Frontend Files:** Several pages exceed 1,000–3,500 lines (e.g., `team/page.tsx` = 3,585 lines, `invoices/page.tsx` = 2,473 lines, `settings/page.tsx` = 2,157 lines, `hrms/employees/[id]/page.tsx` = 1,744 lines, `profile/page.tsx` = 1,596 lines). Refactor into modular components/hooks during feature completion.
7. **Replace All 52 Browser `alert()` Calls:** Use the existing global toast notification system (`showGlobalToast`) and proper confirmation modals.
8. **Duplicate / Orphaned Route Cleanup:** Remove or unify duplicated `/employee/*` stubs (including files already shadowed by `next.config.js` redirects), `/team/view` vs `/team`, `/team/create` vs `/team/new`, and `/quotations` mock route vs `/invoices?type=quotation`. Add `/tickets`, `/security-alerts`, and `/files` to `Sidebar.tsx` (or confirm intentional placement).
9. **Hardcoded Dates:** Replace `'Mon, 16 May 2024'` (`page.tsx`, `employee/*`), `'2026-10-30'` (`attendance.js`), `'October 2026'` / `'November 2026'` (`payroll.js`), and `'24-25'` FY (`payments.js`) with dynamic real-time dates.

---

## 6. Phased Production-Readiness Roadmap (SOW)

Use the phases below to generate focused implementation prompts one phase at a time.

### Phase 1 — Security, Auth, RBAC & Environment Foundation *(P0 Blockers)*
- [ ] Add `.gitignore`, `.env.example` (frontend & backend), and fail-fast env validation on startup.
- [ ] Implement `bcrypt`/`argon2` password hashing, remove all plaintext passwords & universal backdoors (`Admin@123`, `password123`).
- [ ] Implement JWT/cookie authentication with login, logout, token refresh, and `/api/auth/me` strictly reading from verified token.
- [ ] Add server-side `authenticate` and fail-closed `requirePermission(module, action)` middleware across **all** API routes.
- [ ] Update `client/src/utils/rbac.ts` to fail-closed and add Next.js auth guard middleware.
- [ ] Remove client-side offline login bypass & prefilled credentials from `/login`.
- [ ] Add `helmet`, restricted CORS (`ALLOWED_ORIGINS`), `express-rate-limit`, `zod`/`joi` request validation, safe error handler, and real DB check in `/api/health`.
- [ ] Create centralized `client/src/lib/api.ts` and replace all 37 hardcoded `http://localhost:5000` occurrences (plus `next.config.js`).
- **Acceptance Criteria:** Unauthenticated API calls return `401`; unauthorized role calls return `403`; passwords stored as hashes and never returned; `login` works only with valid DB credentials; app runs strictly via env vars.

### Phase 2 — Media Cleanup & AI/Stock Image Removal
- [ ] Delete AI-generated login banners (`login-banner.jpg`, `login-theme-hero.jpg`, `login-laptop-hero.jpg`, `login-left-banner.jpg`).
- [ ] Deduplicate `client/public/` down to verified official NetSec assets (`logo.png`, `logo-icon.png`, optimized `favicon.ico`).
- [ ] Create reusable `<UserAvatar />` (uploaded image or deterministic colored initials badge).
- [ ] Remove all **152 frontend** and **104 backend** `images.unsplash.com` references.
- [ ] Clean existing DB rows containing `images.unsplash.com` via migration (`SET avatar_img = NULL`).
- [ ] Replace login page hero graphic with clean CSS/SVG/Lucide brand design.
- [ ] Move `Plus Jakarta Sans` to `next/font/google`.
- **Acceptance Criteria:** Zero `unsplash` / stock / AI image references in code or DB; zero duplicate files in `client/public/`; all avatars render cleanly without external network calls.

### Phase 3 — Database Consolidation & Migration System
- [ ] Replace 23 loose scripts and runtime `CREATE/ALTER TABLE` hooks with a versioned migration runner (`schema_migrations` tracking table).
- [ ] Unify `users`, `team_members`, and `employees` into a single relational source of truth (`users` + `employee_profiles`).
- [ ] Normalize `projects.tasks`, `projects.files`, and `projects.activity_log` into proper relational tables.
- [ ] Implement atomic sequences/transactions for `invoice_no`, `quotation_no`, `receipt_no`, `ticket_no`, `project_code`.
- [ ] Unify company profile, GSTIN, address, and bank account defaults into one authoritative DB-seeded config.
- [ ] Separate production bootstrap seed (admin account from env vars + roles + base categories) from optional dev demo seed.
- **Acceptance Criteria:** Fresh empty PostgreSQL DB migrates cleanly with one command; deleting/re-creating records never collides codes; user updates reflect uniformly in Auth, Team, and HRMS.

### Phase 4 — Complete Pending Backend APIs & Replace All Mock Data
- [ ] **Dashboard (`/api/stats`):** Replace hardcoded JSON with live PostgreSQL aggregations + dynamic date range filters.
- [ ] **File Storage Service:** Add real multipart upload (`multer` + local disk or S3-compatible bucket), MIME/size validation, auth-checked download, and delete; wire `/files`, expense receipts, project files, and HRMS documents.
- [ ] **Quotations Consolidation:** Remove in-memory `/api/quotations` mock; standardize on `/api/invoices?doc_type=quotation` (or proper DB table) and add `PUT /api/invoices/:id` edit support + real payment-to-invoice reconciliation (partial/full inside DB transaction).
- [ ] **Reports (`/api/reports`, `/finance/reports`):** Replace random file sizes & dummy client downloads with real server-side PDF/CSV/XLSX report generation from live DB queries.
- [ ] **Tasks (`/api/tasks`):** Replace `tasksStore.ts` (`localStorage`) and sync `/team/my-tasks`, `/team/assign-task`, and project tasks.
- [ ] **Calendar (`/api/calendar`):** Replace hardcoded 5-event array & `localStorage` with full PostgreSQL CRUD.
- [ ] **HRMS Modules:** Build DB-backed APIs and wire UI for:
  - Leave Management (`/api/leaves`)
  - HRMS Documents & Policies (`/api/hrms/documents`, `/api/hrms/policies`)
  - Performance Reviews (`/api/performance`)
  - Recruitment / ATS (`/api/recruitment`)
  - Attendance fix (stop fabricating missing rows as `'Present'`; remove hardcoded `'2026-10-30'`)
  - Payroll fix (compute from employee salary structure & attendance/leave; remove hardcoded `'October 2026'` & flat `55000`; add payslip PDF generation)
- [ ] **Tickets & Alerts:** Fix `PUT /api/tickets/:id` ignored fields, add comments/SLA/attachments; add delete/pagination/audit trail on `/api/alerts` (and real webhook ingestion endpoint if using external SIEM).
- [ ] **Notifications & Global Search:** Implement `/api/notifications` (replace hardcoded badge `5`) and `/api/search` (`Ctrl+K`).
- [ ] **Email & Password Reset:** Wire transactional email (SMTP/Resend/SES) for forgot-password flow, user invites, invoice emails, and ticket/leave alerts.
- [ ] **Team Chat (Decision Required):** Either build DB + WebSocket/SSE backend (`/api/chat`) or formally descope/hide until v1.1.
- **Acceptance Criteria:** Zero mock arrays in backend; zero `localStorage`-only business modules; zero dummy downloads; every visible nav item reads/writes real PostgreSQL data.

### Phase 5 — Frontend Polish, Route Cleanup & UX Consistency
- [ ] Replace all **52 browser `alert()` calls** (and `confirm()`) with `showGlobalToast` and accessible modals.
- [ ] Remove/consolidate duplicate & stub routes (`/employee/*` duplicates, `/team/view`, `/team/create`, `/quotations` stub). Either fully wire the Employee Self-Service portal or remove unused pages.
- [ ] Fix `Sidebar.tsx` navigation (expose `/tickets`, `/security-alerts`, `/files` as required) and fix dead action buttons (e.g., Dashboard Recent Projects menu).
- [ ] Replace all hardcoded dates (`Mon, 16 May 2024`, etc.) with live formatted dates respecting timezone settings.
- [ ] Add `error.tsx`, `global-error.tsx`, `loading.tsx`, and empty states across all routes.
- [ ] Break down oversized pages (`team/page.tsx`, `invoices/page.tsx`, `settings/page.tsx`, etc.) into maintainable components.
- [ ] Wire or remove Google SSO button depending on launch requirement.
- **Acceptance Criteria:** No `alert()` calls remain; no dead buttons or broken/shadowed routes; responsive dark/light mode checked; clean error/loading/empty states everywhere.

### Phase 6 — QA, Automated Testing, Deployment & Observability
- [ ] Add ESLint + Prettier config and CI workflow (typecheck, lint, test, build).
- [ ] Write backend integration tests (auth, RBAC, CRUD, invoices/payments transactions, expenses workflow) and critical frontend E2E tests (Playwright/Cypress).
- [ ] Add structured logging (`pino`/`winston`), request IDs, and error monitoring (e.g., Sentry).
- [ ] Add `Dockerfile` (client & server), `docker-compose.yml` (with PostgreSQL), reverse-proxy HTTPS setup, and automated DB backup/restore scripts.
- [ ] Run production build (`npm run build`), security audit (`npm audit`), OWASP smoke checks, and UAT sign-off.
- **Acceptance Criteria:** Automated CI passes; production containers start cleanly from scratch; DB backups verified; HTTPS/CORS/auth verified on staging before go-live.

---

## 7. Key Decisions Needed Before Starting Next Phase

Before generating Phase 1–4 prompts, confirm these product decisions:
1. **Company Master Details:** Which address, GSTIN, PAN, and bank account details are the official production values for NetSec InfoTech? (Currently Noida/UP and Vadodara/Gujarat + 3 different GSTINs exist in code.)
2. **File Storage Provider:** Store uploaded receipts, documents, and avatars on **local persistent disk** (VPS) or **S3-compatible object storage** (AWS S3 / Cloudflare R2 / MinIO)?
3. **MVP Scope — Keep or Defer?** Should **Recruitment**, **Performance**, **Team Chat**, **Google SSO**, and the **15 `/employee/*` self-service pages** be completed for v1.0 launch, or deferred/removed from navigation?
4. **Email Provider:** Which SMTP/email service should power password resets, invites, and invoice emails (SMTP, Resend, AWS SES, SendGrid)?
5. **Official Brand Assets:** Confirm whether `logo.png`, `logo-icon.png`, and `netsec-theme-logo.png` are official NetSec InfoTech logo files (or provide replacement files before Phase 2).
