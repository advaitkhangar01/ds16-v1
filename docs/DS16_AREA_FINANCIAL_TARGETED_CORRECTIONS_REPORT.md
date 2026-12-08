# DS16 — Targeted Area & Financial Viability Corrections Report

**Date:** 2026-12-08  
**Scope:** Authorized targeted UI/calculation changes and requested verification. No production access, deployment, Git operations, statutory or classification rule edits, or unrelated refactoring.

## Final verdict: CONDITIONALLY READY FOR STAGING

The requested corrections are implemented. Client lint and production build pass. Pure calculation tests pass (20 tests across the new focused suite and the existing formula robustness suite). Database-backed integration/persistence and live UI interaction checks could not run because the verified local test target (`localhost`, database name `ds16_test`) refused the connection. No test database records were changed. Stage only after database-backed persistence/export checks can run in an available isolated test environment.

The requested existing Plot 146 data investigation remains unavailable. No live project record was read, and no 65% TDR, 7% lobby or other saved value was reset or modified.

## Corrections

### 1. One authoritative ancillary editor per use

**File:** `client/src/components/projects/feasibility/AreaStatementForm.jsx`

The editable Residential and Commercial controls remain in the dedicated Proposed Ancillary Area table. The matching Table B cells now render read-only values from the same loaded statement/engine metrics and indicate “see below” in edit mode. This leaves one UI edit path per persisted field (`proposed_residential_ancillary_sqm`, `proposed_commercial_ancillary_sqm`); no API fields or state variables were added. Existing independent backend cap validation and 60%/80% limits remain unchanged.

| Before | After |
|---|---|
| Same Residential and Commercial proposed values could each be edited in Table B and again in the Proposed Ancillary table. | Table B is a read-only summary; the dedicated table is the only editor. Both show the saved/effective values. |

### 2. Advocate Fees visible in Section C

**File:** `client/src/components/projects/feasibility/FinancialViabilityForm.jsx`

Added a nullable numeric input for **8. Advocate Fees**, bound directly to the existing `financial.advocate_fees` value and `onUpdateFinancial` save path. Existing values load into the field; explicit `0` is accepted and blank remains null. Existing backend calculation and schema were preserved. The engine adds Advocate Fees once to `totalExpensesC`, then Section C once to Total Project Cost. The shared PDF/Excel report model exposes C8 when its amount is greater than zero.

| Before | After |
|---|---|
| Backend could retain and count Advocate Fees, but the UI had no field to inspect or edit it. | The saved field is visible/editable in Section C; the engine/reporting paths remain unchanged. |

### 3. Exact floor/project P-Line reconciliation

**File:** `server/services/feasibilityEngine.js`  
**UI:** `client/src/components/projects/feasibility/AreaStatementForm.jsx`

The engine now retains the sum of applicable habitable-floor P-Line values before display rounding. It compares that sum to the exact proposed project P-Line (using the explicit project override when active; otherwise the proposed primary area plus proposed ancillary). The comparison uses the unrounded difference against the existing 0.05 m² tolerance; only the displayed difference is rounded to four decimals. The UI now shows project total, applicable floor sum, delta and “Reconciled” or “Discrepancy” status in the floor table footer. It does not edit floor values or force either total to match.

Parking-only and terrace/service floors remain excluded by the existing engine classification and return zero P-Line. Existing manual floor P-Line and project total override controls remain intact.

| Before | After |
|---|---|
| Floor totals were rounded before comparison, and the page did not provide a direct project-versus-floor balance row. | Raw applicable floor sum is compared using the configured tolerance; the UI shows the delta/status without mutation. |

### 4. Classification context

The requested Plot Classification and Road Width Category chip was already present in the Financial Viability Area Overview header, sourced from `areaMetrics.classificationLabel` and `areaMetrics.roadWidthCategoryLabel`. Those labels come from backend calculation metrics; no frontend master mapping was added. This implementation was retained unchanged.

## Remaining data discrepancies (not changed)

The `.env.test` target was safely identified by hostname/database name as local `localhost/ds16_test`. Its PostgreSQL connection was unavailable. Database-backed suites failed at their initial setup queries with connection errors, before test inserts ran. No production or other database was contacted.

Consequently these project-specific values remain unverified:

- **Super Built-up equals base area:** Could be valid zero loading, but the supplied workbook maps +25% loading. No saved Plot 146 row was available to establish its loading mode/value.
- **Linked floor area 0.000 m²:** The calculation engine resolves linked area from `source_floor_id` and floor per-unit area. A pure fixture now verifies that valid linkage propagates area and unit count. The actual saved link was unavailable.
- **Lobby 7%:** Current default remains 15%, while manual percentage/area overrides remain supported. No saved override/history was read; 7% was preserved as reported.
- **TDR purchase factor 65%:** Current default remains 55% only when no value is configured. The workbook’s 65% is project-specific evidence but not proof of the live saved DS16 value; no reset was made.
- **Ancillary 574.840 versus displayed components 574.86:** No matching raw snapshot/API response was available to distinguish stale state from display or calculation issue.
- **Infrastructure basis 255.49 m²:** Engine derives one-slab basis from proposed floor P-Line divided by applicable habitable floor count. The reported project’s matching snapshot/floor count was unavailable.

## Verification

### Passed

- `npm test -- --runTestsByPath tests/targetedAreaFinancialCorrections.test.js tests/formulaRobustnessAndInvariants.test.js` — **2 suites, 20 tests passed**. Covers exact unrounded floor total and difference, 0.05 m² tolerance, parking/terrace exclusion, Advocate Fees exactly once in Section C and total cost, report-model C8 value, percentage loading and linked floor area/unit synchronization.
- `npm run lint` in `client` — **passed with 0 errors**. ESLint reported 20 pre-existing warnings in unrelated files; no warning points to the modified client files.
- `npm run build` in `client` — **passed** (2,975 modules transformed).

### Blocked / incomplete

- Requested DB-backed tests (`independentProposedAncillary`, `superBuildupAndProjectProfit`, `parkingOnlyFloorPlineExclusion`, and `feasibilityPdfExcelReconciliation`) were attempted against the verified isolated local test database. All were blocked during setup because PostgreSQL at localhost was unavailable. The failures are environmental, not passing tests.
- Ancillary save/reload and Advocate Fees API save/reload were not verified.
- Full PDF and Excel byte-level parity and persisted C8 parity were not rerun because the export reconciliation suite requires the unavailable test database. The pure test confirms the shared report model carries C8 and Section C totals consistently; it is not a substitute for the requested export integration check.
- No browser-driven edit/reload test was available in the configured test suite. Client lint/build confirm syntax/bundling only.

## Changed files

- `client/src/components/projects/feasibility/AreaStatementForm.jsx`
- `client/src/components/projects/feasibility/FinancialViabilityForm.jsx`
- `server/services/feasibilityEngine.js`
- `server/tests/targetedAreaFinancialCorrections.test.js`
- `docs/DS16_AREA_FINANCIAL_TARGETED_CORRECTIONS_REPORT.md`

No approved classification combinations, statutory rates, financial formulas, saved project values, or user overrides were changed.
