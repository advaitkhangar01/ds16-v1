# DS16 feasibility audit — 2026-12-05

## Verdict

**CONDITIONAL PASS.** The Gunthewari correction is now verified through the isolated database-backed save/reload, recalculation, Excel, and PDF paths. The full backend suite is not green: four unrelated suites retain pre-existing test/schema/authorization defects. No production database, production data, deployment, or production migration was touched.

## Source workbook examined

`( AKSHAY GULHANE ) Area Statement__25 NOV._2026.xlsx`

Sheets inspected: `PLOT NO. 01 Area (SQ ft)`, `INDEX`, `AREA BASIC (SQ M)`, `AREA DISTRIBUTION`, `P LINE AREA`, `FINANCIAL VIABILITY`, `PARKING`, `Financial Statement for Society`, `AREA SUBMISSION`, and `FEES`.

## Formula register — verified mappings

| Worksheet / cell | Workbook formula | Business interpretation | DS16 status |
| --- | --- | --- | --- |
| `AREA BASIC (SQ M)!E12` | `=E11*1.1` | Basic FSI at the workbook's sample factor | DS16 uses configurable `basic_fsi_factor`; the sample 1.1 is not globally hard-coded. |
| `AREA BASIC (SQ M)!E13` | `=E11*0.5` | Paid FSI at the workbook's sample factor | DS16 keeps permissible and proposed Paid FSI separate and charges only proposed consumption. |
| `AREA BASIC (SQ M)!E18` | `=E15*0.6` | Residential ancillary at 60% | DS16 applies configurable residential 60% and commercial 80% allocations separately. |
| `PLOT NO. 01 Area (SQ ft)!F39:F43` | `=F38/1.6`, then Basic/30% TDR deductions | Existing-built-up reconciliation workbook pattern | Retained as a configurable/conditional DS16 path; not promoted to a universal statutory rule. |
| `FINANCIAL VIABILITY!J14:J28` | Rate × basis formulas | Statutory-demand component schedule | DS16 has individual charge components and uses the backend aggregate. Rates/caps remain project-configurable. |
| `FINANCIAL VIABILITY!J35` | `=J39*0.025` | Consultants fee at 2.5% | DS16 calculates on its configured construction-cost basis, with override handling. |
| `FINANCIAL VIABILITY!J45` | Component total | Project-cost aggregate | DS16 aggregates child components once and keeps additional expenses as one component. |
| `FINANCIAL VIABILITY!E52:I57` | Carpet sqft + loading, then rate × units | Saleable-unit receipt calculation | DS16 evaluates each unit dynamically, respecting loading mode and landowner exclusions. |

## Verified workbook defects / non-rules

| Worksheet / cell(s) | Defect | DS16 treatment |
| --- | --- | --- |
| `PLOT NO. 01 Area (SQ ft)!A2` | `=#REF!` | Not replicated. |
| `PLOT NO. 01 Area (SQ ft)!F21:I31`, `F33:I34` | Cross-sheet `#REF!` formulas | Not replicated. |
| `AREA DISTRIBUTION!D9`, `F8:F9` | Broken `AREA BASIC` references | Not used as an authoritative source. |
| `P LINE AREA!F90:F96` | Broken `AREA BASIC` references | Not replicated. |
| `FINANCIAL VIABILITY!N15`, `M45` | Broken `AREA BASIC` references | Not replicated. |
| `FINANCIAL VIABILITY!I59` | Fixed manual row enumeration (`I52+I57+I53+...`) | DS16 dynamically sums all applicable evaluated saleable-unit rows. |
| `AREA BASIC (SQ M)!E18` | Applies 60% uniformly | DS16 does not apply this residential sample formula to commercial/mixed-use primary FSI. |

## Corrected DS16 defect

The code previously treated Gunthewari eligibility as an equal Regular/Slum split (for example, 12 m road: 0.1625 Regular + 0.1625 Slum). This contradicted the supplied DS16 rule: Gunthewari uses Slum TDR only and Regular TDR must remain zero.

The correction now enforces:

- eligible Regular TDR = `0`;
- eligible Slum TDR = the applicable road-width Gunthewari allocation;
- non-zero proposed Regular TDR is rejected on validation and write;
- legacy non-zero proposed Regular TDR is neutralized at calculation time, preventing erroneous FSI/TDR charge consumption;
- client labels and exports describe the Slum-only classification.

No schema migration or production-data change is required.

## Initial static evidence

