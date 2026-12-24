# NetSec InfoTech - Fullstack Management Platform & Security Dashboard

A state-of-the-art enterprise cybersecurity & IT infrastructure management platform built for **NetSec InfoTech**, matching the reference design layout with full database connectivity.

## Tech Stack
- **Frontend**: Next.js 14 (App Router), React 18, Tailwind CSS, Recharts, Lucide Icons
- **Backend**: Node.js, Express REST API, CORS, Morgan
- **Database**: PostgreSQL 18 (Local database `netsec_db` with relational schema and telemetry seeds)

---

## Features & Implemented Pages

1. **Dashboard (`/`)**:
   - 1:1 pixel match of the user reference mockup.
   - Header with search, notification badge (5 unread), and Admin profile menu.
   - 4 Top KPI Cards:
     - **Total Projects**: 24 (↗ 18% from last month) with custom sparkline
     - **Active Clients**: 56 (↗ 14% from last month) with custom sparkline
     - **Open Tickets**: 12 (↘ 9% from last month) with custom sparkline
     - **Security Alerts**: 7 (↗ 5% from last month) with custom sparkline
   - **Project Overview Chart**: Dual area/line chart matching May 1 - May 31 timeline with tooltip hover at May 16 ("Completed: 28", "In Progress: 17").
   - **Service Distribution Chart**: Donut chart with center text ("Total 24 Projects") and exact breakdown:
     - Web Development (40%)
     - Cyber Security (25%)
     - Network Solutions (15%)
     - Cloud Services (10%)
     - IT Support (10%)
   - **Recent Projects**: List with category indicators, status badges (Completed, In Progress, Pending), and three-dot options.
   - **Recent Security Alerts**: SIEM alert feeds with severity pills (High, Medium, Low) and targets.
   - **Team Activity**: Real-time team actions with colored status dots and relative timestamps.
   - **Sidebar**: NetSec shield logo with circuit traces, active royal blue pill indicator, bottom "Secure. Protect. Deliver." gradient card, and copyright.

2. **Services (`/services`)**:
   - Comprehensive catalog of NetSec InfoTech capabilities (Cyber Security, Web Development, Cloud Services, Network Solutions, IT Support, Governance).
   - Metrics per service, active deployment counts, portfolio shares, and "Add New Service" modal.

3. **Clients (`/clients`)**:
   - Directory of 56+ active enterprise clients.
   - Live search, status filters (Active, Pending), company details, contact info, and "Add Client" modal.

4. **Projects (`/projects`)**:
   - Project delivery tracker with progress bars, status tabs (In Progress, Completed, Pending), budget allocation, and "New Project" modal.

5. **Tickets (`/tickets`)**:
   - Live support and incident response queue.
   - Priority badges (Urgent, High, Medium, Low), SLA indicators, one-click ticket resolution, and "Create Ticket" modal.

6. **Security Alerts (`/security-alerts`)**:
   - Real-time SIEM console with IP blocking, quarantine actions, severity filters, and simulated incident injection.

7. **Reports (`/reports`)**:
   - Certified ISO 27001, SOC 2, and monthly vulnerability reports with instant document download and report compilation wizard.

8. **Team (`/team`)**:
   - Engineering and SOC personnel roster, department filters, status indicators, and "Add Team Member" modal.

9. **Invoices (`/invoices`)**:
   - Billing & retainer invoice management with payment statuses (Paid, Pending, Overdue), totals, and "Generate Invoice" modal.

10. **Settings (`/settings`)**:
    - NetSec organization details, 2FA enforcement, IP whitelist perimeter mode, session timeouts, and notification preferences synchronized with PostgreSQL.

---

## Running the Application

### 1. Database Setup
PostgreSQL database `netsec_db` is configured on localhost:5432:
```bash
cd server
npm run migrate
npm run seed
```

### 2. Run Backend (Node.js Express)
```bash
cd server
npm start
# Runs at http://localhost:5000 (API at http://localhost:5000/api)
```

### 3. Run Frontend (Next.js)
```bash
cd client
npm run dev
# Runs at http://localhost:3000
```
