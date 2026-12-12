# DS16 CRM Portal — Full Stack Developer Handoff

**Purpose:** describe the checked-in application as implemented so another developer can operate, extend, and maintain it. This document is based on the source tree, database schema/migrations, and supporting technical/audit documents in this repository. The running source is authoritative where older manuals or audit docs disagree. “Not specified” below means the repository does not define the behavior; do not fill that gap by guessing.

## 1. Product scope

DS16 is an internal single-page web application for an architecture/design studio. It combines staff authentication, attendance and leave, project/client/vendor records, tasks and project communication, project timeline planning, responsibility acknowledgements, daily work reports, project documents, invoices, two expense/ledger paths, payroll, month closing, reporting, and a project feasibility/financial viability calculator with PDF/Excel exports.

There is no public customer portal or external identity provider in the checked-in client. The database has tenant-related columns and a `tenants` table in migrations, but the code inspected does not establish complete tenant isolation; treat the deployed instance as one firm-wide data set unless a separate deployment proves otherwise.

## 2. Repository and runtime map

| Path | Responsibility |
|---|---|
| `client/` | React 19 + Vite SPA; route pages, forms, role-aware navigation, client-side utilities and exports. |
| `server/index.js` | Express 5 app composition, middleware, API mounts, health endpoints, upload/static handling, scheduler startup and graceful shutdown. |
| `server/routes/` | HTTP handlers and most business logic, generally with SQL directly in handlers. |
| `server/middleware/` | JWT authentication, role/financial gates, project access, request validation, CSRF-origin checks, closed-period enforcement. |
| `server/services/` | Feasibility calculation and exports, building hierarchy reconciliation, construction timeline generation. |
| `server/utils/` | Payroll, attendance recalculation, scheduler, notifications, audit logging, database migrations, media, reset, dates, and response caching. |
| `server/db/schema.sql` | Baseline PostgreSQL schema; not the complete current schema by itself. |
| `server/db/migrations/` | Incremental schema changes; migration runner applies sorted `.sql` files other than `*.down.sql`. |
| `shared/plotClassificationMaster.json` | Shared master data used in plot classification. |
| `docs/` | User/technical docs, formula registers, deployment docs, and audits. Several are historical and conflict; see §16. |

**Stack:** Node.js CommonJS backend; Express 5; PostgreSQL via `pg`; React/Vite frontend; Axios; JWT (`jsonwebtoken`); bcryptjs; Zod validation; Multer file uploads; ExcelJS and PDFKit for server exports; browser-side `xlsx`, `jspdf`, `html2canvas`, Recharts. The checked-in package manifests are the dependency source of truth.

## 3. Application start, request path, and configuration

### Local run

The README specifies Node.js 18+ and PostgreSQL 14+. Create the `ds16` database, configure `server/.env`, install server and client dependencies, seed/migrate as appropriate, run server `npm run dev` (default `PORT=3001` from the example env) and client `npm run dev` (Vite default port 5173). The server package also exposes `start`, `seed`, `migrate`, and `test`; client package exposes `dev`, `build`, `lint`, and `preview`.

### Server request pipeline

`server/index.js` loads `server/.env` (or `.env.test` in test mode), trusts one reverse proxy hop, applies Helmet, CORS, JSON body parsing (10 MB), URL-encoded parsing, CSRF-origin middleware on `/api`, login-only rate limiting (10 attempts per 15 minutes, skipped in tests), and Morgan request logging. Health routes are public. API routers mount under `/api`. Authenticated uploads are served by an Express handler; then built client assets and an SPA fallback are served. Unhandled errors return generic text in production and the error message outside production.

Production CORS checks `ALLOWED_ORIGINS`; nonproduction permits any origin. Requests without an `Origin` are accepted by CORS. The client defaults to `/api` unless `VITE_API_URL` is set. Axios includes credentials, a 60-second timeout, and a Bearer token from localStorage. A 401 clears local client state and redirects to `/login` (except for the login call).

### Environment variables observed

| Variable | Meaning / behavior |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string. |
| `JWT_SECRET` | JWT signing/verifying secret; required in production. Outside production the middleware falls back to a literal development secret. |
| `PORT` | HTTP port; `server/index.js` fallback is 3000; example env sets 3001. |
| `NODE_ENV` | Controls dotenv file, CORS, logging, rate limiting, server/scheduler behavior. |
| `ALLOWED_ORIGINS` | Comma-separated production CORS allow-list. |
| `TIMEZONE_OFFSET_HOURS` | Scheduler offset; defaults to +5.5 hours. Period locking separately uses `Asia/Kolkata`. |
| `DS16_SCHEDULER_ENABLED` | Scheduler is disabled only when exactly `false` or when `NODE_ENV=test`. |
| `UPLOADS_DIR` | Optional upload root for serving/readiness. Factory-reset helper currently uses a fixed `server/uploads` path, not this value. |
| `SHUTDOWN_TIMEOUT_MS` | Graceful shutdown timeout; default 15 seconds. |
| Office coordinates/radius | Referenced by geofence utilities and settings. Exact source/defaults are in the attendance/settings code; the env example does not define these values. |

