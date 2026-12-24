# NetSec InfoTech ERP — Implementation Roadmap

| Phase | Scope | Status |
| --- | --- | --- |
| **Step 0** | Audit, live DB inspection, `.gitignore`, `.env.example`, `docs/` baseline | **Completed** |
| **Phase 1A** | Security & Auth Foundation (`bcryptjs`, JWT, `authenticate` + `requirePermission` middleware, `helmet`, rate limiting, CORS, real `/api/health`, structured logger) | **In Progress** |
| **Phase 1B** | Storage Adapter (`multer`, local persistent disk + S3 interface, PostgreSQL `files` table, auth downloads) | Pending |
| **Phase 1C** | Core Business APIs (`stats` live SQL, `invoices` PUT + transactional `payments` reconciliation, remove mock `quotations`, real server-side PDF/CSV/XLSX `reports`, `tasks`, `calendar`) | Pending |
| **Phase 2** | HRMS Completion (`leaves`, `hrms/documents`, `hrms/policies`, `performance`, `recruitment`, accurate `attendance`, dynamic `payroll` + payslip PDF) | Pending |
| **Phase 3** | Support, Alerts & Comms (`tickets` comments/SLA/fix PUT, `alerts` pagination/delete/webhook, `notifications`, global `search`, transactional email service, `chat` API) | Pending |
| **Phase 4** | Frontend Integration & Polish (`client/src/lib/api.ts`, auth headers, fail-closed RBAC, remove offline login bypass, replace all 52 `alert()` calls, remove stock/AI image refs, dynamic dates, `error.tsx`/`loading.tsx`, hide Google SSO) | Pending |
| **Phase 5** | Security Review & Automated Tests (API integration tests + smoke tests + `npm audit` + `tsc` + `next build`) | Pending |
| **Phase 6** | DevOps & Deployment (`Dockerfile`s, `docker-compose.yml`, Nginx config, backup/restore scripts, PM2 ecosystem config) | Pending |

## Unresolved Business Decisions (Do Not Guess)
1. **Official Company Master Data:** Conflicting Noida/UP vs. Vadodara/Gujarat addresses and 3 GSTINs (`24ABCDE1234F1Z5`, `24AAACC7769A1Z9`, `24AAACZ7769A1Z9`). Must be confirmed and updated via `/settings`.
2. **Production Storage Driver:** `STORAGE_DRIVER=local` (persistent VPS disk) implemented by default with unified adapter ready for `s3`.
3. **Transactional Email Credentials:** `EMAIL_PROVIDER=console` by default until SMTP/Resend/SES/SendGrid credentials are supplied in `.env`.
4. **Google SSO Credentials:** Disabled/hidden until OAuth client ID & secret are provided.
5. **Official Brand Assets:** Confirm canonical logo files in `client/public/` before deleting legacy duplicates.
