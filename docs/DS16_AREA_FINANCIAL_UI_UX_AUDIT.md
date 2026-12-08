# DS16 — Area Statement & Financial Viability UI/UX Audit

**Audit date:** 2026-12-08  
**Scope:** Project Details → Area Statement → Financial Viability → Save → PDF/Excel  
**Method:** Read-only static source inspection of the current React forms, orchestration, input components, calculation result bindings, save/export workflow and responsive class structure. No code, database, business rule or master table was changed.  
**Interactive status:** Browser/desktop, live database, screenshot, keyboard, screen-reader and viewport testing were **NOT TESTED**. The local isolated test database was unavailable in the preceding targeted correction work; this audit did not query project/production data. Findings below distinguish source-confirmed UI behaviour from runtime-dependent observations.

## 1. Executive summary

The current experience is a two-tab feasibility workspace embedded in the Project Details page. The first tab combines plot inputs, master and proposed FSI/TDR values, two area statement tables, a dedicated ancillary editor and the floor-wise P-Line table. The second tab presents the Area Overview, cost norms, statutory charges, TDR, additional expenses, development costs, inventory and project viability. A shared top bar exposes save status, unit switching and PDF/Excel export.

The forms already preserve important business distinctions: inherited plot area, independent survey/site measurements, read-only master metrics, separate permissible and proposed rows, manual override controls, live preview status, explicit save status, and floor/P-Line reconciliation. Two recent corrections are present in current source: ancillary values now have one editor per use (Table B mirrors them read-only), and Advocate Fees is visible in Section C. The floor table also reports project P-Line versus applicable floor sum using the existing tolerance. Classification and road-width context is displayed from backend metrics.

The strongest remaining UX concerns are dense, long, spreadsheet-width tables; field accessibility names are not consistently programmatically associated with labels; many smaller inputs have no inline error presentation; and important calculated distinctions are not always visible in the table where users review the total. Examples include loading method/value missing from the receipt table, no per-floor lobby percentage column, and the proposed factor card showing suggested/effective factors and remaining factors but leaving area amounts to a separate table. The application uses contained horizontal scrolling for wide tables, but whether the overall page fits mobile/tablet has not been established.

### Current status of the 18 requested problem checks

| Check | Audit result | Classification |
|---|---|---|
| Duplicate ancillary inputs | Only the dedicated ancillary table edits each value; Table B is read-only and mirrors the saved/effective number. | **Resolved UI issue** (`AreaStatementForm.jsx:780–819`, `941–1095`). |
| Proposed values matching permissible | Separate master/permissible and proposed controls are rendered. Equal values may be legitimate full utilization or existing calculated suggestion; the UI alone cannot establish the saved proposal's provenance. | **Not a confirmed defect; data-state dependent.** |
| Master values appear editable | Master factors display as text; proposed factors use numeric inputs. | **Correct separation.** |
| Proposed values appear read-only | Proposed Paid FSI and Regular/Slum TDR use input components enabled for editors; disabled for users without edit rights. | **Correct for authorized editors; disabled state is read-only.** |
| Advocate Fees | C8 input is present, uses the existing financial field and appears in Section C. | **Resolved UI issue** (`FinancialViabilityForm.jsx:681–700`). |
| Classification and road width context | Present in Area Overview chip and outer context strip, from calculation metrics/statement data. | **Present; building use is in the outer context strip, not inside the overview table.** |
| Base Area equals Super Built-up Area | The receipt table shows both, while the add/edit form supports fixed/percentage loading and previews Super Built-up. Table omits the loading method and amount. | **Cannot infer a defect from equality alone; project configuration unavailable.** |
| Linked floor area shows 0.000 m² | UI renders linked floor and area when the evaluation marks a row floor-linked. | **Runtime/source row dependent; NOT TESTED against saved project.** |
| Lobby default vs saved override | Global lobby percentage defaults to 15 and is editable; per-floor lobby override and reset controls exist. | **UI supports both; actual 7% saved state unverified.** |
| TDR purchase default vs saved override | Control displays configured percentage and explanatory “Default: 55%” basis. | **Custom value can be entered; no explicit “saved override” status for a non-55% value.** |
| Hidden financial expenses | Advocate Fees is now visible; statutory rows are presented in the Section A table; calculated costs are summarized in their sections. | **No confirmed hidden input found in inspected forms; completeness of live configured rows unverified.** |
| Floor P-Line reconciliation | Table shows project target, applicable floor sum, difference and ≤0.05 m² status. | **Present in source; visual/runtime interaction NOT TESTED.** |
| Excessive vertical spacing | Many vertically stacked cards and tables; actual scroll length not measured. | **Likely usability cost; needs viewport measurement.** |
| Alignment and numeric readability | Tabular figures are right-aligned and monospace; several labels/notes are 9–11 px. | **Mixed: numerically aligned, but small text density needs visual review.** |
| Repeated/confusing totals | Totals repeat across overview, proposed table, floor table, Section summaries and final viability. Some repetition supports reconciliation but hierarchy is not always explicit. | **Medium information-hierarchy issue.** |
| Override indicators | Several cost overrides have explicit Override/Overridden/Basis Drift controls; floor P-Line/lobby overrides use amber styling and reset icons. TDR purchase factor and some direct editable rates have no explicit saved-override badge. | **Inconsistent override language.** |
| Inherited-value source | Plot Area carries “Inherited from Project” and Edit in Project. Other fields have source/basis notes in some but not all locations. | **Plot Area clear; basis/source metadata inconsistent elsewhere.** |
| Mobile overflow | Wide tables are in `overflow-x-auto` wrappers; viewport behavior was not rendered. | **NOT TESTED.** |

