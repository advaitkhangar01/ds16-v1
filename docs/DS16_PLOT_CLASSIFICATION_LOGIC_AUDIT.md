# DS16 Plot Classification Logic Audit

**Scope:** Read-only source audit of the Plot Classification feature in the DS16 Feasibility module. The only file created for this requested deliverable is this report. No application code, database, migration, configuration, or business logic was changed. No database connection or test execution was performed.

## 1. Executive Summary

- The current Area Statement dropdown has exactly two labels: **Regular Development (Regular + Slum TDR)** and **Gunthewari Plot (Slum TDR only)**. The dropdown values are `regular` and `gunthewari`, but application state and persistence use a boolean, `is_gunthewari`; there is no persisted classification enum.
- `false` is the default in both the database migration and the route’s initial Area Statement insert. The form renders `false` as Regular.
- The classification’s calculation effect is on TDR eligibility. For Regular, the road-width total is available, normally split 50/50 between Regular and Slum TDR. For Gunthewari, Regular TDR eligibility is zero and the applicable Gunthewari allocation is Slum TDR. Proposed Regular TDR is rejected when positive, and the calculation engine forces legacy Regular consumption to zero.
- Classification does not choose Basic FSI, Paid FSI, ancillary percentages, or statutory charge rates. TDR-dependent areas and costs can change downstream: permissible total built-up, ancillary totals, TDR cost, TDR loading charge, P-Line/construction cost, and therefore net viability may change through their input areas. Receipts have no direct classification branch.
- There are two UI text defects: the Gunthewari Area Statement summary labels Regular and Slum as “25% of Total” despite calculating Regular eligibility as zero and Slum as the full Gunthewari allowance. This conflicts with the dropdown, top-level banner, calculator, report model and export service, all of which describe Slum-only eligibility.
- Current active feasibility source paths are single-project/single-area-statement paths. The database migration history still contains the additive `project_redevelopment_plots` table definition, but active client/server feasibility code searched in this audit has no reads/routes/calculation/export dependency on it. Existing database contents were not queried.

## 2. Exact Existing Dropdown Options

Source: `client/src/components/projects/feasibility/AreaStatementForm.jsx`, `AreaStatementForm` dropdown at lines 387–396. The selection is projected from the boolean at lines 183 and 390–391.

| No. | UI label | Internal value | Source file | Default? |
|---:|---|---|---|---|
| 1 | Regular Development (Regular + Slum TDR) | UI value `regular`; stored `is_gunthewari = false` | `client/src/components/projects/feasibility/AreaStatementForm.jsx:183,387-396`; initial insert `server/routes/feasibility.js:151-155` | Yes |
| 2 | Gunthewari Plot (Slum TDR only) | UI value `gunthewari`; stored `is_gunthewari = true` | `client/src/components/projects/feasibility/AreaStatementForm.jsx:183,387-396`; persisted by `server/routes/feasibility.js:758,804` | No |

No other Plot Classification options appear in the current dropdown. `Residential`, `Commercial`, and `Mixed Use` are separate Building Use options, not plot classifications (`AreaStatementForm.jsx:373-382`).

## 3. Internal Classification Values

- **UI-only values:** `regular` and `gunthewari` (`AreaStatementForm.jsx:390-395`). `onChange` converts the selected value to a boolean (`:391`); these strings are not sent to the API.
- **API / application value:** JSON boolean property `is_gunthewari`; `AreaFeasibilityTab.jsx:176-220` builds the payload including the property at `:204`; `/area` reads it at `server/routes/feasibility.js:309-343`.
- **Persisted value:** `project_area_statements.is_gunthewari BOOLEAN DEFAULT FALSE` added by `server/db/migrations/030_feasibility_and_timeline_refinements.sql:11-16`; the comment describes whether the plot is classified under Gunthewari at `:21`.
- **Initial row/default:** the route creates a missing statement with `is_gunthewari=false` (`server/routes/feasibility.js:143-158`); the schema migration also defaults it to false. The database migration does not declare `NOT NULL`, an enum, or a classification check constraint (`030...sql:11-16`).
- **Backend validation shape:** `PUT /area` resolves the incoming value with `Boolean(is_gunthewari)` (`server/routes/feasibility.js:443-446,804`). It does not validate a string enum. Consequently the accepted conceptual state is boolean false/true, but the route’s JavaScript truthiness conversion is looser than strict boolean-type validation.
- **Database limitation:** no live database was queried. Actual stored values, applied migration state, constraints beyond the checked-in migration, and project-specific saved values are unverified.

