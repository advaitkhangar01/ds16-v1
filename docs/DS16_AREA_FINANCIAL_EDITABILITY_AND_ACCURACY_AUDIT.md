# DS16 — Area Statement & Financial Viability Editability and Accuracy Audit

**Date:** 2026-12-08  
**Mode:** Read-only source and fixture audit; no code, data, formulas, migrations, or Git state changed.  
**Evidence boundary:** The repository contains a workbook/report for **Plot 145/146** and prior isolated fixture reports. It does not contain a verified live Plot 146 database record. The exact 532.280 m² values in the request are therefore reconciled as an independent fixture, not asserted to be saved project data. Prior read-only audit reports say Akshay Gulhane was absent from the local database. Interactive UI and live persistence were not exercised during this audit.

## 1. Executive summary

The approved classification master is represented as three classifications × six road-width bands, with the requested 9–12 m Gunthewari factors (1.10 / 0.50 / 0.20 split 0.10 + 0.10). The engine keeps permissible values separate from proposed Premium FSI and TDR consumption; the proposed Basic FSI is fixed to the permissible Basic FSI. Project Plot Area inherits Project Details, while Survey and Site areas are separate inputs.

The most important confirmed UI defect is **duplicate editing surfaces for the same proposed residential/commercial ancillary values** in the Area Statement: Table B and the “Proposed Ancillary Area” table both write the same two database fields. They are one persisted value per category, not separate backend sources, but users can enter the same value twice. Financial Viability has a separate confirmed UI omission: `advocate_fees` is accepted, stored, calculated, and included in Section C/export, but there is no visible editor in `FinancialViabilityForm.jsx`; a saved value can silently affect cost.

The exact fixture independently calculates permissible primary built-up 958.104 m², residential ancillary cap 574.8624 m², and permissible total P-Line 1,532.9664 m². If all eligible premium/TDR is intentionally proposed, the corresponding proposed values match permissible values; that equality alone is not a defect. The supplied workbook artifact has a slightly different plot area (532.2743 m²) and prior generated report shows proposed floor P-Line 1,531.00 m² versus table proposed P-Line 1,532.94 m², a 1.94 m² mismatch. Its lobby total 229.63 / floor P-Line 1,531.00 implies 15.00%, whereas the earlier supplied/reconciled workbook inputs and user-reported 7% are inconsistent; no saved live override is available to classify the 7% definitively.

Several older reports contain findings for prior code revisions. Current source inspection confirms many later fixes are present (Gunthewari regular TDR; distinct proposed ancillary fields; loading model; advocate API mapping), so old “UI locked” or `period_months` parsing findings are not carried forward as current defects without present source evidence. Backend/database round-trip and exact live values remain **unverified here**. No production or project database was queried in this audit.

## 2. Field editability inventory

“Persisted” below means the source contains an API/database path; not a live save/reload observation. Exact API endpoint references are in `server/routes/feasibility.js`; the component/form provides the UI control.