## 2. Current UI architecture and workflow

### Architecture

| Component | Responsibility | Evidence |
|---|---|---|
| `client/src/pages/ProjectDetail.jsx` | Project Details tabs, including the Feasibility entry for privileged roles; project-level Plot Area edit modal. | Project tab state at `:61–73`, feasibility mount at `:666`, project Plot Area editor at `:698–762`. |
| `client/src/components/projects/feasibility/AreaFeasibilityTab.jsx` | Fetches feasibility payload, owns area/financial draft state, previews and validates changes, saves in sequence, handles overrides, exports, and switches between inner tabs. | Component at `:170`; tab switch `:241`; save `:420`; export `:750`; toolbar and forms `:811–964`. |
| `AreaStatementForm.jsx` | Plot information, classification, FSI/TDR master and proposed values, permissible/proposed summaries, ancillary editor and floor P-Line table. | Component `:169`; inputs start `:246`; master/proposed factor panels `:437`; area tables `:561`, `:689`; floor table `:1107`. |
| `FinancialViabilityForm.jsx` | Synced area overview, editable project financial parameters, statutory charges, overrides, costs, salable inventory and profit summary. | Component `:120`; sections begin `:250`, `:322`, `:397`, `:544`, `:706`, `:1012`, `:1346`. |
| `client/src/utils/feasibilityCalculations.js` | Shared formatting and conversion helpers; Area Statement also imports the shared classification master for fallback display. | Imports at `AreaStatementForm.jsx:13–24`; primary metrics rendered from backend `areaMetrics`. |

### Workflow

1. Open Project Details → Feasibility (privileged access only).
2. Choose **Area Statement** or **Financial Viability** via query-backed inner tabs.
3. Change values; backend preview results appear with a “Calculating…” state. A persistent top toolbar shows **Unsaved changes** or **Synced**.
4. Use **Save Changes** for a full save. The save handler persists area, optional floor batch, financial values, and changed statutory rows sequentially (`AreaFeasibilityTab.jsx:420–517`).
5. Export PDF or Excel. If the form is dirty, export first attempts to save and blocks export when validation/save fails (`:750–799`).

Tab switching itself preserves parent-owned draft state and updates the URL subtab; it does not ask for confirmation. No `beforeunload` handler or explicit confirmation before leaving Project Details was found. Whether project-level routing prompts on unsaved changes was not interactively tested.

**Hierarchy assessment:** The two-tab split is understandable and not over-nested. Area Statement is long and combines four conceptual stages; Financial Viability is a long scroll with dense tables. There are no section anchors, completion states or “next step” actions between Area Statement and Financial Viability. A lightweight in-page section index would help more than additional tabs.

## 3. Field inventory and editability language

The form uses `canEdit` to disable controls for read-only users. Distinct visual treatments exist, but they are not applied uniformly: input fields are white while editable and grey when disabled; derived values are often plain text; manual override values sometimes use amber; labels and unit suffixes vary by section.