## 4. Explanation of Each Classification

### Regular Development

**Explicitly implemented:** `is_gunthewari` false selects Regular eligibility in `resolvePermissibleTdr` (`server/services/feasibilityEngine.js:190-194,263-280`). With a listed road width, road total comes from `ROAD_WIDTH_TOTAL_TDR_MAP`; the default underlying split is half Regular and half Slum. The Regular share can be overridden through the Regular TDR control for Regular plots, with Slum set as the remainder (`AreaStatementForm.jsx:243-250,272-280`; backend split and validation in `feasibility.js:552-619`).

**Inputs that influence it:** the selected boolean classification; road width (9, 12, 15, 18, or 24 m); Regular TDR split override for Regular classification; proposed Regular and Slum TDR factors; plot area and DP deductions. Building use and floor data affect area distribution and ancillary area, but do not choose Regular classification.

### Gunthewari Plot

**Explicitly implemented:** classification enables Gunthewari eligibility: eligible Regular factor `0`, eligible Slum factor equal to the applicable Gunthewari road-width allocation, and combined eligible TDR equal to Slum eligibility (`feasibilityEngine.js:238-260`). The UI disables the Regular TDR override (`AreaStatementForm.jsx:243-245,547-553`). Positive proposed Regular TDR fails authoritative validation (`feasibilityEngine.js:444-481`) and API validation (`feasibility.js:636-674`). Calculation output sets effective proposed Regular TDR to `0` even when a legacy raw Regular proposal exists (`feasibilityEngine.js:1004-1023`).

**Inputs that influence it:** same road-width/plot-area inputs as above, the Gunthewari boolean, and proposed Slum TDR. When there is no configured road width, fallback logic uses half of total TDR (`feasibilityEngine.js:239-245`; validation fallback `:444-451`).

### Shared behaviour and evidence categories

- **Basic FSI / Paid FSI:** no classification branch found. Factors default to 1.1 and 0.5 respectively and are calculated separately (`feasibilityEngine.js:808-810,923-925`). Validation of Paid FSI is the same for both classifications (`:430-438`).
- **Ancillary area:** no classification-specific ancillary percentage was found. Residential 60% / Commercial 80% defaults and Mixed Use allocation drive the percentages (`feasibilityEngine.js:828-837`). Classification can indirectly alter ancillary totals because permissible total built-up includes eligible TDR (`:923-940`), and proposed TDR contributes to proposed total built-up (`:1042-1057`), which is used in area distribution.
- **Statutory charges:** no `isGunthewari`/`is_gunthewari` rate branch was found in `calculateFinancialMetrics`. The charge formulas use P-Line, ancillary, proposed Paid FSI, proposed TDR, plot area, RR rate, and configured percentages (`feasibilityEngine.js:1628-1695`). Classification can therefore change calculated amounts indirectly when it changes effective TDR or area values.
- **Construction and financial viability:** no classification-specific profit formula exists. Financial metrics consume effective P-Line and proposed TDR areas (`feasibilityEngine.js:1603-1621`); TDR cost uses consumed TDR area and purchase factor (`:1796-1799`). Area change can therefore flow into construction cost and project totals. Inventory/receipts are evaluated from saved salable-unit inputs, with no direct classification condition found.
- **Validation-only behaviour:** the client draft validator duplicates Gunthewari proposed TDR bounds (`AreaFeasibilityTab.jsx:74-120`), but this client check is not the authority; backend route and engine validation also enforce the rule.
- **Not independently runtime verified here:** database persistence and generated-file appearance. Existing integration assertions are documented under section 13 but were not run for this audit.

## 5. Classification-to-FSI Mapping