| Module | Field | Current UI control | Current editable? | Expected behaviour / class | Backend editable/persisted? | Finding |
|---|---|---|---|---|---|---|
| Area | Project Plot Area | Area input disabled; Edit in Project workflow | No, in this tab | INHERITED; remain synchronized with Project Details | Yes; `/area` reconciles from `projects.area_sq_ft` | Correct single source; do not independently edit here. |
| Area | City Survey Record Area | Area unit input | Yes | USER EDITABLE; independent | Yes, area statement column | Correctly distinct source. |
| Area | Site Area | Area unit input | Yes | USER EDITABLE; independent | Yes | Correctly distinct source. |
| Area | DP Deductions | Area unit input | Yes | USER EDITABLE | Yes; validated nonnegative | Net plotable derives from applicable Plot Area less deductions. |
| Area | Building Use | Select | Yes | USER EDITABLE | Yes | Use category controls ancillary/use distribution; does not change master factors. |
| Area | Plot Classification | Select | Yes | USER EDITABLE classification selector; resulting factors MASTER READ-ONLY | Yes | Classification change resets proposed consumption per explicit matrix-change handler. Existing user overrides reset on classification/road change. |
| Area | Abutting Road Width/category | Select | Yes | USER EDITABLE input; resolved factors MASTER READ-ONLY | Yes | Category is the master lookup key. Road width in metres/category synchronization should be confirmed where both are present. |
| Area | Basic FSI factor | Display/table | No | MASTER READ-ONLY | Engine-derived from shared master | Correct. |
| Area | Premium FSI factor | Display/table (`N/A` below 9 m) | No | MASTER READ-ONLY | Engine-derived | Correct; N/A distinct from zero for display. |
| Area | Total / Regular / Slum TDR factors | Display/table | No | MASTER READ-ONLY | Engine-derived | Correct; Total TDR is a summary of components and is not added again. |
| Area | Proposed Basic FSI | Display/derived row | No | SYSTEM DERIVED from approved 1.10 factor | Engine | Correctly not an editable override. |
| Area | Proposed Premium FSI consumption | Numeric area/factor input | Yes | USER EDITABLE proposed consumption with eligibility cap | Yes; proposal fields validated by engine/API | Independent of permissible factor; do not auto-fill to cap as a rule. |
| Area | Proposed Regular TDR consumption | Numeric area/factor input | Yes | USER EDITABLE proposed consumption with eligibility cap | Yes | Independent component. |
| Area | Proposed Slum TDR consumption | Numeric area/factor input | Yes | USER EDITABLE proposed consumption with eligibility cap | Yes | Independent component, including Gunthewari. |
| Area | Remaining FSI/TDR eligibility; total proposed primary FSI | Display/calculated | No | SYSTEM DERIVED | Engine | Read-only and computed from proposed vs permissible. |
| Area | Residential proposed ancillary | `AreaUnitInput` in Table B and again in ancillary table | Yes, twice | USER EDITABLE; one authoritative value per use | One field `proposed_residential_ancillary_sqm` persisted | **Confirmed duplicate UI input.** Both controls bind same field; remove one edit surface or make one display-only. |
| Area | Commercial proposed ancillary | `AreaUnitInput` in Table B and again in ancillary table | Yes, twice | USER EDITABLE; one authoritative value per use | One field `proposed_commercial_ancillary_sqm` persisted | **Confirmed duplicate UI input.** Control must remain available for 0% commercial allocation if that rule still applies. |
| Area | Suggested ancillary; maximum cap; remaining balance; validation | Display / status | No | SYSTEM DERIVED | Engine validates category-specific caps | Do not treat suggestions as forced proposals. |
| Area | Ancillary percentages (60%, 80%) | Display/config value | Not user-editable in standard UI | MASTER / configured business rule | Engine defaults/config | Correctly not inferred from proposed values. |
| Area | Proposed total P-Line override | Toggle + numeric input | Yes when override enabled | MANUAL OVERRIDE | Persisted as override field | Separate from floor sum; must reconcile/show difference. |
| Area | Floor name/order/use/type | Generated rows/select where enabled | Floor structure not freely added/deleted; use/type editable by permitted control | USER EDITABLE within managed floor structure | Central floor table plus area floor rows | Floor identities are system-managed; allowed per-floor use edits flow into distributions. |
| Area | Floor height | Numeric input | Yes | USER EDITABLE | Floor row storage | Height is an input; project height/margin is derived. |
| Area | Floor P-Line | Numeric input + auto/equal distribution reset | Yes | USER EDITABLE / MANUAL OVERRIDE | `pline_area_sqm`, override flag | Confirmed intended override path. Parking-only rows rejected/nonzero excluded. |
| Area | Lobby percentage | Numeric input, default fallback 15 | Yes | USER EDITABLE configuration | `lobby_area_pct` | Default 15%; custom value such as 7% must persist and survive reload. |
| Area | Lobby area per floor | Numeric field when override; otherwise calculated display | Yes as override | MANUAL OVERRIDE | Floor lobby + override flag | Preserves explicit override; automatic `pline × percentage` otherwise. |
| Area | Owners' area | Calculated display | No | SYSTEM DERIVED (`max(0, P-Line − Lobby)`) | Engine/floor write | Source currently records owner area zero in report engine while saleable area is P-Line−Lobby; no distinct owners allocation rule is established by this formula. Clarify if owner-space allocation is expected. |
| Area | Units per floor | Numeric input | Yes | USER EDITABLE | `no_of_units` floor field | Must remain synchronized to linked saleable inventory when linked. |
| Area | Saleable area/unit, floor totals, total units, total saleable area | Display/calculated | No (except permitted explicit override fields) | SYSTEM DERIVED | Engine | Parking/terrace/service exclusions apply. |
| Financial | Classification, road width, plot area, FSI/TDR, ancillary, total P-Line overview | Read-only synced strip | No | INHERITED / DISPLAY ONLY | Derived from area data | Correct intent. UI header omits classification/road label per prior source audit; confirm current strip lacks these labels. |
| Financial | Cost A rate and amount | Numeric rate; calculated amount | Rate yes; amount no | USER EDITABLE rate; SYSTEM DERIVED amount | `estimated_cost_a_rate` | ₹15,000/m² default; amount uses effective P-Line. |
| Financial | Cost B rate and amount | Numeric rate; calculated amount | Rate yes; amount no | USER EDITABLE rate; SYSTEM DERIVED amount | `estimated_cost_b_rate` | ₹26,620/m² default. Not construction cost. |
| Financial | RR rate | Numeric input | Yes | USER EDITABLE project-specific | `rr_rate_per_sqm` | Project-specific, not universal statutory rate. |
| Financial | 14 Section A charges: calculated/final/toggle | Calculated value and override inputs where supported | Yes for permitted manual amount/enabled flags | SYSTEM DERIVED + MANUAL OVERRIDE | `statutory_items`, overrides/history | Engine has 14 catalog rows; manual park labour and rainwater rows are inputs. See §6. Live item-by-item persisted values are unavailable. |
| Financial | TDR purchase factor | Numeric percentage | Yes | USER EDITABLE; default 55% if absent | `tdr_purchase_factor` | 65% is a valid saved override only if value/history says so; workbook has 65%, but no live saved source/history supplied. Never reset silently. |
| Financial | TDR cost calculated/final | Display + override affordance | Calculated read-only; final can be overridden | SYSTEM DERIVED / MANUAL OVERRIDE | Cost item override JSON | Basis is proposed consumed TDR × factor × RR. |
| Financial | Section C minor, BPMS, Airport NOC, Fire NOC, Entertainment, extra stamp duty | Numeric inputs | Yes | USER EDITABLE | Financial columns | Individually visible in UI; amount inclusion in C total is engine-calculated. |
| Financial | Consultants' fees | Rate/configuration or calculated display, depending UI | Not a general independent lump sum | SYSTEM DERIVED (2.5% default where configured) | Calculated from construction cost | Included once in Section C. Need preserve configured percentage/custom saved value. |
| Financial | C8 Advocate Fees | No visible input found | **No** | USER EDITABLE | API persists `advocate_fees`; engine includes; exports conditionally show C8 | **Confirmed hidden-cost defect:** nonzero saved value can affect total without visible review/edit. |
| Financial | Plot cost: inclusion, rate, final override | Toggle + rate + override | Yes | USER EDITABLE / MANUAL OVERRIDE | Financial row | Amount = applicable plot area × rate unless overridden/disabled. |
| Financial | Construction rate/cost | Rate input + amount/override | Yes | USER EDITABLE / MANUAL OVERRIDE | Financial row | Civil construction rate is independent of Cost A/B. |
| Financial | Infrastructure rate/cost | Rate input + override | Yes | USER EDITABLE / MANUAL OVERRIDE | `infrastructure_rate_per_sqm`, cost override | Basis is 2 × calculated one-slab P-Line × rate in engine; see §7. |
| Financial | Basement area/rate/cost | Numeric inputs + override | Yes | USER EDITABLE / MANUAL OVERRIDE | Financial row | Quantity/rate independently stored; actual configuration not available. |
| Financial | Rent units/monthly rate/months/cost | Numeric inputs + override | Yes | USER EDITABLE / MANUAL OVERRIDE | rent columns | `period_months` is a descriptive string, separate from numeric `rent_months` in current API. |
| Financial | Stacked parking slots/rate/cost | Numeric inputs + override | Yes | USER EDITABLE / MANUAL OVERRIDE | Financial row | Count × cost/slot; preserve custom values. |
| Financial | Interest amount | Numeric input/override | Yes | USER EDITABLE | `interest_amount` | No universal formula is asserted by the supplied rules. |
| Financial | Unit source floor / unit label / building use | Linked selection or text/select | Yes within flow | INHERITED or USER EDITABLE | Saleable unit row | Floor link should be authoritative when selected. |
| Financial | Carpet/base area and unit count | Numeric inputs; linked floor area is synced/read-only | Yes if manual, no if linked | USER EDITABLE or INHERITED | Saleable unit row | Reported `Synced: 0.000 m²` requires actual linked floor id/data to diagnose; code displays linked `area_for_1_unit_sqm`. |
| Financial | Loading mode, loading percent/fixed amount | Select + numeric input | Yes | USER EDITABLE | `loading_mode`, `loading_pct`, loading sqft | Base area, loading amount and resulting Super Built-up Area must be distinct. |
| Financial | Super Built-up Area | Derived from base + loading; explicit manual field support in legacy fixed zero case | Conditional | SYSTEM DERIVED / MANUAL OVERRIDE | `super_buildup_area_sqft` and loading fields | Equal base area is correct only for zero loading or explicit/manual configuration. |
| Financial | Rate/sq.ft, unit price, unit amount, total receipts | Rate editable; prices/totals calculated | Rate yes; others no | USER EDITABLE rate + SYSTEM DERIVED | Saleable rows | Unit price = super area × rate; total = units × price, with owner units excluded per engine rule. |
| Financial | Total project cost, receipts, profit | Summary | No | SYSTEM DERIVED; DISPLAY ONLY | Engine/export | Profit must equal receipts less total project cost. |