| Area | Current fields and behaviour | UX assessment |
|---|---|---|
| Project/plot inputs | Project Plot Area is disabled, tagged “Inherited from Project”, with **Edit in Project** action. City Survey, Site and DP Deductions are independent area inputs. | Good source distinction. Field names could be made more consistent (“Site Measurement Area”, “Proposed DP Deductions”). Net plotable is shown in master summary rather than immediately beside the deduction input. |
| Classification | Building Use, Plot Classification, Abutting Road Width selects; mixed use exposes Residential and Commercial allocation percentages. | Controls are compact and readable. “Master Table Factors” names the source; selected class/road appears above factors. The change note says changing selection resets proposed FSI/TDR, but that destructive reset is not confirmed with the user inline before the action. |
| Master FSI/TDR | Basic/Premium/Total TDR/Regular/Slum factors are text values with permissible area summaries. Below 9 m Premium displays N/A via current metrics. | Correctly non-editable. Factor and area are separated visually, but row-by-row association can be difficult on a narrow screen. |
| Proposed utilization | Proposed Premium FSI, Regular TDR, Slum TDR are numeric controls; suggested/effective factor labels, remaining eligible factors and reset action are present. Proposed Basic is derived. | Good master/proposed distinction. The proposed input card does not show proposed m² and permissible m² beside each field; users must cross-reference the permissible table and Table B. The regular/slum labels abbreviate “Prop.” inconsistently. |
| Ancillary | One editable Residential and Commercial value each in Proposed Ancillary table; suggested, max, balance and status shown. Table B repeats values read-only. | Duplicate entry defect is corrected. Mixed-use allocation and per-category cap are supported. The proposed table header states editable, and “see below” identifies mirrored Table B values. Small-font statuses and below-fold separation still require review. |
| Floor table | Floor, Height, P-Line, Lobby Area, Unit count, Saleable Area/unit; global lobby % control; manual P-Line/lobby override via amber input and reset icon. Parking/nonhabitable rows show zero/dash and muted background. | Core data is present; requested Lobby % column is global, not per floor. “Saleable Area/Unit” is an average-derived value, not a floor total; the footer explains weighted average but a floor row may be read as per-floor total. Override amber styling lacks a consistent text badge for P-Line, while lobby has drift indicator only when applicable. |
| Financial overview | Permissible and Proposed rows for plot area, Basic/Paid FSI, TDR, primary built-up, ancillary and total P-Line. Classification and road chip is shown above. | Strong summary. Building Use is only in the adjacent toolbar context chip. “Factors” row mixes factors and area values; Paid FSI/TDR figures there are proposed values and would benefit from clearer column/context labeling. No direct **Edit Area Statement** link from this tab. |
| Cost norms | Cost A/B rates, RR rate, calculated Cost A/B amounts, basis copy and ₹/m² units. | Cost A/B are distinguished from construction cost by section ordering; default-rate copy may not distinguish a stored custom rate from a default. No saved-custom badge beside these rates. |
| Statutory charges | Enabled checkbox, row number/name, RR % or manual input, calculated amount, final amount, override action. Basis note appears for selected charge types. Total A in section header. | Spreadsheet logic is available. Seven-column table is very wide; “Inc” and “RR % / Input” abbreviations are terse; rate/cap/basis is not shown consistently in each row. No sticky header; internal horizontal scroll on narrow view. |
| TDR cost | Consumed total/reg/slum area; purchase factor input; calculated and final costs; amount override control. | Good calculation transparency. Default copy says 55%, but no explicit saved-override badge/history/source when the displayed input is e.g. 65%; custom factor can be mistaken for a default. |
| Additional expenses | Minor, BPMS, Airport NOC, Fire NOC, Entertainment, Consultants, Extra Stamp Duty, Advocate Fees; visible Section C total. | All named current expense categories are visible. Consultants amount is generated with override affordance. C8 is now editable. Numbered rows omit a “C” prefix in most visible labels, whereas exports use C1–C8. The C8 control uses a sibling text span, not an associated label. |
| Development costs | Plot inclusion toggle and rate/amount; construction rate/cost; infrastructure; interest; basement; rent; stacked parking. Override controls for calculated cost items. | Basis/rates are present, but row density and small inline fields make scanning difficult. Some component labels are Section letters and some use full names; rent inputs are compressed into several unlabeled numeric boxes with “ten. × ₹ × mo” fragments. |
| Inventory | Unit name, floor link, use, base/carpet area, loading mode/value, computed super area preview, unit count, owner count, rate/sq.ft; table shows area, Super Built-up, units, rate, unit price and amount. | Add/edit drawer exposes loading and preview. Summary table hides loading method/value, so users cannot explain base-to-super difference without opening edit. Table headings use abbreviated “Sq fts”, “Super B/Up Area”; horizontal scroll required at narrow widths. |
| Project viability | Project Cost, Total Receipts, Profit. | Compact and aligned. Summary is separated from detailed Sections A–H by a long scroll; there is no pinned or jump-back breakdown control. |