Do not copy credential values from sample env files into production. The example JWT secret is a placeholder-like string, not a production secret.

## 4. Authentication, roles, and access control

### Login/session

`POST /api/auth/login` verifies user credentials against bcrypt hashes and returns a JWT plus user information. JWT payload contains `userId`, expires after seven days, and is revalidated against the database on each authenticated request. The active user row is attached as `req.user`; deactivated or missing accounts are rejected. Logout clears the browser state and returns a logout response; the server does not implement a token revocation list. Token extraction supports `Authorization: Bearer`, HTTP-only `ds16_token` cookie (for browser media), and a query parameter fallback for direct file requests. Query tokens can therefore appear in URLs/logs/history and should be treated as a sensitive implementation detail.

### Role values

The schema constrains `users.role` to: `admin`, `design_head`, `design`, `liasoning` (spelled this way in code/schema), `civil_engineer`, `employee`, `back_office`, `project_head`. Department can also influence financial classification: role `admin`, `back_office`, `accounts`, or department name `accounts` is considered financial by `canViewFinancials`.

| Access class | Source behavior |
|---|---|
| Admin | `requireAdmin`; broad management, staff/settings, destructive actions, monthly close/unlock. |
| Accounts | `requireAccounting` permits admin/back_office/accounts or department Accounts. Client navigation permits financial pages; it does not grant admin-only settings/staff features. |
| Project/design heads | Project access middleware treats `project_head`, `design_head`, and `admin` as globally privileged for project access; `design` is included in some project/design UI grouping but not uniformly in all backend privilege checks. Timeline management gate is defined separately in `timeline.js`. |
| Regular employee and specialist roles | Project access usually requires project assignment, task assignment/participation, or resource participation. Their exact permissions vary by endpoint and resource. |

### Frontend navigation is not the security boundary

`ProtectedRoute` hides selected pages for non-admin/non-accounts users. Sidebar has Admin, Accounts, Project/Design Head, and Employee link sets. Backend routes must be considered authoritative: a page hiding a link does not protect its API. Several endpoints rely on an individual handler’s ownership checks rather than a common role middleware. When maintaining access, check both the exact route chain and its SQL row scope.

Project access (`checkProjectAccess`) recognizes globally privileged roles and otherwise checks project assignment/creator/resource membership depending on resource type and options. For task resources it permits assignee or participants and then project assignees. Timeline has additional mutation rules and assignment requirements. The repository’s security audit documents endpoint-specific gaps; do not infer uniform “employee can only see assigned projects” behavior across all routes.

### UI routes

| Browser route | Page / access gate |
|---|---|
| `/login`, `/` | Login and role-directed root. |
| `/admin/dashboard` | Admin or Accounts. |
| `/admin/invoice`, `/admin/accounting` | Admin or Accounts. |
| `/admin/history`, `/admin/reports` | Admin or Accounts. |
| `/admin/settings`, `/admin/staff`, `/admin/staff/:id` | Admin only. |
| `/admin/profile` | Admin or Accounts. |
| `/employee/dashboard`, `/employee/profile` | Any authenticated user. |
| `/daily-reports`, `/projects`, `/projects/:id`, `/attendance`, `/tasks`, `/vendors`, `/clients`, `/clients/:id` | Any authenticated user; server applies resource-specific limits. |

## 5. Functional modules and user workflows

### 5.1 Dashboard

Admin dashboard data is served by `/api/dashboard/admin` and financial breakdown by `/api/dashboard/admin/finances/breakdown`; both require financial access. Employee dashboard is `/api/dashboard/employee`. Salary breakdown is `/api/dashboard/salary-breakdown`; handler applies the calling user scope/financial policy. Dashboard includes combinations of attendance, tasks, project activity, leave, accounting summaries, and payroll figures. Financial summaries are duplicated across dashboard, finance, accounting and monthly-close handlers; they are not guaranteed identical (see §16).

### 5.2 Staff, profile, and settings

Admin manages users through `/api/settings/users` (list/create/deactivate/restore/reset password/update). Deletion is soft deactivation in the current route path; restore endpoint reactivates. Password reset and user edit are admin operations. Any authenticated user may use `/api/settings/change-password`; profile page uses staff/profile APIs. `/api/staff` list is admin-only; `/api/staff/:id` has self/admin checks and returns user profile plus attendance/payroll-related information. Avoid relying on old manual claims about broad department roles unless the route explicitly enforces them.

Settings also include app settings (`GET /app` public to authenticated users per handler; write admin), attendance batches (CRUD and batch attendance recalculation), holidays (admin CRUD), and configurable dropdown masters. Factory reset is an admin preview/confirm/delete workflow described in §12.

### 5.3 Clients and vendors

Clients store name/company, tax identifiers, contacts, addresses, banking details, and notes. `/api/clients` supports list/detail/create/update; delete is admin-only. Related contacts, addresses and banking records are maintained in client routes and cascade from client deletion according to schema. Project-client linkage and client detail are used for billing and project views. The user interface exposes clients broadly, but API permissions differ by mutation.