## 3. Master factors versus proposed parameters

`shared/plotClassificationMaster.json` is the source of the 18 approved factor combinations. For Gunthewari 9–12 m it returns Basic 1.10, Premium 0.50, Total TDR 0.20, Regular 0.10, Slum 0.10. Below 9 m, Premium is `null`/N/A and all TDR factors are 0. The Area UI's classification and road selectors are inputs; returned factors are not editable. `feasibilityEngine.js` resolves permissible area by multiplying plotable area by those factors; Total TDR area is calculated as Regular + Slum once.

For 532.280 m² with zero deductions: net plotable = 532.280; Basic permissible = 585.508; Premium permissible = 266.140; Regular TDR = 53.228; Slum TDR = 53.228; total TDR = 106.456; permissible primary built-up = 958.104 m². Proposed Basic is 585.508 by rule. Proposed Premium, Regular and Slum consumption remain separate user values, each bounded by its matching allowance. A full-utilization proposal would yield the above permissible values, but equality must come from user proposal or explicitly documented automatic demand inference, not copying permissible values into the proposal.

## 4. Area Statement findings

### Plot inputs and source selection

The Project Plot Area is inherited from Project Details (`projects.area_sq_ft`, converted to m²). City Survey and Site Area are independent editable values. DP Deductions are separate. The engine's net plotable basis is applicable plot area minus DP deductions. Current source and prior save/reload audit support this architecture. Since the live Plot 146 record cannot be verified, whether its Project Details area equals the requested 532.280 m² remains unverified.