## 4. Visual hierarchy, input grouping and consistency

### Strengths

- Light neutral palette with dark section headers, blue inherited indicators, amber overrides, green totals and red errors.
- Right-aligned monospace area/currency figures and table headers make comparison possible.
- White editable fields, disabled grey backgrounds and plain-text derived values provide a basic visual language.
- “Inherited from Project”, “Master Table Factors”, “Suggested / Effective”, “Override Active”, “Basis Drift”, “Reset to Calculated”, `Calculated`, `Final Cost`, and top-level dirty/synced badges communicate some field provenance.
- Save/export toolbar wraps at narrow widths; major tables use contained horizontal scrolling rather than requiring the whole document to widen.

### Inconsistencies

- Geometry uses `rounded-xl`, `rounded-lg`, and card shadows across many sections, despite the requested sharper rectangular enterprise style. This is a preference mismatch, low priority, rather than a functional defect.
- Labels are often 9–11 px and secondary calculation notes 10 px. Dense tables compound small type, particularly statutory rows and floor summaries.
- “Proposed”, “Prop.”, “Effective”, “Suggested”, “Edited”, “Override Active” and amber field treatment are not consistent across all input families.
- Some totals are repeated intentionally (overview vs detail vs final summary), but no repeated-value label tells users which is the compact snapshot and which is the reconciled detail.
- Cost/input fields sometimes show unit suffixes adjacent to the field; elsewhere the unit only appears in the column header or a note. The unit switch applies to area inputs but receipts are sqft-based, which is appropriate but should be stated near the inventory table.

## 5. Validation and calculation feedback

`AreaFeasibilityTab.jsx` contains client-side draft checks for plot/deductions, mixed-use/floor/lobby consistency and displays a global validation banner. Area input components reject negative entries and show toast messages for certain validation failures; Financial `NumInput` uses `min=0`, ignores invalid negative input while typing, and has no inline invalid state. Backend preview/save supplies authoritative metrics, and the toolbar shows “Calculating…” while preview is pending. The area and financial forms therefore have immediate calculation feedback when the API is available.

| Finding | Component/path | Current behaviour | Recommended behaviour | Priority |
|---|---|---|---|---|
| Error is not consistently attached to its field | `AreaStatementForm.jsx:31–160`; `FinancialViabilityForm.jsx:22–70`; `AreaFeasibilityTab.jsx:931–935` | Numeric controls may reject silently while typing; some errors appear as toast/global banner rather than adjacent to the field. | Set `aria-invalid`, inline message and focus first invalid input on save; keep top summary linking to affected controls. | **High** |
| No saved timestamp | `AreaFeasibilityTab.jsx:855–865`, toolbar status | Shows Unsaved changes or Synced only. | Add “Saved at …” after successful save and distinguish calculating from saving. | **Low** |
| No explicit discard confirmation on route leave | `AreaFeasibilityTab.jsx:241–247`, dirty status `:861` | Inner tab preserves draft; route-away prompt was not found in this module. | Add a route/unload guard for unsaved changes; do not prompt on inner-tab navigation because state is retained. | **Medium** |
| Classification/road change resets proposed consumption | `AreaStatementForm.jsx:194–220` | Informational text mentions reset; change callback clears proposed overrides. | Explain the values that will reset and ask for confirmation if saved/manual proposals exist. | **High** |
| Cap/eligibility feedback is split | `AreaStatementForm.jsx:437–555`, `:941–1095` | Master permissible area, proposed factors, remaining factors, and proposed ancillary caps are in separate panels/tables. | Keep proposed factor, permissible factor/area, proposed m², remaining amount and validation status in one compact row/group. | **Medium** |

## 6. Financial tables, override clarity and traceability

### Statutory charges