Vendors are a categorized catalog with name/contact/remarks. Project-vendor links attach vendors to projects. `/api/vendors` provides the catalog; project vendor endpoints are under `/api/projects/:id/vendors`. Removing a project-vendor link is admin-only in the project router. Category/vendor dropdown semantics are defined in route/UI code.

### 5.4 Projects and stakeholders

Projects contain name, client link and client display name, type, location, area text, structural engineer, status, start date, creator, and timestamps. Project creation/list/detail/update are in `/api/projects`. The schema enforces unique `(name, client_name)`. Project assignments use `project_assignments`; admin assigns/removes users. Stage records use `project_stages` with `pending`, `in_progress`, `completed`. Stakeholders are separate records with role/contact/relationship fields and route-specific project access. Project deletion is admin-only; schema uses cascades for project-owned details and `SET NULL` in some relations.

Project detail is the module hub for overview, stages, vendors, finances, files, timeline, feasibility, and responsibilities. Financial summary endpoint requires accounting privileges. Project search/linkable and suggestions endpoints are accounting-gated.

### 5.5 Tasks, discussions, and notifications

There are two related task concepts:

1. General project Kanban `tasks`: statuses and assignees, task participants, messages, task export/report. Routes are `/api/tasks`, `/api/tasks/:task_id`, `/:task_id/messages`, `PATCH/DELETE /:task_id`; task-level access checks assignee/participant/project membership. Task creation validates a Zod schema. The user interface shows task boards and PDF export utilities.
2. Construction schedule `timeline_tasks`: schedule-specific work items with dates, status/progress, assignments, predecessor dependencies, evidence/photo, activity identity and audit/version history. See §5.6.

The baseline schema also has legacy `comments` with parent/reply, assigned user, `is_task`, and `task_status`; a prior user manual claims @mentions automatically create tasks. The current source should be checked before implementing against that claim: general task messages and legacy comments are distinct storage/API paths, and no universal text-mention guarantee is established here.

Notifications are per-user rows with section/title/message/entity/deep link/read flag. API supports unread count, list, mark one/all read; admin can broadcast. Notification creation is intentionally nonblocking: insert errors are logged and do not fail the calling workflow. Cleanup deletes read rows older than 60 days and trims to newest 100 per user daily.

### 5.6 Project timeline / Gantt

`/api/projects/:projectId/timeline/...` is mounted through `projects.js` and `timeline.js` (the timeline router uses merged route parameters). Timeline configuration captures building/schedule inputs; `timelineGenerator.js` produces a draft activity graph from configuration/templates. Management can create/update configuration, generate draft, publish a version, create/update/delete/restore schedule tasks, add/remove dependencies, attach evidence and photo, list versions, and inspect management history. Users can view timeline tasks subject to project access; assignments and mutation policy are endpoint-specific. Timeline task history/version and audit tables retain change records. Photos/evidence are filesystem uploads with DB metadata.

Construction generation is domain logic, not a generic date offset: floor hierarchy, structural slab triggers, parking/lift configuration, and activity catalogue/templates affect generated rows. `buildingHierarchyService.js` reconciles timeline building configuration to feasibility floor rows. Review that service and the timeline formula/refinement docs before changing floor or date logic.

### 5.7 Responsibilities

Responsibilities are assigned obligations with acknowledgement and admin verification. `GET /api/responsibilities` is self-scoped for non-admins; admin creates, verifies, resets verification/acknowledgement, and deletes; assignee can acknowledge. Audit history is stored. The router has `router.use(authenticate)`, so every route requires a valid active user before its handler.

### 5.8 Attendance and leave

Attendance has one row per `(user_id,date)` enforced by a unique constraint. It stores check-in/out instants, geolocation/accuracy, geofence distance/zone/boundary/verification flags, shift batch, lateness, status, and worked hours. `/api/attendance/checkin` obtains posted coordinates, uses Haversine distance and an accuracy-adjusted effective distance, applies strict and buffer radii plus maximum GPS accuracy from settings, applies shift batch late threshold, records rejected/attempt events as applicable, and prevents duplicate daily attendance. Strict-zone check-ins are marked verified; buffer-zone check-ins are allowed but boundary/unverified. `/checkout` records checkout coordinates and hours. `/today` and `/all` expose current/admin attendance views; manual attendance is admin-only and period-lock gated; attempt history is admin-only. Attendance users list endpoint exists.

Attendance batch fields include shift start, late threshold, half-day cutoff and minimum working hours. Batch updates can trigger recalculation. The attendance recalculator and payroll engine recalculate downstream status/payroll components; inspect them before changing policy. Exact late/half-day status edge rules live in `attendance.js`, `payroll.js`, and migrations 015–027; they are not replaced by claims in old operator docs.

Leave requests store employee, date span, type, amount, reason, status, reviewer, remarks and timestamps. User list is role-scoped in route logic; employee creates requests; admin reviews/approves/rejects. Leave balance/summary tables support payroll. Holidays are separately configured and can be paid/unpaid.

### 5.9 Daily work reports