### Proposed consumption, totals, validation

Current `AreaStatementForm.jsx` provides numeric proposed Paid/Premium FSI, Regular TDR and Slum TDR controls. Proposed Basic remains derived. Engine computes remaining allowances and validates category-specific caps. Changing classification/road category invokes a reset of proposed consumption, which is a documented reset path; an ordinary save/reload should retain manual overrides. Live round-trip was not repeated.

### Ancillary duplicate-input analysis

Residential and commercial ancillary values have one authoritative API/database field each (`proposed_residential_ancillary_sqm`, `proposed_commercial_ancillary_sqm`) and separate basis/drift fields. However, the same two fields are editable in two locations in `AreaStatementForm.jsx` (Table B and Proposed Ancillary Area table). This is duplicate UI entry, not duplicate state or duplicate API field. Suggested amounts, maximums, remaining balance and status are calculations and should be displayed, not stored as extra proposed inputs. Engine has per-use cap validation and preserves explicit zero separately from null.

For the exact fixture on pure residential use: permissible residential ancillary = 958.104 × 0.60 = **574.8624 m²**; proposed total P-Line if all eligible primary is consumed and this ancillary is fully proposed = **1,532.9664 m²**. The reported displayed components 574.86 sum to 574.86; a total 574.840 is 0.020 m² lower than that sum and 0.0224 m² below unrounded fixture value. This is too large to be ordinary 2-decimal display rounding alone; absent a raw API payload/snapshot it is a confirmed inconsistency in the reported values, but its originating layer is unverified.