| Item | Regular | Gunthewari | Evidence / status |
|---|---|---|---|
| Basic FSI factor | Uses statement factor (default 1.1); no class branch | Same | `feasibilityEngine.js:808-810,923-925`; UI display `AreaStatementForm.jsx:740-744` |
| Paid FSI maximum | Uses statement factor (default 0.5); no class branch | Same | `feasibilityEngine.js:808-810,925`; validation `:430-438` |
| Proposed Paid FSI | Independently entered/suggested, validated against maximum | Same | `feasibilityEngine.js:998-1002`; validation `:430-438` |
| TDR contribution to permissible built-up | Road-width total or fallback split eligibility | Slum-only Gunthewari eligibility | `feasibilityEngine.js:923-933`; resolver `:238-260` |

Conclusion: classification does not directly change Basic/Paid FSI factors or their formulas. It changes the TDR term in the combined permissible built-up calculation, which can change downstream ancillary area based on that built-up area.

## 6. Classification-to-TDR Mapping

The server road-width totals in `feasibilityEngine.js:76-82` are 9 m `0.40`, 12 m `0.65`, 15 m `0.80`, 18 m `0.90`, and 24 m `1.10`. The Regular default split in `deriveTdrSplit` and the server resolver is 50/50 (`:190-194,236-280`). Gunthewari uses the following eligibility factors (`:84-90,238-260`):

| Road width | Road total factor | Regular: eligible Regular + Slum | Gunthewari: eligible Regular + Slum | Gunthewari eligible total |
|---:|---:|---:|---:|---:|
| 9 m | 0.40 | 0.20 + 0.20 | 0 + 0.20 | 0.20 |
| 12 m | 0.65 | 0.325 + 0.325 | 0 + 0.325 | 0.325 |
| 15 m | 0.80 | 0.40 + 0.40 | 0 + 0.40 | 0.40 |
| 18 m | 0.90 | 0.45 + 0.45 | 0 + 0.45 | 0.45 |
| 24 m | 1.10 | 0.55 + 0.55 | 0 + 0.55 | 0.55 |

Factors are multiplied by net plotable area to produce sqm (`feasibilityEngine.js:923-931`). For Gunthewari, a separate underlying Regular/Slum 50/50 split is retained for display/legacy compatibility, but it is not the eligibility split; eligibility is Regular `0`, Slum the applicable Gunthewari value (`:231-260`).

**Proposed TDR:** Gunthewari legacy `proposed_regular_tdr_factor` is neutralized in engine outputs (`feasibilityEngine.js:1004-1042`). For non-Gunthewari legacy combined proposed TDR, the engine allocates by eligible category shares (`:1024-1039`). Proposed TDR areas feed total built-up and financial metrics.

## 7. Classification-to-Statutory-Charges Mapping

No charge rate is selected by classification. In `calculateFinancialMetrics`, charge cases include: ancillary charges from effective ancillary area and RR rate; Development Charges from P-Line; Premium FSI from proposed Paid FSI area; TDR Loading Charges from effective proposed TDR area; and other charges from P-Line, estimated cost, plot area, or configured/manual amount (`server/services/feasibilityEngine.js:1628-1695`).

TDR has two explicit cost pathways:

- **TDR Loading Charges:** `effectiveTdrSqm × configured RR percentage × RR rate` (`feasibilityEngine.js:1681-1682`; default 3% at `:1628-1634`).
- **Cost of TDR (Section B):** `effectiveTdrSqm × tdr_purchase_factor × RR rate` (`feasibilityEngine.js:1796-1799`; default purchase factor 0.55).

Since Gunthewari changes which proposed TDR is eligible and prevents Regular consumption, these amounts can differ through the amount of consumed TDR. They are not separately discounted or assigned rates based on the classification flag. Custom statutory overrides can affect final amounts, so the formulas do not guarantee a specific saved charge amount.

## 8. Frontend-to-Backend Data Flow