`/api/daily-reports` supports create/list/update, plus `/today`. Data associates employee, project, date, hours, work description and blocker/notes fields (see migration 026 and route schema). Scope is enforced in handlers. Older manual says submission locks edits; verify exact current update conditions in `dailyReports.js` before changing or promising lock behavior. Reports are available in admin reporting views.

### 5.10 Documents, images, and uploads

Project documents store project, uploader, original name, filesystem path, MIME/type, size, remark/category/document type, timestamp. Routes support upload/list/download/delete. Payment-stage records and document-amount records are managed in the documents router. Project access applies to project files; financial permissions guard payment amounts/stages. Multer stores bytes under upload root; database rows are metadata, not binary content.

Uploads are delivered by authenticated `/uploads/...` route, with path normalization/traversal checks, private cache headers, nosniff and attachment disposition for SVG/HTML/XML. Image variants may be WebP derivatives using `mediaOptimizer`. The API also exposes document download routes. File deletion and DB deletion are separate resources; when changing uploads, preserve cleanup behavior and ensure configured `UPLOADS_DIR` is honored consistently.

### 5.11 Invoices and payment stages

Invoices store invoice number/date/due date, client/project, item JSON, amounts/taxes/status/signature and payment information. `/api/invoices` lists/details; creation and status/payment actions require accounting access and closed-period middleware; delete requires admin. Payment workflows include marking paid, recording one/more payments, and associated project payment stage links. Invoice numbering uses a “latest number” endpoint; check create transaction/uniqueness behavior before assuming concurrency guarantees. Invoice PDF/UI generation and client-side rendering should be traced to `InvoicePage.jsx` and `invoices.js`.

### 5.12 Finance and accounting (two storage paths)

The repository has overlapping stores:

* `transactions` in `/api/finances`: income/expense ledger, category, project/vendor/employee links, date/amount/reference/receipt and related metadata. List, create, summary, charts; creation requires accounting + project scope + period lock, delete admin + period lock.
* `office_expenses` in `/api/accounting`: office expense records with receipt and audits. Read/create require accounting; delete admin + period lock. Payroll/summary routes also live in this router.

Do not treat these as one unified ledger. Invoice cash collection may create transaction rows; payroll may appear in derived listings/summaries; both accounting routes and monthly close have separate aggregation logic. `expense_audits` stores correction/audit detail. Finance charts/reports are server calculations, not necessarily identical to dashboard or close summary.

### 5.13 Payroll

Payroll is per user/month/year, with base salary, attendance-derived values, unpaid leave, lateness penalties, additions/bonuses/manual adjustments, deductions, amount paid/status, and audit/override fields added by migrations. `utils/payroll.js` calculates employee attendance/leave and salary details; `salaryEngine.js` provides common hourly/late-penalty/net computations. Accounting routes read employee payroll data, update employee payroll settings, retrieve history, create/process monthly payroll, summary, and admin delete. Period-lock middleware gates payroll mutation; route-level role checks vary and must be reviewed individually. Processing payroll is not automatically equivalent to bank transfer; this app records payroll/payment/accounting data only.

Payroll rules depend on attendance batches, Sundays/holidays, half-day weighting, paid/unpaid leave, attendance status, late penalty thresholds, hourly/overtime rates and manual overrides. Formula implementation in `utils/payroll.js` is authoritative over a summary in the manual. Staff detail also has a separate inline salary projection path; audit docs flag calculation drift risk.

### 5.14 Reports and exports

`/api/reports` includes attendance, finance, payroll, invoices, and projects reports, all accounting-gated. Tasks include task report export. Feasibility has JSON, Excel and PDF exports; timeline has A3 Gantt PDF rendering in client utilities/components; tasks have client PDF export; invoices have invoice output. Exact filters and output format are defined per route/component. No external email delivery or scheduled report distribution is implemented by the checked-in code.

## 6. Feasibility / area statement / financial viability

This is a major project submodule backed by `server/routes/feasibility.js`, `server/services/feasibilityEngine.js`, `feasibilityExportService.js`, `feasibilityReportModel.js`, UI components under `client/src/components/projects/feasibility/`, and dedicated migration tables. The server engine is the calculation authority for live results; the UI sends input and displays returned calculations. Some lightweight client helper calculations remain, so maintain parity carefully.

### Data and workflow

1. Load project area statement, floor rows, financial viability, statutory items, and salable units.
2. Preview input without persisting via `POST /preview`.
3. Save project/plot/area inputs, create/update/delete floor rows, batch upsert floors and reconcile floors to timeline hierarchy.
4. Save financial inputs, statutory charge configuration, salable unit rows, and explicit calculated-value overrides. Reset overrides to derived values when requested.
5. Calculate live metrics through engine; optionally save versioned snapshot; list/reopen prior snapshots.
6. Export current or saved state to Excel/PDF/JSON through export service.

Routes include `GET /feasibility`, preview, area save, floor CRUD/batch/reconciliation, financial inputs, override save/reset, salable unit CRUD/sync-from-floors, statutory charge patch/delete, snapshot create/list/detail, and Excel/PDF/JSON exports. Route permissions use project access plus separate feasibility read/edit middleware; exact role matrix is in `feasibility.js` and should remain the reference.