## 5. Floor P-Line, lobby and floor reconciliation

The floor table provides floor height, P-Line area, unit count and lobby override controls; P-Line may use the automatic distribution and manual override path. Lobby defaults to 15% of each applicable floor's P-Line, with manual per-floor lobby overrides preserved; lobby percentage itself is configurable. Saleable built-up area/unit derives from P-Line minus lobby. Parking-only floors and terrace/service levels are excluded under current engine rules.

Prior report for the supplied workbook fixture records floor P-Line total **1,531.00 m²**, lobby **229.63 m²**, 22 units. 229.63 / 1,531 = **15.0007%**, consistent with 15% after rounding. Thus the 7% report cannot describe this generated output (7% would be 107.17 m² lobby on 1,531 m²). It may be a separate live/manual state or older UI screenshot; classify as **unverified source mismatch**, not an error or valid saved override until the actual field and override flag are read. The supplied workbook area sheet floor total 1,530.9981 rounds to 1,531.00. Against its reported Table 1 proposed total 1,532.94, the shortfall is **1.94 m²** (exact prior reconciliation lists 1.9519 m²), exceeding the documented 0.05 m² balance tolerance. This is a **confirmed fixture reconciliation defect/source mismatch** in that output; not evidence of current live Plot 146 data.

The exact request fixture's full-utilization P-Line is 1,532.9664 m², while the workbook artifact's source plot area is 532.2743 m² and its generated output is based on 1,532.94 m². These are different bases and must not be conflated.

## 6. Financial Viability, charges and hidden inputs

### Area Overview strip

The strip is intended to display inherited permissible/proposed metrics. The separate values will coincide in a full-utilization proposal. Existing workbook/report values may also have been auto-proposed through demand inference when a manual proposed P-Line exceeds Basic FSI. Inspect the raw proposed factor fields and override flags to distinguish intentional full take-up from copied values. Prior source audit observed the current overview header omits classification and road-width labels; those are important context and should be displayed, though the inherited values remain read-only.

### Cost norms, Section A and Section B

Cost A and B defaults are ₹15,000/m² and ₹26,620/m²; they supply configured statutory bases and are not interchangeable with civil construction rate. RR is a project value. Engine catalog has 14 statutory items: Plan Registration, Security Deposit, Stacking Charges, Ancillary Area Charges, Sewer Connection, Development Charges, Premium FSI, Tree Plantation, Heritage Fund, Labour Welfare Cess, TDR Loading Charges, Amalgamation, Labour Welfare Parking and Rain Water Harvesting. Formula rows/toggles and override values flow through the statutory-item store and totals; individual live row values, caps as configured in current project, and override history were unavailable. Static formula/rule evidence is in `server/services/feasibilityEngine.js` around lines 1511–1658 and prior master rules audit.

TDR purchase amount is consumed Regular + Slum TDR × purchase factor × RR rate. Default 55% applies only when no configured value exists. The source workbook explicitly maps TDR purchase factor 0.65 in `FINANCIAL VIABILITY!F28`; this is a valid workbook-specific override, not proof that a live DS16 record saved 65%. The current saved value and override history cannot be established without a live record/API snapshot; do not reset it.

### Section C / additional expense visibility

The UI exposes Minor Expenses, BPMS, Airport NOC, Fire NOC, Entertainment and Extra Stamp Duty; Consultants' Fees are configured/calculated. C8 Advocate Fees is absent from UI, while API accepts and saves it and engine adds it to C and total cost; report model/export conditionally includes it. This is a **confirmed high-severity reviewability defect** if nonzero. Every included amount must have a visible input or documented generated basis. No duplication is indicated for Consultants' Fees: engine includes it once inside Section C, then Section C once in project cost.

## 7. Development cost, infrastructure, inventory and profit

