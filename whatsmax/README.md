# WhatsMax

**Self-hosted, multi-tenant SaaS platform for omnichannel messaging, marketing automation and AI-powered customer engagement.**

Install it once on your own server, connect your payment gateways, and sell subscription plans to your own customers — each customer gets an isolated workspace with its own inbox, contacts, campaigns, automations and channels.

Built with Next.js 16 (App Router, React 19) and TypeScript, backed by MySQL (Prisma) and Redis (BullMQ).

---

## What's inside

**For your customers (workspace users)**

- Omnichannel team inbox — WhatsApp Cloud API, Facebook Messenger and Instagram DM in one shared inbox with assignment, labels, notes and reports
- Campaigns — WhatsApp template broadcasts, SMS (multiple gateways) and email campaigns to targeted segments
- AI chatbots — OpenAI, Anthropic Claude or Google Gemini, grounded in per-workspace knowledge bases
- Visual automation builder — drag-and-drop triggers, conditions and actions, with AI-assisted generation
- Social planner — compose and schedule to Facebook, Instagram, LinkedIn, TikTok, X and YouTube
- E-commerce — Shopify, WooCommerce and BigCommerce sync, plus abandoned-cart recovery
- Contacts, segments, lead scraper and a kanban lead pipeline
- Embeddable website chat widget
- Developer platform — REST API with bearer tokens, outgoing webhooks, media library

**For you (platform owner)**

- Admin panel — clients, plans, payments, coupons, tax rates, support tickets, CMS pages, landing page editor
- 13+ payment gateways — Stripe, PayPal, Paddle, Razorpay, Paystack, Mollie, Square, Mercado Pago, Cashfree, Xendit, Tap, Paymob, MyFatoorah
- Granular RBAC for your admin team, with an audit log
- White-label options per plan

---

## Requirements

| Requirement | Version |
| --- | --- |
| Node.js | 20 LTS or newer (22 LTS recommended) |
| npm | 10 or newer (ships with Node.js) |
| MySQL | 8.0+ (MariaDB 10.6+ also works) |
| Redis | 6.0+ (required — queues, scheduling, cache) |
| Reverse proxy | Nginx or Apache, with SSL |

This is a **Node.js application**. It cannot run on classic shared PHP hosting — you need a VPS or any host where you can run long-lived Node.js processes. 2 vCPU / 4 GB RAM is a comfortable starting point.

HTTPS is mandatory in production: Meta webhooks and OAuth callbacks require it.

---

## Quick start

```bash
npm install                # install dependencies

cp .env.example .env       # then fill in DATABASE_URL, AUTH_SECRET, APP_ENCRYPTION_KEY, …

npm run db:generate        # generate the Prisma client
npm run db:deploy          # run all database migrations
npm run db:seed            # roles, plans, locales, currencies, email templates, admin account

npm run build              # production build
```

`db:seed` creates one super-admin and prints its password **once** — store it before
you close the terminal. Set `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` in `.env`
first to choose the credentials yourself; there is no default password. Sample
tenants and conversations are off by default — set `SEED_DEMO_DATA=true` only for a
demo or showcase server.

Then run the **three processes** — all of them are required:

```bash
npm start            # web app on port 3000 — UI, APIs, webhooks
npm run worker       # BullMQ worker — campaign sending, AI processing, syncs
npm run scheduler    # scheduler — scheduled posts, campaign scheduling, cleanups
```

The web app alone is not enough: campaigns, scheduled posts and automations sit in the queue until the worker and scheduler are running. In production, keep all three alive with PM2 or systemd — the documentation includes a ready-made `ecosystem.config.cjs`.

The optional WhatsApp QR channel adds a fourth process and one extra install step,
because it depends on GPL-3.0 code that WhatsMax does not ship:

```bash
npm run gateway:install    # installs `baileys` (needs `git` on the server)
npm run gateway            # exactly one instance, requires Redis
```

Leave `WHATSAPP_QR_ENABLED=false` (the shipped default) to skip all of it.

Secrets to generate before going live:

```bash
openssl rand -base64 32    # AUTH_SECRET
openssl rand -hex 32       # APP_ENCRYPTION_KEY — never change this after go-live
```

---

## Documentation

The full buyer documentation ships with this item in [`documentations/`](documentations/) — installation, configuration, every feature, all integrations (WhatsApp, Meta, payment gateways, AI providers, SMS/email, realtime), production deployment with Nginx + PM2, updates, and troubleshooting.

To read it as a website:

```bash
cd documentations
npm install
npm run docs:build     # site → cloud-docs/.vuepress/dist — open index.html
npm run docs:offline   # self-contained HTML → documentations/offline (ships in the zip)
# or: npm run docs:dev  for a live preview on http://localhost:8080
```

The Markdown sources under `documentations/cloud-docs/` are readable as-is in any editor.

---

## Project layout

```
prisma/          Prisma schema, migrations and seeders
src/app/         Next.js App Router — pages and API routes
  api/app/         authenticated tenant API
  api/admin/       admin panel API
  api/v1/          public REST API (bearer tokens)
  api/webhooks/    inbound webhooks (Meta, gateways, e-commerce, SMS)
src/components/  UI components (client components per feature)
src/modules/     domain logic — billing, inbox, campaigns, automations, AI, e-commerce, social
src/workers/     BullMQ queue workers
src/scheduler/   recurring task scheduler
src/lib/         auth, database, storage, encryption, i18n helpers
documentations/  VuePress buyer documentation + the offline HTML builder
tests/           unit, integration and smoke test suites
scripts/         CLI utilities and the `node scripts/worker` / `node scripts/scheduler` launchers
```

## npm scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | development server |
| `npm run build` / `npm start` | production build and server |
| `npm run worker` / `npm run scheduler` | background processes (watch mode) |
| `npm run db:generate` / `db:deploy` / `db:seed` | Prisma client, migrations, seed data |
| `npm run lint` / `npm run typecheck` | ESLint and TypeScript checks |
| `npm run typecheck:gateway` | type-checks `src/gateway/` — only after `npm run gateway:install` |
| `npm run gateway:install` / `npm run gateway` | optional WhatsApp QR channel |
| `npm test` | full test suite (`test:unit`, `test:integration`, `test:smoke` individually) |
| `npm run package:release` | builds the distributable zip into `dist/` |

---

## Support & license

This item is distributed under the Envato marketplace licence included with your
purchase — see [`LICENSE.md`](LICENSE.md) for which licence covers which use (selling
subscriptions to your own customers needs the Extended Licence).

Third-party components and their licences are listed in
[`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md), and in the documentation under
Reference → Credits. Release history is in [`CHANGELOG.md`](CHANGELOG.md).

WhatsApp, Facebook and Instagram are products of Meta Platforms, Inc. All other service names are trademarks of their respective owners. WhatsMax is an independent product and is not affiliated with, endorsed by, or sponsored by any of them; use of their APIs is subject to their own terms.
