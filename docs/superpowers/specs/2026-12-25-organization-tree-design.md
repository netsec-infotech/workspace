# Organization Module & Employee Tree — Design Doc

**Date:** 2026-12-25  
**Status:** Approved (Option A)

## Intent & Goal
Add a complete **Organization** module inside the existing NetSec Workspace that looks and behaves like a native part of the app, reusing its theme (`Plus Jakarta Sans`, `#00194b` / `#0d52b9` brand palette, dark mode), `Sidebar`, `Header`, `UserAvatar`, database, and RBAC.

## Decisions
- **Data source (Option A):** `employees` table is the single source of truth for the Employee Tree, Department Tree, Department Directory, Birthday Folks, and New Hires.
- **Root node & cycle safety:** Because `employees.reporting_manager` stores a name string (and live data contains a cycle between `Himanshu Chavda` and `Rahul Patel`), the tree builder resolves managers case-insensitively by name or `employee_id`, breaks cycles deterministically, and attaches top-level / orphaned active employees beneath the active Super Admin from `users` (if no employee is a natural root).
- **Zero duplicate employee records:** No new employee table and no migrations to `employees`.
- **Policies:** Reuse existing `company_policies` table and `/api/hrms/policies` API.
- **Announcements:** Add a single lightweight `announcements` table (created idempotently if missing) with view for all authenticated users and create/pin/delete for Admin / Super Admin.
- **Date parsing:** Parse both `"12 Apr 2000"` and `"2005-06-01"` formats for `dob` and `joining_date`.
- **Navigation & RBAC:** Register the `organization` module in `client/src/config/navigationRegistry.ts` so Sidebar and Role & Permissions stay in sync. Hide sensitive fields (e.g., `monthly_salary`, `annual_ctc`, personal phone/address) from non-admin users on the backend.

## Tabs under `/organization`
1. **Announcements** — pinned/recent company announcements (create/pin/delete for admins).
2. **Policies** — live policies from `/api/hrms/policies` with search, view, acknowledge, and admin create/delete.
3. **Employee Tree** *(default tab)* — top-down interactive org hierarchy with SVG/CSS connector lines, employee cards (`UserAvatar`, name, designation, department pill, direct/total report counts), expand/collapse branches, click-to-open profile side drawer (manager, direct reports, details, edit link for admins), search, filters (department, designation, reporting manager, status), and zoom/pan/fit-to-screen/reset controls.
4. **Department Tree** — expandable `Organization → Departments → Dept Head → Employees` hierarchy from live `employees` data.
5. **Department Directory** — department summary cards + searchable member list grouped by department.
6. **Birthday Folks** — upcoming and monthly birthdays parsed from `employees.dob`.
7. **New Hires** — recently joined employees sorted by `employees.joining_date`.

## Approaches Considered
- **Option A (Selected):** `employees` table as the single source of truth, with active Super Admin from `users` as the optional org-head root. Matches existing `/hrms/employees` CRUD with zero duplicate records.
- **Option B (Rejected):** Merging `employees` + `users` + `team_members`. Rejected because it mixes separate tables with overlapping rows and makes single-source-of-truth updates ambiguous.

## Architecture
- **Backend:**
  - `server/src/routes/organization.js` mounted at `/api/organization` in `server/src/index.js` (behind `authenticate`).
  - Endpoints:
    - `GET /api/organization/tree` — sanitized employee list + resolved hierarchy metadata + org-head root + cycle-break info + departments/designations/managers filter facets.
    - `GET /api/organization/departments` — departments aggregated with inferred head, counts, and members.
    - `GET /api/organization/birthdays` — upcoming / by-month birthdays from `employees.dob`.
    - `GET /api/organization/new-hires` — recent hires sorted from `employees.joining_date`.
    - `GET /api/organization/announcements` — list announcements (pinned first).
    - `POST /api/organization/announcements` — create announcement (Admin / Super Admin).
    - `PATCH /api/organization/announcements/:id/pin` — toggle pin (Admin / Super Admin).
    - `DELETE /api/organization/announcements/:id` — delete announcement (Admin / Super Admin).
  - Auto-creates `announcements` table idempotently on first use (no destructive migrations).
- **Frontend:**
  - Update `client/src/config/navigationRegistry.ts` to add `Organization` module (single link `/organization` with permission key `organization`, actions `['view', 'create', 'edit', 'delete']`, or keep existing HRMS/Team links untouched).
  - Update `client/src/components/Sidebar.tsx` permission fallback? (Super Admin already sees all; users with `organization` or `hrms` or `team_view` can see it via alias check in `hasUserPerm` if desired.)
  - Modular components under `client/src/components/organization/`:
    - `types.ts` — shared TypeScript types & date/tree helpers.
    - `EmployeeTreeTab.tsx` — interactive pan/zoom/fit/reset org tree with connector lines, expand/collapse, search/filters, and profile drawer.
    - `DepartmentTreeTab.tsx` — expandable `Organization → Department → Head → Employees` hierarchy.
    - `DepartmentDirectoryTab.tsx` — department cards + filterable directory grid/table.
    - `AnnouncementsTab.tsx` — company announcements with admin CRUD.
    - `PoliciesTab.tsx` — live `/api/hrms/policies` integration with acknowledge + admin create/delete.
    - `PeopleHighlightsTabs.tsx` — `BirthdayFolksTab` & `NewHiresTab`.
  - Page route: `client/src/app/organization/page.tsx` with the 7 secondary tabs (`?tab=...` query param synced, default `employee-tree`).

## Verification Plan
- Verify backend syntax and test `/api/organization/*` endpoints against live PostgreSQL.
- Run `npm run build` in `client` to verify zero TypeScript / Next.js build errors.
- Confirm existing Workspace pages (Dashboard, HRMS Employees, Team, Policies) remain untouched and working.