The current Section A table exposes the configured rows and supports enabled toggles, percentage/rate/manual inputs, calculated and final amounts, and override actions (`FinancialViabilityForm.jsx:397–540`). The calculation basis is only shown inline for selected charge types; rates and caps are not uniformly visible. At desktop the wide table can remain legible; at smaller widths it depends on `overflow-x-auto` and requires horizontal scroll. The exact current configured row count and which rows are manual/disabled were not inspected against a saved project.

**Recommendation:** Keep the financial precision but group the columns as input/basis → calculated → final; expose a row’s rate and cap under the charge name or in a details disclosure; give each toggle a full accessible label; preserve table headers while scrolling where feasible.

### Overrides and defaults

The shared `OverrideControl` distinguishes calculated/overridden/basis drift and supports reset for cost items (`FinancialViabilityForm.jsx:87–113`). Floor values use amber styles and reset icons. Proposed ancillary has override badges and reset buttons. However, editable financial rates (RR, Cost A/B, infrastructure and construction rates) and TDR factor do not all have a separate “saved custom value” status. TDR currently says “Default: 55%” even when displaying a configured factor; this is informational but can leave users uncertain whether their shown value is default or saved override.

**Recommendation:** Show a small source badge next to each financial value: `Default`, `Saved`, `Calculated`, or `Override`; only show Reset where supported. Do not infer/reset custom values.

### Additional expenses and totals

Section C shows the known expense lines including Advocate Fees and Consultants’ calculated amount/override. Section total is prominent. The project summary computes Total Project Cost, Total Receipts and Project Profit. From UI source inspection, the totals are fed by `financialMetrics`; a live current project breakdown or PDF/Excel value comparison was not run. For an architect reviewing why profit changed, the final summary needs a “View cost breakdown” jump link to Section C and development cost rows.

## 7. Saleable inventory usability

The drawer supports selecting a floor, inheriting linked area/unit count, manual carpet area, percentage or fixed sqft loading, and price rate. A calculated Super Built-up preview updates in the drawer. Once saved, the table shows Area, Super Built-up, unit count, rate, unit price and amount, plus linked floor name/area when linked.

UX gaps:

- Loading mode and loading amount/percentage disappear from the inventory summary table. When Area and Super Built-up are equal, the UI does not show whether zero loading is selected or data is missing without opening Edit.
- The table uses only sqft labels, while the rest of the Area Statement offers a unit switch. This may be correct business behavior, but it should clearly label base area as carpet area and keep the receipt basis explicit.
- Linked area currently appears as “Synced: … (m²)” in the unit-name cell. A zero source is not explained there; if the floor link is invalid or its source has no units, show a “link unavailable” warning instead of a plausible `0.000` value.
- Rows are wide and table scrolls horizontally on narrow screens; no stacked/mobile row representation exists in current source.

## 8. Responsive layout and accessibility

### Responsive source evidence

- Plot inputs use 1/2/4-column breakpoints (`AreaStatementForm.jsx:256`, `:317`); FSI panels use 1/2 columns and mixed allocation uses responsive grids.
- Toolbar and section headers use flex-wrap.
- Area statement, statutory charges, development costs and inventory tables use `overflow-x-auto` wrappers (`AreaStatementForm.jsx:571,699,907,949,1155`; `FinancialViabilityForm.jsx:268,327,407,717,1247`). This contains table width but does not eliminate horizontal scrolling.
- No sticky table header class was found. No viewport screenshots were produced, so actual page overflow, clipped modals, touch-target sizing and text legibility at mobile/tablet sizes are **NOT TESTED**.

### Accessibility source evidence

- Several area labels are adjacent to inputs but do not wrap them or use `htmlFor`/input `id` (`AreaStatementForm.jsx:259–312`, custom `AreaUnitInput` at `:31–99`; numeric factor inputs `:488–545`). The custom inputs do not define `aria-label`.
- Financial `NumInput` (`FinancialViabilityForm.jsx:22–70`) has no `id`, `aria-label` or `aria-describedby`; many values are preceded by a text `<span>` rather than a label element. The Section C inputs similarly use sibling labels (`:614–700`).
- Inventory drawer labels are visually clear, but no IDs/label associations are present in inspected controls (`FinancialViabilityForm.jsx:1080–1220`).
- Icon-only edit/delete/reset buttons frequently rely on `title`; accessible names may not be available consistently to keyboard/screen-reader users (`FinancialViabilityForm.jsx:1296–1315`; reset icon buttons in `AreaStatementForm.jsx`).
- Visible focus styling is present on common numeric fields, but keyboard order, focus visibility, table navigation, contrast, zoom and assistive technology behavior were **NOT TESTED**.