| Stage | Implementation and location |
|---|---|
| Project feasibility initialization / form default | `GET /api/projects/:projectId/feasibility` in `server/routes/feasibility.js:130-158` creates the one area statement if absent and inserts `is_gunthewari=false`; form reads it at `AreaStatementForm.jsx:183`. This is lazy feasibility initialization, not the general project-creation route. |
| Dropdown | `AreaStatementForm` select at `client/src/components/projects/feasibility/AreaStatementForm.jsx:387-396`, UI values `regular` / `gunthewari`; change handler sets boolean at `:202-210`. |
| Frontend state / draft validation | Component state and preview/save flow in `AreaFeasibilityTab.jsx`; classification bounds in `validateAreaDraftClient` at `:74-120`; built payload includes boolean at `:176-220`. |
| API preview payload | `schedulePreview` posts draft statement to `/projects/${projectId}/feasibility/preview` (inspect `AreaFeasibilityTab.jsx` around lines 343-390); route validates and calculates without writes at `server/routes/feasibility.js:270-306`. |
| Save request | `handleSaveAll` calls `PUT /projects/${projectId}/feasibility/area` with `buildAreaStatementPayload` (`AreaFeasibilityTab.jsx:487-500`). |
| Backend route validation | `router.put('/area')` destructures `is_gunthewari` (`server/routes/feasibility.js:309-343`), resolves boolean (`:443-446`), derives eligible limits and rejects proposed Regular TDR beyond zero (`:508-550,636-674`), then calls `validateAreaStatementInputs` (`:685-712`). |
| Persisted Area Statement | `UPDATE project_area_statements` stores the flag (`server/routes/feasibility.js:738-780,804`); column is introduced in migration `030...sql:11-22`. |
| Calculation engine | `calculateAreaMetrics` calls `resolvePermissibleTdr` (`server/services/feasibilityEngine.js:797-826`); formulas at `:923-933` and proposed-factor handling at `:1004-1057`. |
| Statutory and financial calculations | `calculateFinancialMetrics` uses areaMetrics, including TDR sqm, to derive charges and financial costs (`server/services/feasibilityEngine.js:1603-1616,1628-1695,1796-1804`). |
| Area Statement display | The React form uses resolved `areaMetrics` values; the page-level classification badge at `AreaFeasibilityTab.jsx:894-901`; see also the stale row copy defect in sections 10 and 12. |
| Financial Viability | `FinancialViabilityForm` receives `statement`, `areaMetrics`, and `financialMetrics` (`AreaFeasibilityTab.jsx:1008-1016`); TDR cost is shown from financial metrics (`FinancialViabilityForm.jsx:158,542-587`). |
| Reload | `fetchData` reloads `/projects/${projectId}/feasibility` and restores `statement`, `areaMetrics`, and financial metrics (`AreaFeasibilityTab.jsx:302-332`). The route loads `project_area_statements` and calculates metrics in `server/routes/feasibility.js:70-125`. |
| PDF / Excel | `resolveExportData` builds current or snapshot export inputs (`server/routes/feasibility.js:2450-2517`); routes call `generateFeasibilityExcelBuffer` and `generateFeasibilityPdfBuffer` (`:2519-2555`). Both share `buildFeasibilityReportModel` and derive identity label from `areaMetrics.isGunthewari` (`server/services/feasibilityReportModel.js:73-74,143-150`). Excel rows state zero/prohibited Regular TDR and Slum-only allocation (`server/services/feasibilityExportService.js:99,152-177`); PDF uses the shared classification label (`:1140-1144`). |

## 9. Gunthewari Rule Verification

| Required rule | Source-level finding |
|---|---|
| Applicable Slum TDR only | Enforced by `resolvePermissibleTdr`, which returns eligible Regular `0` and Gunthewari Slum allocation (`feasibilityEngine.js:238-260`). Road-width mapping is listed in section 6. |
| Regular TDR remains zero | `validateAreaStatementInputs` rejects nonzero proposed Regular (`feasibilityEngine.js:460-466`); API revalidates saved+new values and rejects (`feasibility.js:636-674`). Engine additionally sets effective Regular factor to zero (`feasibilityEngine.js:1012-1023`). |
| Nonzero proposed Regular rejected on write | `PUT /area` route enforces it after computing the final value, including values retained from the existing record (`feasibility.js:640-659`). Client handler clears proposed Regular/Slum values on classification change (`AreaStatementForm.jsx:202-210`), but the server remains authoritative. |
| Legacy invalid Regular cannot influence calculations | Engine ignores raw Regular proposed value for Gunthewari and sets effective to zero (`feasibilityEngine.js:1004-1023`). Legacy combined `proposed_tdr_factor` compatibility is assigned wholly to Slum when Gunthewari (`:1024-1039`). |
| UI identifies Slum-only | Dropdown, info message, banners, and page badge say Slum-only (`AreaStatementForm.jsx:394-395,483-487,574-575`; `AreaFeasibilityTab.jsx:894-901`). **Exception:** the permissible summary table mislabels both categories as 25% of Total (`AreaStatementForm.jsx:752-768`); see below. |
| Exports identify applicable Slum TDR | Report model identity label is `Gunthewari (Slum TDR only)` (`feasibilityReportModel.js:143-150`); Excel explicitly marks Regular prohibited and prints resolved factors (`feasibilityExportService.js:152-177`). Source implementation verified; actual generated PDF/Excel was not generated in this read-only audit. Existing test expectations are in section 13. |
| Save/reload | Route writes the boolean at `feasibility.js:738-780,804`; reload route reads row and calculates it (`:70-125`). Existing integration test source asserts save/reload values; it was not run in this audit. No live database record verification was performed. |