Infrastructure is `2 × singleSlabPlineSqm × configured rate`. The current engine derives `singleSlabPlineSqm` as proposed floor P-Line total divided by count of applicable habitable floors. Therefore 255.49 m² cannot be presumed an actual single-floor value: it may be an average. The prior generated Plot 145/146 report instead states **2 × 255.17 m² × ₹21,527.82 = ₹1,09,86,366**; 255.17 is the derived basis recorded for that older output. To reproduce a displayed 255.49 exactly, require same-snapshot floor total and eligible-floor count; no evidence currently proves it. Engine's calculation basis is verified; the value for user's reported project state is **unverified**.

Receipts UI offers a linked Area Statement floor or manual area, count, loading mode (fixed sqft/percentage), loading value, rate per sqft. API derives super built-up = base + loading and persists those components. If the supplied output shows Area equal to Super Built-up Area, that is expected only when loading is explicitly zero (or when explicit manual super area equals base); prior workbook mapping indicates +25% loading for six residential types, so equality in that workbook's live UI would indicate a source/mapping mismatch. Current per-row configuration is unavailable. `Synced: 0.000 m²` with nonzero Area Statement units is not explained by engine math alone: linked source floor/ID or derived per-unit floor area is likely missing/stale in that inventory row. Confirm by reading linked `source_floor_id`, floor `area_for_1_unit_raw`, unit count and returned API payload. Do not diagnose as calculation defect from the label alone.

For any verified snapshot, receipts should use each row's derived super area × rate × saleable units, and profit = total receipts − total project cost. Project cost sums Section A + TDR + C + construction + basement + rent + stacked parking + plot + infrastructure + interest, respecting toggles and explicit cost overrides. The exact fixture does not specify RR rate, construction/infrastructure rates, expense values, unit inventory, loading configuration, overrides or statutory inputs; numeric costs, receipts and profit therefore cannot be independently reconciled from the supplied exact fixture. Project-specific workbook values must not be generalized as defaults.

## 8. Supplied project evidence and discrepancy classification

| Discrepancy | Finding | Classification / limit |
|---|---|---|
| Proposed equals permissible | Can be legitimate full use; engine keeps proposed factors independent and permits demand-driven inference only in documented P-Line override flow. | **Not a defect by itself**; check stored proposed fields and override path. |
| Ancillary shown twice | Same two proposed fields editable in two Area Statement locations. | **Confirmed duplicate UI input**, one backend source per category. |
| Area = Super Built-up Area | Zero loading yields equality; workbook mapping says +25% for its units. | **Unverified mismatch** until exact source row/config is read. |
| Financial synced area = 0 | UI displays linked floor area field; requires valid source floor and per-unit floor area. | **Unverified linkage/source-data defect**. |
| PDF C8 Advocate Fees but no UI input | API/database and engine support the field; no Financial UI control found. | **Confirmed hidden/non-editable persisted input**. |
| Lobby 7% vs agreed default 15% | Default in engine/UI fallback is 15%; manual percentage and floor overrides are allowed. Old output's 229.63/1531 implies 15%. | **Unverified separate-state/source mismatch**; 7% could be saved override, not intrinsically error. |
| Ancillary total 574.840 vs components 574.86 | Difference 0.020 m²; differs from fixture exact 574.8624 by 0.0224. | **Confirmed reported aggregation inconsistency**, cause requires raw snapshot. |
| Floor P-Line sum vs reported total | Supplied generated report/table records 1,531.00 vs 1,532.94/1,532.95; ~1.94–1.95 m². | **Confirmed fixture mismatch**, exceeds 0.05 m² tolerance. |
| TDR factor 65% vs 55% default | Workbook stores/maps 65%; configured value is override; 55% is absence default. | **Valid workbook-specific override; live save/history unverified**. |
| Infrastructure 255.49 m² basis | Engine basis is mean P-Line per applicable habitable floor. Prior output has 255.17, not 255.49. | **Unverified current state; do not treat as literal floor**. |
| Hidden/non-editable financial input | C8 Advocate Fees affects engine/export but lacks UI control. Other rates and costs generally visible; cost totals derived. | **Confirmed defect** for C8. |
| Displayed but not persisted | Source shows persistence for inspected core fields; no current live save/reload attempted. | **Unverified**, not a pass claim. |

## 9. Independent numerical reconciliation (exact requested fixture)

Unrounded computations using the supplied values and independently applied multiplication/addition:

