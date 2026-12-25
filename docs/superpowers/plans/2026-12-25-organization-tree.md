# Organization Module & Employee Tree Implementation Plan

> **For agentic workers:** Executing inline in this session using `superpowers:executing-plans`.

**Goal:** Implement a complete Organization module inside the existing NetSec Workspace with Employee Tree (default), Department Tree, Department Directory, Announcements, Policies, Birthday Folks, and New Hires backed by the live PostgreSQL database.

**Architecture:** One new Express route module (`server/src/routes/organization.js`) mounted behind `authenticate` at `/api/organization` serves sanitized live data from `employees`, `users`, and a lightweight idempotent `announcements` table (while Policies reuses `/api/hrms/policies`). On the frontend, `client/src/config/navigationRegistry.ts` registers the `Organization` module, and `client/src/app/organization/page.tsx` composes modular tab components under `client/src/components/organization/` reusing existing NetSec theme tokens, dark mode, `Header`, and `UserAvatar`.

**Tech Stack:** Next.js 14 (App Router, TypeScript), Tailwind CSS, Lucide React, Express.js, PostgreSQL (`pg`).

**Spec:** `docs/superpowers/specs/2026-12-25-organization-tree-design.md`

## Global Constraints
- Reuse existing NetSec theme (`Plus Jakarta Sans`, `brand-900` `#00194b`, `brand-600` `#0d52b9`, `html.dark`).
- Use `employees` as the single source of truth; zero hardcoded or duplicate employee records.
- Do not modify or redesign existing Workspace pages; do not add new npm dependencies.
- Hide sensitive fields (`monthly_salary`, `annual_ctc`, personal address/phone) from non-admin users on the server.
- Handle missing profile photos (use `UserAvatar`), missing/unknown reporting managers, reporting cycles, and mixed date formats (`"12 Apr 2000"` and `"2005-06-01"`).

## Review Focus
- Reporting cycles (e.g., `Himanshu Chavda` ↔ `Rahul Patel` in live DB) must not infinite-loop or drop nodes.
- Mixed date formats (`"DD MMM YYYY"` and `"YYYY-MM-DD"`) must sort and match birthdays/new hires correctly.
- Inactive employees must be excluded by default and toggleable cleanly without leaving orphaned active subordinates hidden.
- Non-admin users must not receive salary/CTC or mutate announcements/policies.
- Large trees must remain smooth with expand/collapse, zoom, pan, fit-to-screen, and reset controls.

---

### Task 1: Backend Organization API (`server/src/routes/organization.js`)
- Create `server/src/routes/organization.js` with:
  - Date parser handling `YYYY-MM-DD` and `DD MMM YYYY`.
  - Cycle-safe hierarchy builder attaching roots under active Super Admin from `users` (when no natural employee root exists).
  - Permission-aware employee sanitizer (strips salary/CTC/address/alternatePhone for non-admins).
  - Idempotent `announcements` table creation helper.
  - Endpoints: `GET /tree`, `GET /departments`, `GET /birthdays`, `GET /new-hires`, `GET /announcements`, `POST /announcements`, `PATCH /announcements/:id/pin`, `DELETE /announcements/:id`.
- Mount `/api/organization` in `server/src/index.js` behind `authenticate`.
- Verify with a Node test script against the live DB (`employees` cycle broken, facets returned, non-admin sanitization confirmed).

### Task 2: Navigation & RBAC Registration
- Modify `client/src/config/navigationRegistry.ts` to add `Organization` (`/organization`, `permissionKey: 'organization'`, icon `Building2` or `Network`, actions `['view', 'create', 'edit', 'delete']`).
- Modify `client/src/components/Sidebar.tsx` so `hasUserPerm('organization')` also recognizes `hrms` / `team_view` / `employees` aliases for non-Super-Admin users who already have HRMS/org access, without altering any other menu item.

### Task 3: Shared Types & Frontend Organization Page Shell
- Create `client/src/components/organization/types.ts` with TypeScript interfaces matching `/api/organization/*` responses.
- Create `client/src/app/organization/page.tsx` with the 7 secondary navigation tabs (Announcements, Policies, Employee Tree [default], Department Tree, Department Directory, Birthday Folks, New Hires), synced to `?tab=...`.

### Task 4: Employee Tree Tab (`client/src/components/organization/EmployeeTreeTab.tsx`)
- Top-down hierarchical tree rendered with clean vertical/horizontal connector lines using pure HTML/CSS/SVG.
- Cards with `UserAvatar`, bold name, designation, department pill, status dot, and direct/total report count badge.
- Expand/collapse per node + Expand All / Collapse All.
- Selected-node highlight using NetSec primary accent (`brand-600` / `#0d52b9` + light tint), plus ancestor path highlight.
- Side profile drawer showing avatar, details, reporting manager (clickable), direct reports (clickable), and Edit in HRMS link for admins.
- Search by name/designation/department + filters (department, designation, reporting manager, include inactive toggle).
- Zoom In, Zoom Out, Fit to Screen, Reset View, drag-to-pan, and horizontal/vertical scrolling.

### Task 5: Department Tree & Department Directory Tabs
- Create `client/src/components/organization/DepartmentTreeTab.tsx`: expandable `Organization → Department → Department Head → Employees` hierarchy.
- Create `client/src/components/organization/DepartmentDirectoryTab.tsx`: department summary cards + searchable/filterable member grid/table grouped by department.

### Task 6: Announcements, Policies, Birthday Folks & New Hires Tabs
- Create `client/src/components/organization/AnnouncementsTab.tsx`: list pinned/recent announcements, admin create/pin/delete modal & actions.
- Create `client/src/components/organization/PoliciesTab.tsx`: live integration with `/api/hrms/policies` (list, search, view modal, acknowledge, admin create/delete).
- Create `client/src/components/organization/PeopleHighlightsTabs.tsx`: `BirthdayFolksTab` (upcoming + month filter) and `NewHiresTab` (recent hires sorted by joining date).

### Task 7: Verification
- Test backend endpoints against live PostgreSQL and verify cycle breaking, non-admin sanitization, and announcements CRUD cleanup.
- Run `npm run build` in `client/` to verify TypeScript and Next.js production compilation.
- Run `git status` and summarize changes cleanly.
