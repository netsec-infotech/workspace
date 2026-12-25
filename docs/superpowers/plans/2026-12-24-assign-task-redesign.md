# Assign Task Single-Page Redesign Implementation Plan

**Goal:** Redesign `/team/assign-task` in NetSec Workspace as a full-width, single-page, database-connected Task, Subtask & Checklist Builder styled with the existing NEXUS LIGHT design system.

**Architecture:** Reuse the existing PostgreSQL `tasks`, `task_checklists`, and `task_checklist_items` tables via a new transactional `POST /api/tasks/builder` endpoint in `server/src/routes/tasks.js` while keeping all existing endpoints backward-compatible. Build three focused client components (`EmployeeMultiSelect`, `RichTextEditor`, `ChecklistBuilder`) and assemble the five-section layout inside `client/src/app/team/assign-task/page.tsx`.

**Tech Stack:** Node.js, Express, PostgreSQL (`pg`), Next.js 14 App Router, React 18, TypeScript, Tailwind CSS, Lucide Icons.

## Global Constraints
- Do not change existing sidebar, navigation, authentication, RBAC, or unrelated modules.
- Reuse existing NEXUS LIGHT design tokens (`#101526`, `#2E1A47`, `#7157DB`, `#36C8AE`, slate surfaces).
- Reuse existing PostgreSQL tables (`tasks`, `task_checklists`, `task_checklist_items`) with full tenant isolation.
- Zero mock data or hardcoded employees.
- Preserve all entered form state when switching between Subtasks and Checklists tabs.
- Removing an employee via `×` must immediately remove only that employee without clearing search or other selections.

## Tasks
1. **Backend (`server/src/routes/tasks.js`)**:
   - Add `POST /api/tasks/builder` transactional endpoint supporting `is_draft`, nested subtasks (max depth 3), `task_checklists` & `task_checklist_items`, assignee validation & deduplication, server-side progress calculation, dependency/tag/recurrence/approval persistence, and draft notification suppression.
   - Add checklist item endpoints (`POST /:id/checklists`, `PATCH /:id/checklist-items/:itemId`, `DELETE /:id/checklists/:checklistId`).
   - Update `GET /api/tasks/:id` to include normalized `checklists` (and subtask `checklists`).
   - Update `GET /api/tasks` non-admin visibility to include tasks where the user is assigned to any subtask or checklist item and exclude other users' drafts.
2. **Reusable Components (`client/src/components/tasks/`)**:
   - `EmployeeMultiSelect.tsx` (multi & single searchable employee selector with designation/department, deduplication, and `×` chips).
   - `RichTextEditor.tsx` (Bold, Italic, Underline, Links, Bullet list, Numbered list, Alignment, Code formatting).
   - `ChecklistBuilder.tsx` (multiple checklists, inline edit, add/remove/reorder items, per-item employee assignment, optional due date, completion toggle, progress bar).
3. **Assign Task Page (`client/src/app/team/assign-task/page.tsx`)**:
   - 5 sections: Task Information, Assignment & Schedule, Task Structure (Subtasks & Checklists tabs + empty state), Additional Settings, Bottom Action Bar (Cancel, Save as Draft, Assign Task).
   - Live progress preview recalculated on every subtask/checklist change.
4. **Integration**:
   - Update `client/src/components/tasks/TaskDrawer.tsx` to render and toggle persisted `task_checklists` / `task_checklist_items`.
   - Redirect `client/src/app/employee/my-tasks/page.tsx` to live `/tasks?scope=mine&view=list`.
5. **Verification**:
   - Automated Node test verifying transactional save, draft mode, employee validation, deduplication, progress calculation, checklist item toggling, and non-admin visibility (cleaning up test records afterwards).
   - `client` production build (`npm run build`).
