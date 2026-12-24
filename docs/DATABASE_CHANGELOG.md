# NetSec InfoTech ERP — Database Changelog

All migrations are **strictly non-destructive and additive** (`CREATE TABLE IF NOT EXISTS`, `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`). No existing production tables or rows are dropped.

## Baseline (Pre-Upgrade)
19 existing tables verified in `netsec_db`: `clients`, `employee_attendance`, `employees`, `expense_categories`, `expenses`, `invoices`, `leave_balances`, `payments`, `payroll_records`, `project_timeline`, `projects`, `reports`, `roles`, `security_alerts`, `services`, `settings`, `team_members`, `tickets`, `users`.

## Migration `001_production_upgrade.sql` / `server/src/db/migrate_production_v1.js`
**Status:** **APPLIED SUCCESSFULLY on 2026-12-22** (backup: `backups/netsec_db_backup_2026-12-22T15-30-56-372Z.json`; 2 plaintext passwords hashed with `bcryptjs`; 46 `images.unsplash.com` URLs cleaned)
- `schema_migrations` — tracks applied versioned migrations
- `files` — real file storage metadata, owner, module, visibility, storage key, checksum
- `audit_logs` — immutable audit trail for auth, financial, HR, and admin changes
- `password_reset_tokens` — hashed expiring single-use reset tokens
- `document_sequences` — atomic transactional counters for `invoice`, `quotation`, `receipt`, `ticket`, `project`
- `payment_allocations` & invoice columns (`paid_amount`, `balance_due`, `updated_at`) — transactional partial/full reconciliation
- `tasks` & `task_comments` — normalized DB-backed tasks (replaces `tasksStore.ts` `localStorage`)
- `calendar_events` — normalized DB-backed calendar with participants, type, timezone
- `leave_types`, `leave_requests`, `holidays` — full leave workflow
- `hr_documents`, `company_policies`, `policy_acknowledgements` — HRMS documents & policy sign-off
- `performance_cycles`, `performance_goals`, `performance_reviews` — appraisal tracking
- `job_openings`, `candidates`, `interviews` — recruitment / ATS
- `ticket_comments`, `ticket_history` + extra columns on `tickets` (`description`, `sla_due_at`, `resolution_notes`, `updated_at`)
- `notifications` — user-specific unread/read notifications
- `chat_channels`, `chat_messages` — persisted team chat messages
- `email_logs` — transactional email delivery audit (never logs passwords or tokens)
- Clean `users.avatar_img` / `team_members.avatar_img` / `employees.avatar_img` / `tickets.assignee_avatar` / `payroll_records.avatar` — replace hardcoded `images.unsplash.com` URLs with `NULL`