**Gunthewari UI copy defect:** at `AreaStatementForm.jsx:755-765`, the summary says “Gunthewari Regular TDR (25% of Total)” and “Gunthewari Slum TDR (25% of Total).” The rendered factors come from `eligibleRegularTdrFactor` and `eligibleSlumTdrFactor` at `:759,767`; for a 12 m road these are `0` and `0.325`, not 25% each. For every configured width, the Slum-only eligible factor is half of the road total and the Regular eligible factor is zero. The UI text is not consistent with current engine behaviour.

## 10. Save/Reload and Export Behaviour

- **Source implementation:** the API stores `is_gunthewari` on the area statement. A later GET reads that row and feeds it to the calculation engine (`server/routes/feasibility.js:70-125,738-780,804`). The database enforces one area statement per project via `project_area_statements.project_id ... UNIQUE` (`server/db/migrations/028_project_timeline_and_feasibility.sql:155-158`).
- **Frontend save/reload:** save sends the area payload and then refreshes the whole feasibility module (`AreaFeasibilityTab.jsx:487-500,566-570`); refresh restores statement and metrics (`:302-332`).
- **Snapshot exports:** `resolveExportData` supports snapshot ID and current read-only data; both feed shared report model and export functions (`server/routes/feasibility.js:2450-2517`). The report model sets the classification label, rows include resolved factors, and the Excel/PDF output takes those model values.
- **Excel explicitness:** Excel heading states the classification at `feasibilityExportService.js:98-100`; rows 12/13 carry resolved eligibility and proposed factors; notes state Regular prohibited and Slum-only allocation for Gunthewari (`:152-177`).
- **PDF explicitness:** PDF section banner uses shared `classificationLabel` (`feasibilityExportService.js:1140-1144`); area rows are also sourced from report model rows (`:1146+`).
- **Verification boundary:** code and test assertions were inspected, but this audit did not query an actual database, execute integration tests, or generate and visually inspect fresh PDF/Excel files. Runtime persistence/export correctness is therefore not asserted as independently confirmed here.

## 11. Single-Plot Compatibility

The active model is one project to one area statement: `project_area_statements.project_id` is `UNIQUE` (`server/db/migrations/028_project_timeline_and_feasibility.sql:155-158`). Floors belong to that statement (`:177-180`), while financial viability is loaded by the same project ID (`server/routes/feasibility.js:93-125`). Active GET, preview, update, calculation and export paths use one `projectId`, one `statement`, its floors, and one financial record.

A repository search across active `client/src` and `server` source (excluding tests, migrations and report JSON) found no references to `project_redevelopment_plots`, `redevelopmentPlots`, `redevelopmentSection`, `evaluateRedevelopmentPlots`, linked-project aggregation or society statements. `server/tests/multiPlotRedevelopment.test.js:35-69` asserts that current report/export generation ignores legacy multi-plot payloads and that redevelopment routes/evaluator are absent. This test was inspected, not run.

**Legacy schema remains:** migration `server/db/migrations/047_redevelopment_plots.sql:1-34` defines `project_redevelopment_plots`, parent project linkage and optional linked project linkage. Migration 048 adds a field to that table. These are retained migration artifacts; no active calculation dependency was found. A source audit cannot establish whether deployed databases have applied these migrations or contain historical child-plot rows. No DB query was attempted.

## 12. Inconsistencies and Missing Logic

