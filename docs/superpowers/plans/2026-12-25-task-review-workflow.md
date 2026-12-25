# Task Execution, Review & Approval Workflow Plan

**Goal:** Implement a backend-enforced, role-based Task Execution, Review & Approval Workflow across PostgreSQL, Express APIs, Review Dashboard, My Tasks, and TaskDrawer while preserving the NEXUS LIGHT design system and existing Task Management features.

**Lifecycle:** `TO DO` → `IN PROGRESS` → `IN REVIEW` → (`APPROVED → COMPLETED` | `CHANGES REQUESTED → IN PROGRESS → IN REVIEW`).

**Architecture:**
1. **Migration (`server/src/db/migrate_task_workflow_v3.js`)**: Non-destructively adds workflow/approval/optimistic-locking columns to `tasks`, creates immutable `task_review_history`, and ensures `IN REVIEW` & `CHANGES REQUESTED` exist in `task_statuses`.
2. **Backend (`server/src/routes/tasks.js`)**:
   - Strict transition service (`WORKFLOW_TRANSITIONS`) enforced via `POST /api/tasks/:id/transition`.
   - Authorization helpers: `isTaskAssignee(task, user)`, `isAuthorizedReviewer(task, user)`.
   - Review Dashboard endpoint: `GET /api/tasks/review-queue` (tabs: `pending_review`, `changes_requested`, `approved`, `completed`).
   - Hardened `PUT /api/tasks/:id`: employees **cannot** edit configuration fields (title, description, project, priority, dates, hours, reviewer, assignees, dependencies, recurrence, status bypass). Only admins/managers/authorized creators can configure tasks.
   - Hardened `PATCH /api/tasks/:id/checklist-items/:itemId`: employees can only toggle items assigned to them (not edit titles/assignments/deadlines/structures or other employees' items).
   - Hardened `POST /api/tasks/:id/subtasks`, `POST /api/tasks/:id/checklists`, `DELETE /api/tasks/:id/checklists/:checklistId`, `DELETE /api/tasks/:id`, `PATCH /api/tasks/:id/position`: blocked for employees (`403 Forbidden`).
   - Deduplicated notifications using existing `createNotification`.
   - Immutable audit trail in both `task_activity_logs` and `task_review_history` (no edit/delete endpoints).
3. **Frontend**:
   - `ReviewDashboardView` inside `client/src/components/tasks/TaskViews.tsx` + `Review` tab in `client/src/app/tasks/page.tsx` for admins/managers.
   - My Tasks workflow actions & status filters (`To Do`, `In Progress`, `Changes Requested`, `In Review`, `Completed`) in `client/src/app/tasks/page.tsx` + `TaskViews.tsx`.
   - Locked employee mode & workflow action buttons + chronological review history inside `client/src/components/tasks/TaskDrawer.tsx`.
4. **Verification**:
   - Automated integration suite verifying all 20 acceptance criteria against live PostgreSQL.
   - `tsc --noEmit` and Next.js production build.