### Calculation domains

The engine normalizes plot classification and road-width category, derives configured plot factors and TDR splits, validates area input, determines active/eligible floors, separates residential/commercial usage, and calculates plot area, buildable/FSI/P-line/ancillary and other area totals. Parking-only, terrace and service floor rules affect eligible area. Floor overrides may affect distribution; floor area and project plot area reconciliation has dedicated migrations/audit tables. Classification master values are in `shared/plotClassificationMaster.json` and `053_three_plot_classifications_master_table.sql`.

Financial engine takes area metrics + financial inputs + statutory charge rows + salable unit rows; it calculates statutory demands, cost sections, TDR, plot/construction/basement/rent/parking/other development costs, unit values/receipts, total project cost, receipts, net profit and ROI. Calculated item overrides are persisted separately with override history/basis-drift metadata. Do not assume an override is a changed base rate: its code path and reset behavior are explicit in the route and engine.

Authoritative detailed input definitions and formulas are in `docs/feasibility-rebuild/41_master_business_rule_register.md`, `42_business_rule_traceability_matrix.md`, `docs/financial_viability/formula_and_dependency_register.md`, and `docs/financial_viability/database_and_api_specification.md`. They cover statutory fee formulas and caps, TDR, area distribution, cost sections, unit loading, and rounding. No short summary can safely substitute for those registers when altering a formula.

### Snapshots and exports

Snapshots store point-in-time request/calculation state and are retrievable by version/id; they are separate from current editable rows. Excel/PDF are generated server-side via ExcelJS/PDFKit service and may represent live or snapshot data depending on route options. Client utilities also exist but do not replace server output. Reconcile exports against engine before changing calculations; formula audits point out known export/live disagreements and evolving formula definitions.

## 7. Database and persistence model

PostgreSQL is the persistent source for relational business records. Schema changes are migrations; `schema.sql` is a baseline, while current production schema requires all applicable migrations. Migration runner uses a PostgreSQL advisory lock, `schema_migrations`, lexicographically sorted SQL names, one transaction per migration, skips `.down.sql`. `seed.js` runs initialization/seeding; inspect it before using in a nonempty production database.

### Primary table families

| Domain | Tables (baseline and migrations) |
|---|---|
| Identity/config | `users`, `tenants`, `app_settings`, `attendance_batches`, `attendance_dropdown_masters`, `holidays`, `schema_migrations`. |
| CRM/projects | `clients`, `client_contacts`, `client_addresses`, `client_banking`, `projects`, `project_assignments`, `project_stages`, `project_stakeholders`, `vendors`, `project_vendors`. |
| Work | `tasks`, `task_participants`, `task_messages`, legacy `comments`, `daily_reports`, `responsibilities` and responsibility audit records. |
| Timeline | `timeline_configurations`, `timeline_versions`, `timeline_activity_catalogue`, construction templates and activities, `timeline_tasks`, task assignments/dependencies/evidence, `timeline_audit_history`. |
| Attendance/leave/payroll | `attendance`, `attendance_attempts`, `leave_requests`, `employee_leave_summary`, `employee_leave_balance`, `payroll`. |
| Documents/billing | `documents`, `project_payment_stages`, `project_document_amounts`, `invoice_payment_stages`, `invoices`. |
| Finance/close | `transactions`, `office_expenses`, `expense_audits`, `company_capital`, `monthly_closing_log`, `period_unlock_log`. |
| Feasibility | `project_area_statements`, `project_area_floors`, `project_financial_viabilities`, `project_statutory_charges`, `project_salable_units`, `project_feasibility_snapshots`, `feasibility_audit_logs`, redevelopment plots and plot-area reconciliation audit. |
| Cross-cutting | `notifications`, `audit_logs`. |

Many relationships use FK `CASCADE`, `SET NULL`, or `RESTRICT`; soft-delete migration 019 specifically prevents selected cascade data loss. Respect current migration constraints rather than relying on old schema comments. Decimal/currency values are PostgreSQL numeric/decimal; JSONB is used for structured invoice/override/snapshot data. Uploaded file bytes live on local/shared filesystem, not in PostgreSQL. There is no object-storage adapter in the dependencies.

`req.tenantId` is populated from `users.tenant_id || 1`, and notifications accept a tenant ID. This is not proof of tenant scoping for other tables or routes. Validate all tenant filters before deploying multi-tenant use.

## 8. Calculations and persisted derived values

* **Attendance:** geodesic office distance, zone/radius classification, late minutes vs batch threshold, worked duration on checkout, auto-checkout recalculation. Inputs/flags are persisted in `attendance` and rejected attempts in `attendance_attempts`.
* **Payroll:** per-day salary and attendance weighting, leave/holiday/Sunday counts, unpaid leave/absence deductions, lateness penalties, regular/overtime/hourly values, manual additions/deductions. See `calculatePayrollForEmployee` and `calculateUnifiedNet`; the values saved in `payroll` are a monthly result, not just a displayed estimate.
* **Project feasibility:** authoritative Node engine outputs described in §6; area and finance inputs stored separately; overrides, override history, snapshots and audit rows persist independently.
* **Invoices/tax:** line-item and tax calculations are in invoice route/UI. Confirm inclusive/exclusive tax semantics from that implementation for each invoice path; do not assume the manual’s example rate is a global setting.
* **Accounting/report totals:** independent aggregation implementations exist in finance/accounting/dashboard/monthly-close. Avoid presenting their figures as a single canonical total without reconciling source tables and filters.

