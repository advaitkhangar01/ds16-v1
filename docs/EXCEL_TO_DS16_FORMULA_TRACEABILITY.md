# DS16 — Phase 2: Excel to DS16 Formula Traceability Matrix

**Authoritative Reference:** `Sample Financial Viability Asolkar Sir.xlsx` (recalculated via Microsoft Excel 16.0 COM).  
**Scope:** Complete Area Statement (`Area (SQ M)`, `PLOT NO. 01 Area (SQ ft)`) and Financial Viability (`FINANCIAL VIABILITY`) calculation chain.

---

## 1. Cell Classification Summary

| Classification | Excel Cells | DS16 Role |
|---|---|---|
| **User Inputs** | `Area (SQ M)` `E6`, `E9`, `E23:E30`, `F23:F24`, `G24`, `H23`, `I23:I24`, `I26:I30`, `F33`; `FV` `C4`, `D4:F4`, `H4:I4`, `D8:D9`, `G10`, `E25`, `J29:J33`, `G36`, `F50:F52`, `G50:G52` | Stored in `project_area_statements`, `project_area_floors`, `project_financial_viabilities`, `project_salable_units` |
| **Master Configuration** | `10.764` (`m² -> ft²`), `1.1` (Basic FSI), `0.5` (Premium FSI), `0.65` (Perm TDR), `0.545` (Prop TDR), `0.60`/`0.80` (Ancillary), `1.6` (Dividing Factor), `0.3` (Recon TDR), `5` (Margin Divisor), Statutory rates/caps (`5.9`, `1%/75000`, `0.5%/50000`, `10%`, `2.5`, `2%`, `40%`, `500/74.32`, `2%`, `1%`, `3%`, `200`, `1%`, `55%`, `20000`, `50000`, `5500`, `200000`) | Ruleset / Master config in `feasibilityEngine.js` & `shared/plotClassificationMaster.json` |
| **Calculated Values** | All 281 valid Excel formulas across the 3 sheets | Computed exclusively in `server/services/feasibilityEngine.js` |
| **Inherited Values** | `Area (SQ M)` `E7=E6`, `E8=E7`, `E10=E7`, `F10=E10`, `F25:F30` (`=F24..=F29`), `G25:G30` (`=G24..=G29`), `I25=I24` | `floor.pline_source = 'inherited'`, `unit.loading_source = 'inherited'` |
| **Manual Overrides** | `FV` `J14=75000` (overrides `H14=138996`), `J15=50000` (overrides `H15=69498`), `Area (SQ M)!F13=F10*0.545` | `MIN(calc, cap)` for SecDep/Stacking + explicit `overrides` map in DB |
| **Presentation-Only Values** | `PLOT NO. 01 Area (SQ ft)` (`='Area (SQ M)'!<cell>*10.764`), `Area (SQ M)!K32, M41`, `FV!M21:Q23`, `FV!M60:S63` | Derived ft² display in API response & frontend `toDisplayArea()` |
| **Unresolved Formulas** | `PLOT NO. 01 Area (SQ ft)!A2` (`=#REF!`), `F23:I23`, `F26:I26`, `F30:I31`, `F33:I34`, `F36:I36`, `K36`, `F38:F40`, `F43`; `Area (SQ M)!K28:K30`; `FV!G40` (`=#REF!*5500`) | Documented as unresolved (`#REF!`); not invented |

---

## 2. Architectural Root Cause of Previous Failures