- `npm test -- --runTestsByPath tests/formulaRobustnessAndInvariants.test.js --runInBand`: **16/16 passed**.
- Direct engine check: a Gunthewari 12 m statement with `proposed_regular_tdr_factor=0.1625` returns a validation error; calculated eligible factors are Regular `0`, Slum `0.325`, and effective proposed Regular `0`.
- `npm run build` in `client`: **passed**.

## Conditional-pass closure — local PostgreSQL recovery and isolation

### Root cause and recovery

The initial database failure had two separate causes: the local PostgreSQL service wrapper was running while its listener was not accepting connections, and test-mode configuration loaded `server/.env`, so there was no enforced database isolation. The normal local connection string also did not specify a PostgreSQL role; a direct diagnostic connection therefore resolved to the Windows account and PostgreSQL rejected it because that role did not exist.

After the local service was restarted and confirmed to accept local administrator connections, a new database named `ds16_test` was created. It alone received `server/db/schema.sql`, all 37 application migrations, and minimal synthetic test fixtures. No command connected to, migrated, seeded, queried, or modified the normal `ds16` database.

Test configuration is now fail-closed:

- `NODE_ENV=test` loads the ignored local `server/.env.test`, not `server/.env`.
- Tests must use `TEST_DATABASE_URL`; a missing value throws before a pool is created.
- The configured database name must contain `test` as its own `_`/`-` delimited component; any other name is rejected before connection.
- `server/.env.test.example` documents a role-explicit disposable-database URL and disables the scheduler.

### Persistence, calculation, and export proof

The focused integration test `gunthewariSlumOnlyPersistence.test.js` created a synthetic Gunthewari project in `ds16_test` and verified the complete server/export sequence:

| Check | Before correction (12 m road) | Verified after correction |
| --- | --- | --- |
| Direct API bypass with Regular TDR `0.01` | Could be accepted/allocated as Regular | HTTP `400`, `Gunthewari plots use Slum TDR only; Proposed Regular TDR must be zero.` |
| Permissible allocation | Regular `0.1625`, Slum `0.1625` | Regular `0`, Slum `0.325` |
| Saved/reloaded proposed allocation | Could retain Regular consumption | Regular `0`, Slum `0.325` |
| Recalculated proposed TDR / built-up | Split allocation | `325 sqm` TDR; `1,425 sqm` proposed built-up |
| Financial calculation | Regular allocation could affect charge basis | TDR purchase cost `1,787,500`; statutory `TDR_LOADING_CHARGES` `97,500` |
| Excel / PDF | Gunthewari labels could describe a split | Excel has `Gunthewari (Slum TDR only)`, zero Regular cells and `0.325` Slum cells; PDF response is valid `%PDF-` |

The export notes were also corrected so that they state `Regular TDR prohibited (0.000)` and identify the full Slum-only allocation, instead of describing each category as 25%.

### Test results

- Focused persistence/API/recalculation/Excel/PDF integration: **1 suite, 1 test passed**.
- Re-run impacted Gunthewari and export suites: **5 suites, 46 tests passed**.
- Formula/invariant engine regression: **16/16 passed**.
- Client lint: **passed**. Client production build: **passed**. No client test script or client test files are present.
- Full backend run against `ds16_test`: **41 passed / 4 failed suites; 441 passed / 17 failed tests (45 suites, 458 tests)**.

The four full-suite failures are outside the feasibility/Gunthewari scope and were not modified in this correction:

- `tasks.test.js`: expected task-authorization text does not match the current route response.
- `visibility.test.js`: test database lacks relation `project_vendors` expected by the suite.
- `monthlyClose.test.js`: close/relock assertions fail and the suite expects a `monthly_closing_log.snapshot` column absent from the migrated schema.
- `phase5ValidationAndAggregates.test.js`: its authorization setup/hard-coded test identity receives `401` where the suite expects an authorized response.

These are genuine blockers to an unconditional repository-wide green verdict, but they do not weaken the isolated Gunthewari findings above.

## Files changed

- `server/services/feasibilityEngine.js`
- `server/routes/feasibility.js`
- `server/services/feasibilityExportService.js`
- `server/services/feasibilityReportModel.js`
- `server/db/index.js`
- `server/index.js`
- `server/.env.test.example`
- `server/tests/gunthewariSlumOnlyPersistence.test.js`
- `client/src/utils/feasibilityCalculations.js`
- `client/src/components/projects/feasibility/AreaFeasibilityTab.jsx`
- `client/src/components/projects/feasibility/AreaStatementForm.jsx`
- Gunthewari-related regression expectations under `server/tests/`
