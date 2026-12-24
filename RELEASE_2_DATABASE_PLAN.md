# NETSEC WORKSPACE — RELEASE 2 DATABASE PLAN

All changes are **strictly additive** (`CREATE TABLE IF NOT EXISTS`, `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`).

## Extended Columns on `crm_leads`
- `lead_grade VARCHAR(20)` (`HOT`, `HIGH POTENTIAL`, `MEDIUM`, `LOW`, `UNQUALIFIED`)
- `expected_close_date DATE`
- `probability INT DEFAULT 20`
- `lost_reason TEXT`

## New Tables (`007_release_2_crm`)
1. `crm_scoring_rules` — configurable scoring weights (tenant-scoped).
2. `crm_meetings` — meetings/appointments linked to `crm_leads`.
3. `crm_quotations` — CRM quotations & proposals with JSONB line items, decimal-safe `subtotal`, `discount`, `tax_amount`, `total_amount`.
4. `crm_automation_rules` — configurable `trigger -> condition -> action` automation rules.
5. `crm_automation_executions` — execution audit log with `idempotency_key`.
6. `crm_sales_targets` — monthly targets per salesperson.
7. `crm_ai_assistant_logs` — audit trail for AI Sales Assistant queries.