1. **Dual Disconnected Backend Engines:** `server/services/calcEngine/` was built with `decimal.js` and tested against `asolkar_plot82.json`, **but `server/routes/feasibility.js` still imports `server/services/feasibilityEngine.js`**. Fixes applied to `calcEngine/` never reached the live API.
2. **Authoritative Constant Mismatches:** `feasibilityEngine.js` and `client/src/utils/feasibilityCalculations.js` used `SQM_TO_SQFT = 10.7639104167` instead of Excel's `10.764`.
3. **Wrong Default Factors & Expenses:** `feasibilityEngine.js` defaulted `proposed_paid_fsi_factor` and `proposed_tdr_factor` to `0` (auto-suggesting only from floor overflow), had wrong `DEFAULT_ADDITIONAL_EXPENSES` (`10000/15000/300000/350000` vs Excel `100000/25000/500000/300000`), and injected an unrequested `consultants_fees` (2.5% of construction cost) into Category C.
4. **Disconnected Charge Formulas:** `AMALGAMATION` defaulted `rate_multiplier` to `0` instead of `200`; `LABOUR_WELFARE_PARKING` was forced `is_manual: true` (returning `0`) instead of `parking_area * cost_b_rate * 0.01`.
5. **Financial Area Basis Mismatch:** `feasibilityEngine.js` used `totalProposedPlineSqm` (floor-wise sum) as `effectivePlineSqm` for Financial Viability, whereas Excel `FINANCIAL VIABILITY!E8, E9, E13, E17, E18, E20, G37` all reference `=J6` (FSI-table Proposed P-Line `926.64 m²`).
6. **Owner Built-up Hardcoded to 0:** `feasibilityEngine.js` hardcoded `builtup_for_owners_sqm: 0` instead of `P-Line - Lobby` (`Area (SQ M)!H24 = F24 - G24`).

---

## 3. Complete Formula-by-Formula Traceability Matrix

### 3.1 Area Statement (`Area (SQ M)` & `PLOT NO. 01 Area (SQ ft)`)