Rounding precision, formula-level dependencies, default rates, scope of statutory charges and known exceptions are documented in the formula registers and source; read the relevant code before changing any value. Some docs call certain metrics unresolved while current code calculates them; §16 lists this conflict.

## 9. Automation, cleanup, and background work

All scheduled jobs are process-local timers guarded by PostgreSQL session advisory locks. Scheduler is disabled in tests and when `DS16_SCHEDULER_ENABLED=false`; deployment must run with scheduler enabled in at least one live process. Advisory lock prevents concurrent execution across PM2 workers/blue-green instances, provided all instances share the same PostgreSQL.

| Job | Trigger | Behavior |
|---|---|---|
| Attendance startup sweep | 5 seconds after scheduler starts | Calls `autoCheckoutPendingRecords()`. |
| Attendance hourly sweep | Every hour | Auto-checks out any pending attendance records according to attendance route logic. |
| Attendance daily check | Every minute; action only when configured-offset local time is exactly 00:00 | Runs the same pending-record sweep. |
| Monthly close check | Every minute; action at exact 00:00 on `monthly_close_grace_days + 1` local day | Closes previous month if not already closed and no unlock/reversal history exists. Default grace is 3 days. |
| Monthly-close startup recovery | 10 seconds after boot | If local day is 1–7, previous month is open, and there is no unlock history, executes recovery close. |
| Old task cleanup | 5 seconds after boot, then every 24 hours | Permanently deletes general Kanban tasks with status `passed` and completion/update timestamp older than 90 days. |
| Notification cleanup | 10 seconds after boot, then every 24 hours | Deletes read notifications older than 60 days; keeps at most newest 100 per user. |

The scheduler’s “exact minute” checks can miss their target if the process is down across the instant; startup recovery exists for monthly close, and attendance startup/hourly sweep covers missed midnight attendance closeouts. Monthly-close jobs log and swallow their own error; review logs and close history. Timezone for scheduler is configurable fixed UTC offset, while period-lock date extraction explicitly uses Asia/Kolkata; keep them aligned.

## 10. Monthly close, unlock, and period protections

Admin can preview a selected month, execute close, inspect history, unlock, relock, or delete a close log. Accounting users may preview/read history; execute/unlock/relock/delete are admin routes. Close writes summary/audit data into `monthly_closing_log`; unlocking writes to `period_unlock_log` and creates an active edit window. Period middleware checks month/year (payment date for invoice cash receipt, record date for transaction/expense, month/year for payroll). Closed period changes are rejected except admin with an active unlock; the unlock id is attached to request for downstream association. Relock closes the edit window. Explicit unlock/reversal history suppresses scheduler auto-close for that month.

Monthly close is not a database-wide immutable snapshot of every business table. Middleware is mounted only on selected mutation routes; do not promise that every historical row is locked unless each mutation endpoint is checked. Month-close rollup uses its own formulas and may disagree with other summaries.

## 11. API inventory (route groups)

All paths below are relative to `/api`; authentication/role gates shown are the route’s apparent middleware, with resource checks often applied inside handler. “Protected” means JWT authentication required. Parameter/query/body shapes are defined in each route and are not exhaustively repeated here.

| Router | Paths / operations | Main access |
|---|---|---|
| Auth | `POST /auth/login`, `POST /auth/logout`, `GET /auth/users` | Login public; users protected. |
| Attendance | `POST /attendance/checkin`, `/checkout`; `GET /today`, `/all`, `/attempts`, `/users`; `POST /manual` | Protected; all/attempt/manual have additional admin rules. |
| Projects | `POST/GET /projects`, `GET/PATCH/DELETE /projects/:id`; stages, assign/unassign, stakeholders CRUD, financial summary, search/linkable, suggestions, vendors | Protected; project/resource access; assignment/delete admin; selected financial APIs accounting. |
| Dashboard | `/dashboard/admin`, `/admin/finances/breakdown`, `/salary-breakdown`, `/employee` | Protected; admin dashboard routes accounting gate. |
| Clients | collection/detail GET, POST, PATCH, DELETE | Protected; delete admin; row-scope varies. |
| Vendors | collection routes | Protected; see `vendors.js` for exact mutations. |
| Documents | upload/list/download/delete; payment stages and amounts | Protected + project access; financial actions accounting. |
| Tasks | collection/create/list/report, detail, messages, update/delete | Protected + project/task scope. |
| Timeline | config, draft generation, publish, tasks CRUD/restore, dependencies, evidence/photo, versions/history | Protected + project access; management gates and assignment-specific checks. |
| Feasibility | load/preview, area/floors, reconciliation, finance/overrides, salable units, statutory charges, snapshots, Excel/PDF/JSON export | Protected + project access + feasibility read/edit gate. |
| Daily reports | create, today, list, update | Protected; handler-level ownership/admin rules. |
| Leaves | list/create/review | Protected; review admin. |
| Staff | list/detail | List admin; detail has self/admin conditions. |
| Settings | user management, password, app settings, holidays, factory reset, batches/recalculate, dropdown masters | Mixed; mostly admin, own password and read settings have broader auth. |
| Finances | transactions list/create/delete, summary, charts | Accounting; delete admin; period lock and project scope. |
| Accounting | expenses CRUD/audits, payroll employee data/history/create/delete, summary | Accounting for reads/creation; admin for delete/audit actions; period lock. |
| Invoices | list/latest number/detail/create/status/mark paid/record payment/delete | Accounting; delete admin; period lock on mutations. |
| Monthly close | preview/execute/history/detail/unlock/relock/delete | Preview/history accounting; mutations admin. |
| Reports | attendance, finances, payroll, invoices, projects | Accounting. |
| Notifications | unread count/list/read/read-all/broadcast | Protected; broadcast admin. |
| Responsibilities | list/create/acknowledge/verify/reset/delete | Admin/assignee-specific, but inspect router-wide middleware before relying on auth. |

