# ASTRIX Asset Management System

Full-stack Asset Management System built from the existing repository:

- `backend/` — NestJS + TypeScript REST API, PostgreSQL (`pg`), JWT auth, backend RBAC.
- `frontend/` — React + TypeScript + Tailwind CSS (Vite) dashboard.
- `database/` — SQL schema scripts (14 original modules + `15_application_support.sql`, `16_rbac_refinement.sql`, `17_role_and_profile_upgrade.sql`).
- `.pgdata/` — local PostgreSQL data directory (created on first start, not in Git).

## Demo organization (seeded)

Organization code: `ASTRIX`

| Role | Email | Password |
| --- | --- | --- |
| Admin / Asset Manager | `admin@astrix.local` | `Admin@123` |
| Admin / Asset Manager (Priya) | `priya.manager@astrix.local` | `User@123` |
| Maintenance Technician | `arjun.tech@astrix.local` | `User@123` |
| Department User | `neha.employee@astrix.local` | `User@123` |
| Auditor | `vikram.auditor@astrix.local` | `User@123` |

Users can sign in with either their email address or their username.

Subscription plans `Starter`, `Professional` and `Enterprise` are seeded. The demo organization starts on `Professional`.

## Setup and run

```bash
# 1. Backend dependencies and environment
cd backend
npm ci
cp .env.example .env        # set DB_* and JWT_SECRET

# 2. Start local PostgreSQL (data stored in ../.pgdata, persists between restarts)
npm run db:start

# 3. Apply SQL scripts and seed demo data (safe to re-run)
npm run db:setup

# 4. Start backend on http://127.0.0.1:3001
npm run start:dev

# 5. Frontend (new terminal)
cd ../frontend
npm install
npm run dev                 # http://localhost:3000, proxies /api to backend
```

To use an external PostgreSQL server, set `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` in `backend/.env` and run `npm run db:setup`. `scripts/start-db.sh` is only for the bundled local binary.

## Checks

```bash
cd backend && npm run build && npm run test:api && npm run test:rbac   # API smoke test and RBAC checks (requires running backend + seeded DB)
cd frontend && npm run build                      # typecheck + production build
```

## Implemented scope

- Authentication with JWT, login lockout, `GET /auth/me` with roles and permissions.
- Backend RBAC (`JwtAuthGuard` + `PermissionsGuard`) on every protected route.
- Organizations, subscription plans and tenant subscriptions.
- User Management: full-page create/edit form with personal, employment, account, role/access and asset information sections, auto-generated employee ID, profile photo, duplicate checks, deactivate/reactivate and password reset.
- Roles: Admin / Asset Manager (combined administrative and asset role), Department User, Maintenance Technician and Auditor. Role and permission management is limited to Admin / Asset Manager.
- Sidebar navigation shows Dashboard, Assets, User Management and Audit Logs. Other modules remain reachable from Dashboard links and keep their backend permission checks.
- Employee interface: Dashboard, My Assignments (own records and assigned asset details), Maintenance (own requests) and Notifications. `/assets` and `/master-data` return 403 for Department Users.
- Employee profile shows name, email, department, designation and assigned role from the database.
- Master data: departments, locations, asset categories.
- Assets: registration with auto-generated IDs (`AST-000001`), search, filters, update, retire.
- Assignments: assign, transfer, return, history and movement record.
- Maintenance and warranty tracking.
- Notifications per user.
- Append-only audit logs for every change.
- Admin dashboard with asset overview, User Management access, asset assignment information, recent asset activities, Audit Logs access and open maintenance.