| ID | Excel Loc | Exact Excel Formula | Plain-Language Interpretation | Required Inputs | In/Out Units | Dependencies | Rounding & Blank/Zero | Existing DS16 Loc | Discrepancy | Required Correction | Test |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `AS-01` | `Area!E6:E8` | `E6=270`, `E7=E6`, `E8=E7` | Plot Area, City Survey Area, Site Area | `plot_area_sqm` | m² → m² | None | Exact; blank→0 | `feasibilityEngine.js:713-715` | Uses `plotAreaSqm - dpDeductionsSqm` | Preserve 4 inputs; selectable/city-survey basis | `GM-AS-01` |
| `AS-02` | `Area!E10, F10` | `=E7`, `=E10` | Plotable Area (Permissible & Proposed) | `city_survey_area_sqm`, `dp_deductions_sqm` | m² → m² | `AS-01` | Exact; `0` allowed | `feasibilityEngine.js:720` | `plotAreaSqm - dpDeductionsSqm` (matches when `dp=0`) | `referenceArea - dpDeductions` | `GM-AS-01` |
| `AS-03` | `Area!E11, F11` | `=E10*1.1`, `=F10*1.1` | Basic FSI Built-up Area (`Plotable × 1.1`) | `plotable_area_sqm`, `basic_fsi_factor` | m² → m² | `AS-02` | Exact; `0`→`0` | `feasibilityEngine.js:845, 961` | Matches | Keep | `GM-AS-02` |
| `AS-04` | `Area!E12, F12` | `=E10*0.5`, `=F10*0.5` | Paid / Premium FSI (`Plotable × 0.5`) | `plotable_area_sqm`, `paid_fsi_factor` | m² → m² | `AS-02` | Exact; `0`→`0` | `feasibilityEngine.js:846, 919-923, 963` | Proposed defaults to `0` if not overridden | Allow explicit `proposed_paid_fsi_factor`; default to `paidFsiFactor` when not explicitly set to 0 or floor-driven | `GM-AS-03` |
| `AS-05` | `Area!E13, F13` | `=E10*0.65`, `=F10*0.545` | Permissible TDR (`0.65`) & Proposed TDR (`0.545`) | `plotable_area_sqm`, `tdr_factor`, `proposed_tdr_factor` | m² → m² | `AS-02` | Exact; `0`→`0` | `feasibilityEngine.js:850-852, 925-973` | Proposed TDR defaults to `0` when floors empty | Preserve explicit `proposed_tdr_factor` (including `0`) | `GM-AS-04` |
| `AS-06` | `Area!E14, F14` | `=E11+E12+E13`, `=F11+F12+F13` | Total Built-up Area (`Basic + Paid + TDR`) | `basic`, `paid`, `tdr` | m² → m² | `AS-03..05` | Exact | `feasibilityEngine.js:853, 982` | Matches formula | Keep | `GM-AS-05` |
| `AS-07` | `Area!E15, F15` | `=1.1+0.5+0.65`, `=F14/F10` | Total FSI (`2.25` Perm, `Built-up / Plotable` Prop) | `builtup`, `plotable` | m² → ratio | `AS-06` | `0` plotable→`0` | `feasibilityEngine.js:854, 983` | `SQ ft!E15:F15` multiplies FSI by `10.764` (Excel sheet quirk) | Keep dimensionless FSI in m²; document `SQ ft` quirk | `GM-AS-05` |
| `AS-08` | `Area!E16:E17, F16:F17` | `Comm=80%`, `Res=E14*0.6`, `F17=F14*0.6` | Ancillary Area (Commercial 80%, Residential 60%) | `builtup`, `building_use`, split % | m² → m² | `AS-06` | Exact; `0`→`0` | `feasibilityEngine.js:859-863, 986-1013` | Matches for 100% Res / 100% Comm / Mixed | Keep separate Comm & Res ancillary | `GM-AS-06` |
| `AS-09` | `Area!E18, F18` | `=E14+E16+E17`, `=F14+F17` | Total Permissible & Proposed P-Line Area | `builtup`, `comm_anc`, `res_anc` | m² → m² | `AS-06, AS-08` | Exact | `feasibilityEngine.js:864, 1322` | Matches | Ensure both include Comm + Res ancillary | `GM-AS-07` |
| `AS-10` | `SQ ft!E6:F18` | `='Area (SQ M)'!<cell>*10.764` | Sq. Ft. Area Statement conversion | All `Area (SQ M)` cells | m² → ft² | `AS-01..09` | `0.000` display | `feasibilityEngine.js:5`, `feasibilityCalculations.js:6` | Used `10.7639104167` instead of `10.764` | Change `SQM_TO_SQFT` to `10.764` | `GM-AS-08` |
| `AS-11` | `Area!F23:F30` | `F23=19.642`, `F24=135.863`, `F25:F30=F24..F29` | Floor-wise P-Line (manual or inherited from prev floor) | `pline_area_sqm`, `pline_source` | m² → m² | Prev floor | Exact | `feasibilityEngine.js:1161-1188` | Floor distribution overwrites when not overridden | Preserve manual & inherited floor values | `GM-FL-01` |
| `AS-12` | `Area!G23:G30` | `G23=F23`, `G24=19.64`, `G25:G30=G24..G29` | Floor Lobby Area (100% on GF, manual/inherited or % on upper) | `lobby_area_sqm`, `lobby_pct` | m² → m² | `AS-11` | Exact | `feasibilityEngine.js:1200-1212` | Matches | Preserve manual/inherited lobby | `GM-FL-02` |
| `AS-13` | `Area!H23:H30` | `H23=0`, `H24=F24-G24` | Built-up for Owners (`P-Line - Lobby`) | `pline_area_sqm`, `lobby_area_sqm` | m² → m² | `AS-11, AS-12` | Exact | `feasibilityEngine.js:1267` | Hardcoded `builtup_for_owners_sqm: 0`! | Compute `owner = pline - lobby` (0 on ground/parking) | `GM-FL-03` |
| `AS-14` | `Area!I23:I30, K23:K27` | `I23=56.6163`, `K23=I23+H23+G23` | Built-up for Sale & Floor Total (`Sale + Owner + Lobby`) | `builtup_for_sale_sqm` | m² → m² | `AS-12, AS-13` | `K28:K30` has `#REF!` | `feasibilityEngine.js:1220, 1268` | Confused `Sale` with `P-Line - Lobby` | Separate `Owner = P-Line - Lobby` and `Sale` | `GM-FL-04` |
| `AS-15` | `Area!F32:I32, K32` | `SUM(F23:F31)`, `K32=SUM(H32:I32)*10.764` | Total Proposed Floor P-Line, Lobby, Owners, Sale | Floor rows | m² → m²/ft² | `AS-11..14` | Exact | `feasibilityEngine.js:1301-1303` | `totalProposedPlineSqm` rounded to 2dp | Keep full precision internally | `GM-FL-05` |
| `AS-16` | `Area!F33:F39` (Hidden) | `F34=F32-F33`, `F35=F34/1.6`, `F36=F32-F35`, `F37=F10*1.1`, `F38=F10*0.3`, `F39=F35-F37-F38` | Dividing factor & Paid FSI reconciliation | `total_pline`, `existing_builtup`, `plotable` | m² → m² | `AS-15, AS-02` | Exact | Missing in `feasibilityEngine.js`! | Not exposed in `feasibilityEngine.js` | Add reconciliation block to `feasibilityEngine.js` | `GM-FL-06` |
| `AS-17` | `Area!E60, E78, E41, E61` | `=E18-F58`, `=E31/5` | Area Balance (`Perm P-Line - Floor P-Line`) & Margin (`H / 5`) | `perm_pline`, `floor_pline`, `total_height` | m²/m → m²/m | `AS-09, AS-15` | Negative allowed | `feasibilityEngine.js:1309, 1319` | Rounded to 2dp | Keep 3-4dp precision | `GM-FL-07` |