Use `rg -n "router\\.(get|post|put|patch|delete)" server/routes` to regenerate the exact endpoint inventory after code changes. A route inventory is not a permission proof; inspect middleware order and handler query filters for every sensitive operation.

## 12. Reset and deletion behavior

### Factory reset

Admin flow is preview then destructive confirmation via `/api/settings/factory-reset/preview` and `DELETE /api/settings/factory-reset`. `getResetPreview` counts clients, vendors, projects, tasks, attendance, leave requests, invoices, transactions, office expenses, payroll and documents, plus files directly under project/expense upload directories. `executeFactoryReset` counts then truncates, with `RESTART IDENTITY CASCADE`, the following business tables: task messages/participants/tasks/comments/documents/payment stages/document amounts/assignments/project stages/invoices/transactions/office expenses/expense audits/payroll/employee leave summaries and balances/company capital/month close/unlock logs/leave requests/attendance attempts/attendance/vendors/projects/client banking/addresses/contacts/clients. It then deletes contents of `server/uploads/projects` and `server/uploads/expenses` and recreates missing directories.

It does **not** truncate `users`, `attendance_batches`, `holidays`, app settings, notifications, audit logs, schema migration history, timeline tables, responsibilities, or feasibility tables in the helper’s explicit list. `CASCADE` may remove additional FK-dependent records. The preview does not count every table/row that execution truncates, and its file count is only top-level directory entries. Because reset helper hardcodes `server/uploads`, custom `UPLOADS_DIR` files are not necessarily reset. Confirmation code storage and expiry are in `settings.js`; production PM2 cluster behavior should be verified because in-memory state may not be shared.

### Other deletion

Users are deactivated/restorable rather than physically deleted through staff settings. Project/client/vendor/task/document/transaction/invoice/expense deletion rules are route-specific and interact with FK policies and period lock. Timeline tasks support soft delete/restore; do not conflate timeline task deletion with general Kanban task deletion.

## 13. Filesystem, deployment, and operational needs

Uploads default to `server/uploads`; deploy with persistent shared storage if multiple app instances need the same documents. Health readiness requires PostgreSQL and uploads root to be readable/writable. Health endpoints: `/api/health/live` (process liveness), `/api/health/ready` (DB+storage), `/api/health` (readiness compatibility). Shutdown stops timers, closes HTTP server and PostgreSQL pool, with a configurable force timeout.

Repository includes `deploy.sh`, PM2 configs, Nginx and rollback/runbook docs. README production example builds client static files and proxies `/api` to Express. Review current deployment guide rather than treating README snippets as current because docs describe more advanced zero-downtime deployment and old examples differ. Do not expose uploads directly through an Nginx alias: source uses authenticated Express delivery and private caching. Ensure DB backups and upload backups are coordinated; no in-app backup job is identified.

## 14. Security and data-handling notes

* JWT session is seven days; account active flag is checked per API request.
* Password hash uses bcrypt (see auth/settings routes); do not log plaintext passwords or tokens.
* CSRF middleware checks origin on `/api`, despite also accepting bearer auth; inspect `middleware/csrf.js` before changing cookie/bearer assumptions.
* Rate limit applies to login endpoint only, 10 per 15-minute window, based on trusted proxy IP configuration.
* Upload access requires authentication; path validation and safe content headers are implemented. File type/size rules are route-specific Multer configuration.
* Parameterized SQL is common; some dynamic SQL builds table/column names from fixed allowlists. Preserve allowlists and validate user-provided identifiers.
* Notifications and audit logging are best effort and intentionally swallow persistence failures. They are not a guaranteed transactionally complete audit mechanism.
* `tenant_id` exists in some data but tenant isolation has not been established for the whole application.
* `monthlyClose` route declarations in the current source should be inspected for router-level auth; some endpoint middleware lists show only accounting/admin gates, which presume `req.user` is already populated. Verify `router.use` before assuming standalone authentication.