**Recommendation:** Associate every control with a label/id; use `aria-describedby` for units and formula basis; use accessible names on icon buttons; expose pending calculation/save and validation through appropriate live regions; maintain ≥12–14 px body/control labels for dense financial screens where practical. Validate keyboard and screen reader behavior before release.

## 9. Priority-ranked UX defects

| Priority | Finding and evidence | Current behaviour | Recommended behaviour | Evidence status |
|---|---|---|---|---|
| **High** | Input accessible names missing/weak — `AreaStatementForm.jsx:31–160`, `FinancialViabilityForm.jsx:22–70`, control placements cited above. | Visually nearby text is not consistently programmatically bound to inputs; icon actions use title text. | Add label associations, units/help descriptions, accessible button names, validation announcements. | Source-confirmed structural concern; screen reader NOT TESTED. |
| **High** | Dense, wide financial tables — `FinancialViabilityForm.jsx:397–540`, `:717–1000`, `:1247–1339`; table wrappers scroll horizontally. | Seven or more columns need horizontal scrolling on narrow view; no responsive row presentation/sticky headings. | Provide compact responsive row cards at small widths or pinned first column/header with controlled scroll. | Source-confirmed; viewport visual NOT TESTED. |
| **High** | Invalid numeric input feedback varies — `AreaStatementForm.jsx:31–160`, `FinancialViabilityForm.jsx:22–70`, global banner `AreaFeasibilityTab.jsx:931–935`. | Negative/invalid typing can be ignored; field-specific feedback is not uniform. | Inline validation, focus/scroll to errors, consistent required/optional/zero/blank semantics. | Source-confirmed. |
| **Medium** | Proposed factors require cross-referencing area values — `AreaStatementForm.jsx:437–555`, tables `:561–939`. | Proposed factor/remaining factor is separate from m² and max area display. | Show permitted factor/area, proposed factor/area and remaining factor/area together for each category. | Source-confirmed. |
| **Medium** | Receipt table hides loading basis — `FinancialViabilityForm.jsx:1012–1343`. | Add/edit form has loading mode/value and preview; summary table omits them. | Add Loading Method and Loading Amount/Percent columns or concise row disclosure. | Source-confirmed. |
| **Medium** | Custom TDR factor provenance ambiguous — `FinancialViabilityForm.jsx:564–580`. | A custom value displays beside “Default: 55%” without a saved override indicator. | Label value as configured/default and surface reset only where existing model supports it. | Source-confirmed; actual project factor unverified. |
| **Medium** | Long scroll without section index — two-tab form in `AreaFeasibilityTab.jsx:811–964`; sections in child components. | Users navigate a long area/financial document by scrolling. | Add compact in-page anchor index and optional “Back to summary”; retain two top-level tabs. | Static structure; actual scroll length NOT TESTED. |
| **Medium** | No explicit prompt for route-away while dirty — `AreaFeasibilityTab.jsx:241–247`, `:861`. | Inner tabs retain draft; route-change protection not found in this component. | Guard project/page exit and preserve inner-tab continuity. | Source search; app-level routing behavior NOT TESTED. |
| **Low** | Inconsistent small text and rounded card geometry — `AreaStatementForm.jsx:246+`, `FinancialViabilityForm.jsx:250+`. | Many 9–11 px labels/notes, rounded cards and shadows. | Increase dense-table secondary text and simplify nested card treatment using existing tokens. | Source-confirmed styling; visual legibility NOT TESTED. |
| **Low** | Repeated summaries lack jump links — Area overview, Table B, floor totals and profit close. | Repetition helps comparisons but users must scroll back to details. | Label snapshot vs detail and link summary values to the source section. | Source-confirmed. |
| **Low** | Override visual language not uniform — common `OverrideControl`, ancillary and floor controls vs editable rates. | Some custom values carry badges; some are plain editable inputs. | Standardize saved/default/calculated/override tags without changing reset semantics. | Source-confirmed. |

## 10. Recommended architect-friendly layout

Keep the existing two tabs. Within **Area Statement**, use a compact in-page section index and follow:

