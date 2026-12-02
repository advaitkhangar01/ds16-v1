# DS16 — Data Integrity & Save/Reload Audit

**Document ID:** `docs/feasibility-rebuild/39_data_integrity_and_save_reload_audit.md`  
**Audit Date:** 2026-12-01  
**Scope:** Project Plot Area Inheritance, Save/Reload Persistence, Override Lifecycle, Optimistic Locking, Historical Snapshots

---

## 1. Project Plot Area Single Source of Truth

| Check | Implementation Evidence | Status |
|---|---|---|
| Authoritative Source | `projects.area_sq_ft` (in Sq Ft), converted via `SQM_TO_SQFT = 10.7639104167` rounded to 4 decimals | **PASS** |
| No Editable Duplicate in Feasibility | [`AreaStatementForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx#L308-L324) disables `1. Area Of Plot` input and provides "Edit in Project" modal (`PATCH /projects/:id`) | **PASS** |
| Backend Sync on Read & Write | [`feasibility.js`](file:///d:/Freelance/ds16-v1/server/routes/feasibility.js#L72-L81) (`GET /`) and [`PUT /area`](file:///d:/Freelance/ds16-v1/server/routes/feasibility.js#L374-L382) enforce `projects.area_sq_ft / SQM_TO_SQFT` | **PASS** |
| Independent Survey & Site Areas | `city_survey_area_sqm` and `site_area_sqm` persisted independently and never overwrite `plot_area_sqm` | **PASS** |
| Historical Snapshots Preserved | `project_feasibility_snapshots` stores immutable JSONB (`area_data_snapshot`, `financial_data_snapshot`) and `resolveExportData` reads snapshot verbatim without mutating `plot_area_sqm` | **PASS** |

---

## 2. Save, Reload & Data Integrity Checks

| Check | Implementation Evidence | Status |
|---|---|---|
| Null vs Explicit Zero Handling | `parseOptNum` & `parseNum` in `feasibilityEngine.js`, `parseNumParam` / `parseFinParam` in `feasibility.js`, and `PlainDecimalInput` / `NumInput` preserve explicit `0` without falling back to defaults | **PASS** |
| Decimal Precision | Canonical storage in Sq M (`NUMERIC(12,4)` / `NUMERIC(14,4)`); `area_for_1_unit_raw` retains full floating-point precision internally; rounding applied only on display | **PASS** |
| Optimistic Locking (`version`) | `PUT /area` and `PUT /financial` check `expected_version` under `SELECT ... FOR UPDATE` and return HTTP 409 on conflict | **PASS** |
| Partial Multi-Endpoint Save Version Drift | In [`AreaFeasibilityTab.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaFeasibilityTab.jsx#L454-L520), `handleSaveAll` calls `PUT /area`, `PUT /area/floors/batch`, `PUT /financial`, `PATCH /statutory/:id` sequentially. `nextStmtVersion` is only applied to state at line 519 *after* `PUT /financial` succeeds. If `PUT /financial` fails (400/409), `statement.version` remains stale in client state, causing the next save retry to fail with 409 on `PUT /area` | **FAIL (Medium)** |
| Live DB Inspection (Read-Only) | Inspected `projects` (3 records: `413`, `519`, `520`). Project `413` (*Shaubhagya Sarita Residency*) has `area_sq_ft = 5381.96` → `plot_area_sqm = 500.0004`, `cost_of_plot = 5000000.00`, `is_cost_of_plot_included = false`, 7 active floors, 1 salable unit | **PASS** |

---

## 3. Override Lifecycle Audit

| Stage | Area Overrides (`Paid FSI`, `TDR`, `Floor P-Line`, `Lobby`) | Financial Overrides (`Sec A`, `Sec B`, `D`, `E`, `F`, `G`) | Status |
|---|---|---|---|
| Calculated vs Effective | Tracked separately in `areaMetrics` | Tracked separately in `financialMetrics` | **PASS** |
| Save & Validation | Validated in `validateAreaStatementInputs` & routes (HTTP 400 on invalid) | `PUT /financial/overrides` validates non-negative; rejects `LABOUR_WELFARE_PARKING` | **PASS** |
| Backend Persistence & Audit Log | Persisted in `project_area_statements` / `project_area_floors` + `feasibility_audit_logs` | Persisted in `project_financial_viabilities.overrides` + `override_history` + `feasibility_audit_logs` | **PASS** |
| Reset to Calculated | Supported for Paid FSI, TDR, Floor P-Line, Lobby, Table 1 Row H | `POST /financial/overrides/reset` deletes key & logs `RESET_OVERRIDE` | **PASS** |
| Basis Drift Warning | N/A | Backend computes `has_basis_drift` (`|calc - basis| > 1.0`), **but UI (`FinancialViabilityForm.jsx`) does not render any basis drift warning** | **FAIL (UI Gap)** |