1. **Incorrect Gunthewari percentages in Area Statement UI:** `AreaStatementForm.jsx:755-765` says 25% of total for both Regular and Slum. Engine output is Regular `0`, Slum half of road total (`feasibilityEngine.js:238-260`); for 12 m this is `0` + `0.325`, not `0.1625` + `0.1625`. These are explanatory labels, not calculation values.
2. **Misleading adjacent UI hint:** the Regular split input label adds `(25% Elig.)` for Gunthewari (`AreaStatementForm.jsx:545-550`) even though the field is disabled and eligible Regular TDR is zero. This repeats the stale split framing.
3. **Duplicated road-width data:** road TDR maps are separately defined in `client/src/utils/feasibilityCalculations.js:19-25`, `server/services/feasibilityEngine.js:76-90`, and server validation/map constants. Current displayed/used values inspected align, but duplication creates drift risk. No shared generated source was found.
4. **Legacy robustness script has stale expected Gunthewari split:** `server/scripts/test-calculation-robustness.js:240-244` documents a 12 m expected allocation of `0.1625 Regular + 0.1625 Slum`; that expectation contradicts current engine outputs and the Gunthewari persistence regression source. It is a stale script assertion/description and was not run.
5. **Backend classification type is permissive:** `Boolean(is_gunthewari)` (`feasibility.js:443-446`) converts arbitrary truthy/falsy JSON values rather than validating boolean type or enum label. The normal frontend sends a boolean; other callers can send values with surprising truthiness.
6. **No classification-dependent Basic/Paid FSI, ancillary percentages, or direct statutory rate rule found:** these behaviors are absent from current classification branches. Their outputs can still move indirectly from the TDR contribution to built-up area or consumed TDR.
7. **Database and deployment state unknown:** no live schema introspection, saved-record scan, or deployment inspection was done. SQL migration contents alone do not prove the current database state.
8. **Historical specifications/report prose are not current source of truth:** prior docs and reports include older TDR split assumptions. Current UI, API and engine source were treated as authoritative; contradictions in old artifacts were not interpreted as active behavior.

## 13. Test Evidence

Tests were **not run** for this audit. This follows the read-only investigation boundary; no DB connectivity was checked and no normal, test, or production database was selected.

Existing test source inspected:

- `server/tests/gunthewariSlumOnlyPersistence.test.js:49-87` asserts nonzero Regular TDR is rejected, valid Slum-only input is saved/reloaded, effective Regular remains zero, and TDR-linked viability values are calculated. Lines 89-111 assert Excel classification/Regular-zero/Slum factor and valid PDF output. These are test expectations, not results from this audit.
- `server/tests/multiPlotRedevelopment.test.js:35-69` asserts legacy multi-plot payloads do not affect the report, evaluator and routes are absent, and generated PDF/Excel contain only single-project sections. These are test expectations, not results from this audit.
- `server/scripts/test-calculation-robustness.js:240-244` contains an older Gunthewari 12 m expected Regular/Slum split that conflicts with current Slum-only code and should not be read as evidence of current behavior.

Runtime tests requiring database access, actual stored data, or actual generated exports remain unverified in this audit.

## 14. Final Findings and Recommendations

- Current classification choices are exactly Regular Development and Gunthewari, represented internally and in storage as boolean false/true.
- Current implemented class distinction is TDR eligibility; Gunthewari is Slum-only with zero Regular eligibility. Basic FSI, Paid FSI and statutory rate selection are classification-independent.
- TDR-driven area and cost dependencies can influence ancillary totals, development costs and net viability indirectly. The application does not calculate or display a separate classification premium/discount in financial viability.
- Active workflow is single-project/single-area-statement. Multi-plot redevelopment migration artifacts remain in the repository, but current active feasibility handlers and report model do not consume them.
- The most concrete current inconsistency is stale Gunthewari percentage copy in the Area Statement table and Regular split label. The repository also has a stale robustness script example and duplicated road-width maps.
- No code changes or recommendations to alter business rules were made. Suggested follow-up for a later authorized implementation phase would be to correct those explanatory labels, consolidate/guard duplicated map values, and run the existing isolated-database Gunthewari/save-reload/export suites. Those actions are outside this read-only audit.