1. **Plot & Project** — inherited area with Edit in Project; independent survey/site/deduction inputs; net plotable summary.
2. **Classification** — use/classification/road width with one clear note that these select master factors; show the chosen combination.
3. **Permissible FSI/TDR** — one compact read-only table with factor and permitted m².
4. **Proposed utilization** — each proposed Premium/Regular/Slum input beside permitted, suggested, effective, proposed m² and remaining; reset only when override is active.
5. **Ancillary** — one edit per use, with basis allocation, cap, proposed and balance. Keep Table B values read-only and label it as summary.
6. **Floor P-Line** — preserve spreadsheet table on desktop; clear floor type/exclusion badge, one global lobby default and per-floor override badge; keep reconciliation row and summary totals visible.

Within **Financial Viability**, keep the shared header and organize:

1. **Area Overview** — show source classification, road width and building use; add an Edit Area Statement link; distinguish permissible/proposed columns.
2. **Rates & cost norms** — defaults/custom statuses, ₹/m², calculated base amounts.
3. **Statutory charges** — responsive detail rows with full rate/basis/cap/calculated/final information and override state.
4. **TDR and Additional Expenses** — keep Section B/C totals visible; show custom factor status and each visible cost-affecting field.
5. **Development Costs** — show quantity × rate basis, inclusion state and calculated/final/override consistently.
6. **Inventory & Receipts** — columns for carpet/base area, loading mode/value, Super Built-up, units, rate, unit price and amount; provide a mobile row version.
7. **Viability** — compact Cost/Receipts/Profit summary with links to source breakdown.

Use a single in-page anchor strip, not nested tabs. On desktop retain aligned tables; on mobile use row cards for wide tables rather than shrinking numeric type or allowing body-level horizontal overflow.

## 11. Component-level recommendations

| Component | Recommendation |
|---|---|
| `AreaUnitInput` and `PlainDecimalInput` | Accept `id`, `aria-label`, `aria-describedby`, `aria-invalid`; bind labels; standardize inline error display and blank/zero messaging. Keep unit conversion and backend metrics unchanged. |
| Area master/proposed panels | Add factor-to-area alignment and show proposed m²/remaining m² adjacent to each editable factor; explain master lookup/reset behavior before classification changes. |
| Ancillary table | Keep single inputs; keep Table B read-only; increase status readability and label the zero-allocation category explicitly as “Not allocated” while retaining permissible cap semantics. |
| Floor P-Line table | Add visible override text/badges, a concise excluded-floor reason, and sticky column headings when scrolling. Clarify column 6 is weighted/average saleable area per unit. Keep the reconciliation delta/status as-is. |
| `NumInput` | Add accessible names/descriptions and per-field validation; display loading units as a real label, not only adjacent currency/unit glyph. |
| `OverrideControl` | Standardize status words and expose current saved/calculated values in the control label or disclosure. Keep reset semantics and override history unchanged. |
| Statutory table | Use expanded names; expose rate, cap and basis per row; design a responsive row layout or persistent headers/first column for small screens. |
| Salable unit editor/table | Include loading mode/value and base-to-super difference in the saved row; explain linked zero/missing area; give edit/delete icons accessible names. |
| Area Overview / toolbar | Add building use inside the overview itself and a direct Area Statement link. Add saved time and an explicit dirty-state route guard. |

## 12. Evidence and limitations

- Source inspection used current `AreaStatementForm.jsx`, `FinancialViabilityForm.jsx`, `AreaFeasibilityTab.jsx`, `ProjectDetail.jsx`, and shared calculation utility imports. Paths/line references above are reproducible source evidence; no screenshots were captured.
- Prior targeted corrections are present in current source: single ancillary edit surface, Advocate Fees C8, exact P-Line reconciliation status and Area Overview classification/road-width chip. No code changes were made during this audit.
- Whether a specific project's proposed values equal permissible values intentionally, receipt loading is zero, linked floor area is nonzero, lobby is 7%, TDR purchase factor is 65%, or current statutory rows match export is data-dependent. No live record or saved snapshot was available in this audit.
- Desktop/tablet/mobile render, horizontal body overflow, sticky behavior, modal clipping, keyboard operation, screen-reader naming, focus order, contrast and touch target sizing are **NOT TESTED**.
- No tests, lint or build were run: this is the requested initial read-only UI audit, not an implementation change.