| Quantity | Calculation | Exact m² / factor |
|---|---|---:|
| Net plotable | 532.280 − 0 | 532.280 m² |
| Basic FSI permissible | 532.280 × 1.10 | 585.508 m² |
| Premium FSI permissible | 532.280 × 0.50 | 266.140 m² |
| Regular TDR permissible | 532.280 × 0.10 | 53.228 m² |
| Slum TDR permissible | 532.280 × 0.10 | 53.228 m² |
| Total TDR permissible | 53.228 + 53.228 (not added again) | 106.456 m² |
| Total primary permissible | 585.508 + 266.140 + 106.456 | 958.104 m² |
| Residential ancillary max | 958.104 × 0.60 | 574.8624 m² |
| Permissible total P-Line | 958.104 + 574.8624 | 1,532.9664 m² |
| Proposed at *explicit full utilization* | Basic 585.508 + premium 266.140 + regular 53.228 + slum 53.228 | 958.104 m² primary |
| Proposed ancillary at *explicit cap* | 958.104 × 0.60 | 574.8624 m² |
| Proposed P-Line at *explicit full utilization/cap* | 958.104 + 574.8624 | 1,532.9664 m² |

Rounded display: primary component areas 585.51, 266.14, 53.23, 53.23 (sum of rounded values 958.11; unrounded total rounds to 958.10). Ancillary displays 574.86; P-Line rounds 1,532.97. Totals must use unrounded values before final display rounding. No floor distribution or financial total can be established from plot area alone: the fixture lacks floor count/areas, floor uses, proposed inputs, lobby overrides, financial rates, statutory configs, costs, saleable units and loading settings.

## 10. Backend, persistence and export trace

Source trace: Area UI (`AreaStatementForm.jsx`, `AreaFeasibilityTab.jsx`) → `/feasibility/area` and floor batch routes → validation and persistence in `server/routes/feasibility.js` → `calculateAreaMetrics` / `calculateFinancialMetrics` (`server/services/feasibilityEngine.js`) → API snapshot/live state → common report model (`feasibilityReportModel.js`) → PDF/Excel (`feasibilityExportService.js`). The calculation engine is the intended authority. Area state includes one proposed field per ancillary category plus basis drift fields; floors store P-Line/lobby override flags and counts. Financial state stores editable rates, items, units and override JSON/history. PDF/Excel use the shared report model in current architecture.

Evidence does not include a verified current DB snapshot for Plot 146, this audit's live endpoint response, or same-version export. Therefore no claim is made that every exact user's displayed value was saved, survived reload, or matches its PDF/Excel. Existing prior reports support a tested save/reload path but also document historical snapshot/version caveats. The required live proof (same record/version: GET → payload → DB row → recalculation → GET → PDF/Excel) remains outstanding. No database connection was attempted to honor read-only/production restrictions.

## 11. PDF/Excel comparison

The repository's 2026-12-04 generated PDF reconciliation uses an isolated fixture from the workbook artifact and reports matching export totals for that fixture; it is not the exact 532.280 m² input fixture and not a verified saved Plot 146 record. The workbook contains Plot 145/146 identity, plot area 532.2743 m², TDR purchase 65%, unit loading +25%, and historical workbook formulas/overrides (including broken `#REF!` cells in unrelated sheets). Prior PDF/Excel comparison notes explain differences in statutory caps, manually zeroed Plan Registration, parking labour, and infrastructure basis. These are source workbook differences, not universal rules. This audit did not modify/open-save either artifact and cannot reconcile the reported current UI screenshot with those older exports without matching snapshot IDs.

## 12. Prioritized defects and corrections