### 3.2 Financial Viability (`FINANCIAL VIABILITY`)

| ID | Excel Loc | Exact Excel Formula | Plain-Language Interpretation | Required Inputs | In/Out Units | Dependencies | Rounding & Blank/Zero | Existing DS16 Loc | Discrepancy | Required Correction | Test |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `FV-01` | `FV!G8, G9` | `=J6*D8` (`926.64*15000`), `=J6*D9` (`926.64*26620`) | Estimated Cost A & Cost B | `pline_sqm` (`J6`), `cost_a_rate`, `cost_b_rate` | m² × INR/m² → INR | `AS-09` (`J6`) | 2dp; `0`→`0` | `feasibilityEngine.js:1541, 1552-1553` | Uses floor sum instead of `J6` (`FSI Proposed P-Line`) | Default Financial area basis to `FSI Proposed P-Line` (`J6`) | `GM-FV-01` |
| `FV-02` | `FV!J13` | `=5.9*J6` | 1. Plan Registration Fees (`₹5.90/m² × P-Line`) | `pline_sqm` (`J6`) | m² → INR | `AS-09` | 2dp | `feasibilityEngine.js:1579` | Uses wrong `effectivePlineSqm` when floors differ | Use `J6` basis | `GM-FV-02` |
| `FV-03` | `FV!H14, J14` | `H14=G8*0.01`, `J14=75000` | 2. Security Deposit (`1% of Cost A`, max `₹75,000`) | `cost_a` | INR → INR | `FV-01` | `MIN(calc, 75000)` | `feasibilityEngine.js:1581` | Matches cap logic | Keep `min(0.01*CostA, 75000)` | `GM-FV-03` |
| `FV-04` | `FV!H15, J15` | `H15=G8*0.005`, `J15=50000` | 3. Stacking Charges (`0.5% of Cost A`, max `₹50,000`) | `cost_a` | INR → INR | `FV-01` | `MIN(calc, 50000)` | `feasibilityEngine.js:1583` | Matches cap logic | Keep `min(0.005*CostA, 50000)` | `GM-FV-04` |
| `FV-05` | `FV!J16` | `=(G10*0.1)*I6` | 4. Ancillary Area Charges (`10% of RR × Proposed Res Ancillary`) | `rr_rate`, `prop_res_anc_sqm` | m² × INR/m² → INR | `AS-08` (`I6`) | 2dp | `feasibilityEngine.js:1585` | Matches when 100% Res | Use `effectiveAncillarySqm` | `GM-FV-05` |
| `FV-06` | `FV!J17` | `=2.5*J6` | 5. Sewer Connection Charges (`₹2.50/m² × P-Line`) | `pline_sqm` (`J6`) | m² → INR | `AS-09` | 2dp | `feasibilityEngine.js:1587` | Uses floor sum if present | Use `J6` basis | `GM-FV-06` |
| `FV-07` | `FV!J18` | `=(G10*0.02)*J6` | 6. Development Charges (`2% of RR × P-Line`) | `rr_rate`, `pline_sqm` | m² × INR/m² → INR | `AS-09` | 2dp | `feasibilityEngine.js:1589` | Uses floor sum if present | Use `J6` basis | `GM-FV-07` |
| `FV-08` | `FV!J19` | `=(G10*0.4)*E6` | 7. Premium FSI Charges (`40% of RR × Proposed Paid FSI`) | `rr_rate`, `prop_paid_fsi_sqm` | m² × INR/m² → INR | `AS-04` (`E6`) | 2dp | `feasibilityEngine.js:1591` | `prop_paid_fsi_sqm` was 0 if not overridden | Fix `AS-04` + use `E6` | `GM-FV-08` |
| `FV-09` | `FV!J20` | `=500*(J6/74.32)` | 8. Tree Plantation (`₹500 / 74.32 m²`, max `₹25,000` per label) | `pline_sqm` (`J6`) | m² → INR | `AS-09` | `MIN(calc, 25000)` | `feasibilityEngine.js:1593` | Matches | Keep `min((pline/74.32)*500, 25000)` | `GM-FV-09` |
| `FV-10` | `FV!J21` | `=0.02*J18` | 9. Heritage Fund (`2% of Development Charges`) | `dev_charges` (`J18`) | INR → INR | `FV-07` | 2dp | `feasibilityEngine.js:1594-1610` | Matches | Keep | `GM-FV-10` |
| `FV-11` | `FV!J22` | `=0.01*G9` | 10. Labour Welfare Cess (`1% of Cost B`) | `cost_b` (`G9`) | INR → INR | `FV-01` | 2dp | `feasibilityEngine.js:1612` | Matches | Keep | `GM-FV-11` |
| `FV-12` | `FV!J23` | `=(0.03*G10)*F6` | 11. TDR Loading Charges (`3% of RR × Proposed TDR`) | `rr_rate`, `prop_tdr_sqm` | m² × INR/m² → INR | `AS-05` (`F6`) | 2dp | `feasibilityEngine.js:1614` | `prop_tdr_sqm` was 0 if not overridden | Fix `AS-05` + use `F6` | `GM-FV-12` |
| `FV-13` | `FV!J24` | `=200*C4` | 12. Amalgamation Charges (`₹200/m² × Plot Area`) | `plot_area_sqm` (`C4`), `amalg_rate` | m² → INR | `AS-02` | 2dp | `feasibilityEngine.js:1618-1622` | `rate_multiplier` defaulted to `0` | Default `rate_multiplier` to `200` (or configurable) | `GM-FV-13` |
| `FV-14` | `FV!J25` | `=(E25*D9)*0.01` | 13. Labour Welfare on Parking (`1% × Parking Area × Cost B Rate`) | `parking_area_sqm` (`225`), `cost_b_rate` | m² → INR | `FV-01` | 2dp; `0`→`0` | `feasibilityEngine.js:1623, 1693` | Forced `is_manual: true` (always 0) | Calculate `(parkingArea * costBRate) * 0.01` unless overridden | `GM-FV-14` |
| `FV-15` | `FV!J26` | `=SUM(J13:J25)` | Category A: NMC / Demand Total | `J13..J25` | INR → INR | `FV-02..14` | 2dp | `feasibilityEngine.js:1630` | Included RWH (0) & missed Parking/Amalg | Sum exact active charges | `GM-FV-15` |
| `FV-16` | `FV!J27` | `=(G10*0.55)*F6` | Category B: Cost of TDR (`55% of RR × Proposed TDR`) | `rr_rate`, `prop_tdr_sqm` | m² → INR | `AS-05` (`F6`) | 2dp | `feasibilityEngine.js:1770-1772` | `prop_tdr_sqm` was 0 if not overridden | Fix `AS-05` | `GM-FV-16` |
| `FV-17` | `FV!J35` | `=SUM(J30:J34)` | Category C: Approval Expenses (BPMS+Airport+Fire+Ent+Stamp) | `bpms`, `airport`, `fire`, `ent`, `stamp` | INR → INR | Inputs | `J29` Minor Exp excluded from `J35` in Excel! | `feasibilityEngine.js:1780-1809` | Wrong defaults (`10k/15k/300k/350k`) + added `consultants_fees` (2.5%) | Match Excel defaults (`100k/25k/500k/300k`), `consultants_fee_pct` default `0` | `GM-FV-17` |
| `FV-18` | `FV!J36` | `=G36*50000` | Category H: Cost of Plot (`Plot Area × Rate`, formula uses `50000`, label `30,000`) | `plot_area_sqm`, `cost_of_plot_rate` | m² → INR | `AS-02` | 2dp | `feasibilityEngine.js:1813-1830` | Defaulted rate to `0` | Default/support `50000` or explicit rate | `GM-FV-18` |
| `FV-19` | `FV!J37` | `=J6*20000` | Category D: Cost of Construction (`P-Line × 20,000`) | `pline_sqm` (`J6`), `const_rate` | m² → INR | `AS-09` | 2dp | `feasibilityEngine.js:1875-1877` | `const_rate` defaulted to `0` | Support explicit rate / Excel default `20000` | `GM-FV-19` |
| `FV-20` | `FV!G40` | `=#REF!*5500` | Category E: Basement Construction | `basement_area_sqm`, `basement_rate` | m² → INR | Unresolved `#REF!` | `0` if no basement | `feasibilityEngine.js:1833-1836` | Matches `area * rate` | Keep `area * rate` (`0` when 0) | `GM-FV-20` |
| `FV-21` | `FV!G41` | `=15000*3*24` | Category F: Rent (`per_tenement × tenements × months`) | `rent_per_tenement`, `tenements`, `months` | INR → INR | Inputs | 2dp; `0`→`0` | `feasibilityEngine.js:1839-1846` | Matches | Keep | `GM-FV-21` |
| `FV-22` | `FV!G42` | `=10*200000` | Category G: Stacked Parking (`stacks × 200,000`) | `parking_stacks`, `stack_cost` | INR → INR | Inputs | 2dp; `0`→`0` | `feasibilityEngine.js:1849-1852` | Matches | Keep | `GM-FV-22` |
| `FV-23` | `FV!J43` | `=J37+J35+J27+J26+J40+J41+J42+J36` | Total Development Cost (`A+B+C+D+E+F+G+H`) | `A..H` | INR → INR | `FV-15..22` | 2dp | `feasibilityEngine.js:1878-1882` | Diverged due to `A..H` discrepancies | Sum exact `A..H` | `GM-FV-23` |
| `FV-24` | `FV!D50:I52` | `D=(F68+F69)*10.764`, `E=D+300`, `H=E*G`, `I=H*F` | Salable Unit Base Area, Super B/Up, Unit Price, Amount | `base_area`, `loading`, `rate_per_sqft`, `units` | m²/ft² → INR | `AS-10`, floor links | 2dp | `feasibilityEngine.js:1928-2050` | `SQM_TO_SQFT = 10.7639104167` | Use `10.764` | `GM-RC-01` |
| `FV-25` | `FV!I53` | `=SUM(I50:J50)` (Workbook bug: only sums Row 50!) | Total Receipts (sum of all salable unit rows) | `unit_rows` | INR → INR | `FV-24` | 2dp | `feasibilityEngine.js:1888` | Sums all rows (note: Excel `I53` only summed `I50:J50`) | Sum all active developer salable unit rows; document Excel `I53` range bug | `GM-RC-02` |
| `FV-26` | `FV!D62:D64` | `D62=J43`, `D63=I53`, `D64=D63-D62` | Project Viability: Cost, Receipts, Profit (`Receipts - Cost`) | `total_cost`, `total_receipts` | INR → INR | `FV-23, FV-25` | 2dp | `feasibilityEngine.js:2060-2090` | Diverged due to cost & `10.764` | `Profit = Total Receipts - Total Project Cost` | `GM-RC-03` |