## 15. Source-of-truth files for common changes

| Change | Start here |
|---|---|
| Role/access change | `server/middleware/auth.js`, `accessControl.js`, target route, `client/src/App.jsx`, `AuthContext.jsx`, `Sidebar.jsx`. |
| Attendance or payroll rule | `routes/attendance.js`, `utils/attendanceRecalculator.js`, `utils/payroll.js`, `utils/salaryEngine.js`, `routes/accounting.js`, migrations 015–027 and 051–052. |
| Finance/month close | `routes/finances.js`, `accounting.js`, `monthlyClose.js`, `middleware/periodLock.js`, `utils/scheduler.js`. |
| Feasibility/formula | `services/feasibilityEngine.js`, `routes/feasibility.js`, `services/feasibilityExportService.js`, UI feasibility forms, formula/traceability docs, relevant tests. |
| Timeline/floors | `routes/timeline.js`, `services/timelineGenerator.js`, `services/buildingHierarchyService.js`, timeline migrations, Gantt UI. |
| Schema change | New forward SQL migration; `utils/migrator.js`; update data/API/UI and tests; do not edit only baseline `schema.sql`. |
| Upload behavior | target upload route, `index.js` `/uploads` handler, `utils/mediaOptimizer.js`, deployment storage config. |

## 16. Known documentation conflicts and implementation caveats

These are important handoff facts; resolve by inspecting current source before making product claims.

1. **Role manuals are aspirational/inconsistent.** Manuals describe Project Heads, Design Heads and Back Office as distinct broad permissions. Actual role enum and endpoint middleware vary; financial access is admin/back_office/accounts/Accounts department, project access uses its own logic, and UI route gates differ from backend gates.
2. **@mention auto-task claim is not universal.** Legacy `comments` schema supports task flags, while general task messages are separate. Confirm current parser behavior in route code before relying on automatic mention conversion.
3. **Financial books are duplicated.** `transactions` and `office_expenses` coexist, and summaries are independently implemented. Audits identify contradictory P&L totals and staff salary projections.
4. **Factory reset is narrower than “reset everything.”** The explicit truncate list omits timeline, feasibility, responsibility, users/configuration, notifications and audit history, while FK cascade may affect more. Preview counts only a subset and uses fixed upload path.
5. **Close lock is route middleware, not global DB enforcement.** Only routes that invoke `checkPeriodLock` are gated. Some accounting routes require role gates without visible `authenticate`; confirm router-level middleware.
6. **Feasibility docs and code disagree on unresolved/proposed metrics.** Example: the unresolved register says ROI should be considered proposed, while current engine calculates ROI; other audits identify live engine vs export discrepancies and legacy math still executed. Engine/source and current test expectations decide runtime behavior; business correctness may need explicit reconciliation.
7. **Scheduler documentation is not exact in older manuals.** Current code runs attendance startup/hourly/minute checks and monthly close with fixed-offset logic and advisory locks; “hourly force checkout at midnight” is not the full implementation.
8. **Tenant isolation is unproven.** A `tenants` table/tenant IDs do not demonstrate enforced tenant-scoped SQL.
9. **Historical audit reports are snapshots, not current guarantees.** Their findings may have been remediated; use current code to establish runtime behavior and use audit reports to locate risk areas.

## 17. Further specification and verification references

* `README.md` — local setup and deployment overview.
* `docs/refinement/01_EXISTING_SYSTEM_AUDIT.md`, `06_SECURITY_AND_RBAC_ASSESSMENT.md` — earlier system/access model.
* `docs/audit/backend_architecture_audit.md`, `security_and_access_control_audit.md`, `database_integrity_audit.md`, `calculation_accuracy_audit.md`, `data_integrity_and_duplication_audit.md` — architecture risks and findings.
* `docs/financial_viability/formula_and_dependency_register.md`, `database_and_api_specification.md`, `unresolved_formula_and_ambiguity_register.md` — detailed feasibility formulas and caveats.
* `docs/feasibility-rebuild/41_master_business_rule_register.md`, `42_business_rule_traceability_matrix.md`, `45_unresolved_business_rules.md`, `80_final_financial_integrity_and_project_verification.md` — evolving business-rule verification.
* `docs/deployment/` — deployment, scheduler, production architecture and rollback guidance.
* `DS16_CRM_Portal_Software_License_and_Technical_Documentation.txt` and `DS16_CRM_Portal_User_Manual.txt` — older user-facing manuals; they contain behavior claims that should be checked against current implementation.

## 18. Practical developer checklist

Before changing a workflow: identify its UI component, API route, middleware chain, tables/migrations, service calculations, file side effects, notifications/audit entries, and scheduler dependencies. For a financial or feasibility change, trace one input through save → reload → calculate → snapshot → export and reconcile all totals. For access changes, test direct API requests as each role, including unassigned project/task IDs. For deletion/reset changes, inspect FK cascades, audit retention, upload paths, migration state and ID sequences. Add a forward migration rather than silently changing deployed schema.