| Priority / severity | File and function / location | Current behaviour | Expected behaviour | Evidence | Status |
|---|---|---|---|---|---|
| P1 / High | `client/src/components/projects/feasibility/FinancialViabilityForm.jsx`, Section C around line 607; contrast `server/routes/feasibility.js` around 1432, 1483, 1507 and engine around 1723 | `advocate_fees` is accepted, persisted, included in expense/profit, and exported, but no visible UI editor. Hidden nonzero amount can change cost. | Add visible editable C8 field with saved/calculated value and include in sum; support clear/zero and reload. | Current UI field search found no advocate control; API and engine support confirmed. | **Confirmed defect**. |
| P1 / Medium | `client/src/components/projects/feasibility/AreaStatementForm.jsx`, Table B around 784/858 and ancillary table around 1043–1077 | Residential and commercial proposed ancillary each have two editable controls for the same field. | One authoritative editable control per use; second location should derive/display. | Same state keys and update payload in both locations. | **Confirmed defect**. |
| P1 / Medium | `client/src/components/projects/feasibility/AreaStatementForm.jsx`, floor table around 1187–1420; engine 1282–1308 | Supplied fixture report states floor sum 1,531.00 and table total 1,532.94/95. | Surface and resolve floor-to-total delta; require ≤0.05 m² or explicit override/reconciliation status. | 1.94–1.95 m² discrepancy in prior generated workbook fixture report. | **Confirmed fixture defect**, current live state unverified. |
| P2 / Medium | `client/src/components/projects/feasibility/FinancialViabilityForm.jsx`, receipt table around 1080–1270; route `parseSalableUnit` around 1607–1651 | Displayed base Area and Super Built-up may match; linked floor display can read 0.000 when source linkage/area is absent. | Explicitly show base, loading mode/value, super area and linked source; warn when linked floor area is zero. | Workbook +25% loading conflicts with equality; reported 0 sync lacks linked row evidence. | Equality/sync issue needs exact snapshot confirmation. |
| P2 / Medium | `FinancialViabilityForm.jsx` Area Overview strip around 250–312 | Prior source inspection found classification and road category not labeled in the strip. | Show inherited classification and road width alongside synced metrics. | Prior master audit records omitted labels. | **Confirmed display gap** by source audit; low impact. |
| P2 / Medium | `FinancialViabilityForm.jsx` statutory controls and API; audit values unavailable | User requested row-by-row cap/rate/override/persistence verification, but current Plot 146 statutory config/history is absent. | Provide/inspect same-snapshot catalog, inputs, overrides and final amounts for all 14 rows. | No current DB or live payload provided/queried. | **Unverified**, requires project snapshot; not code defect established. |
| P2 / Medium | Project record / snapshot source | Reported 7% lobby, 574.840 ancillary, 255.49 infrastructure and 65% TDR have no same-snapshot provenance here. | Store/display source and override metadata; compare display against raw values and calculation snapshot. | Supplied artifact/report differs (15% implied, 255.17, 65% workbook override). | **Unverified provenance**, do not reset or “correct” blindly. |

### Recommended corrections

1. Remove duplicate ancillary edit controls while retaining derived read-only summary and per-use validation.
2. Expose Advocate Fees as a Section C editor (including its existing saved value) so all total-affecting expenses can be reviewed and edited.
3. Add an explicit floor sum vs proposed P-Line balance/status beside both values; preserve permitted manual total override semantics.
4. Make receipt rows show base area, loading method/value, and Super Built-up Area separately; make a linked zero-area condition visible.
5. Add classification and road width to Financial Overview.
6. For a definitive project-specific reconciliation, read one immutable snapshot and matching API/database/export versions read-only. Preserve custom 65% TDR or 7% lobby values unless their saved provenance shows they were unintended. No correction or formula change is performed by this audit.

## 13. Primary source references

- `shared/plotClassificationMaster.json` — 18 classification/road factors.
- `client/src/components/projects/feasibility/AreaStatementForm.jsx` — plot controls, factor/proposal rows, ancillary duplicate fields, floor P-Line/lobby table.
- `client/src/components/projects/feasibility/AreaFeasibilityTab.jsx` — state assembly and save orchestration.
- `client/src/components/projects/feasibility/FinancialViabilityForm.jsx` — overview, cost norms, Sections A–C, TDR, development costs, inventory and receipts.
- `client/src/utils/feasibilityCalculations.js` — units/formatting.
- `server/routes/feasibility.js` — read/write validation, area/floor persistence, financial updates, inventory loading and unit persistence.
- `server/services/feasibilityEngine.js` — authoritative area and financial calculations.
- `server/services/feasibilityReportModel.js`, `server/services/feasibilityExportService.js` — PDF/Excel report values.
- `docs/DS16_AREA_FINANCIAL_VIABILITY_MASTER_RULES_AUDIT.md` and `docs/feasibility-rebuild/73_excel_to_ds16_complete_calculation_reconciliation.md`, `75_pdf_generation_and_excel_reconciliation.md` — prior evidence; these use older fixture snapshots and are not current live-project proof.
