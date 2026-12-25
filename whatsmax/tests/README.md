# Tests

Three suites, all run by Vitest from `vitest.config.mts`.

| Suite | Path | Needs |
| --- | --- | --- |
| Unit | `tests/unit` | nothing — pure logic, no I/O |
| Integration | `tests/integration` | MySQL (migrated + seeded) **and** a running app server |
| Smoke | `tests/smoke` | a running app server |

## Running

```bash
# 1. Dependencies: MySQL + Redis must be up, database migrated and seeded.
#    The integration suite drives the seeded sample tenant, which a plain seed
#    no longer creates — ask for it explicitly, and pin the credentials the
#    helpers expect (see tests/helpers/db.ts).
npm run db:push
SEED_DEMO_DATA=true \
  SEED_ADMIN_EMAIL=admin@spagreen.net SEED_ADMIN_PASSWORD=12345678 \
  npm run db:seed

# 2. Build and serve the app the tests will drive
npm run build && npx next start -p 3100

# 3. Run
npm run test:unit                                   # no server needed
TEST_BASE_URL=http://127.0.0.1:3100 npm test    # everything
```

`TEST_BASE_URL` defaults to `http://127.0.0.1:3000`, so point it at whatever
port the app is on. `tests/setup/env.ts` loads `.env` and forces
`APP_DEMO_MODE=false` so writes are not blocked.

Use `next start` rather than `next dev`: dev compiles each route on first hit,
which blows the hook timeouts during warm-up. After changing `src/`, rebuild
before re-running the integration/smoke suites — `next start` serves the
prebuilt output.

## Layout

- `tests/helpers/http.ts` — cookie-jar client that drives the real Auth.js
  credentials flow (`login("web"|"admin", …)`), plus `BearerClient` for `/api/v1`.
- `tests/helpers/tenant.ts` — `createTenant()` provisions a throwaway
  user + workspace + membership and returns a signed-in client. Cross-tenant
  isolation is asserted against a real second tenant, not a mocked one.
- `tests/helpers/routes.ts` — scans `src/app` for pages and route handlers, so
  the smoke sweep covers a new endpoint the moment it is added.
- `tests/helpers/sweep.ts` — GETs a set of routes and flags anything that is
  neither a success nor a deliberate 4xx.
- `tests/fixtures/sample.pdf` — real PDF used to prove knowledge-base ingestion
  extracts text rather than silently indexing an empty string.

## Cleanup

Test tenants use the reserved `@whatsmax.test` email domain. Each suite deletes
its own rows in `afterAll`, but a run interrupted mid-way leaves them behind:

```bash
npm run test:clean
```

That removes only `@whatsmax.test` users and the workspaces they own. The seeded
demo tenant (`client@spagreen.net`) and all real data are untouched.

## A note on the seed

`SEED_DEMO_DATA` and a fixed `SEED_ADMIN_PASSWORD` are a **test and demo**
arrangement. A production install seeds no sample accounts at all and gets a
generated super-admin password, so never point these instructions at a server
that handles real customers.
