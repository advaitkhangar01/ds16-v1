# DS16 — Business Rule Dependency & Traceability Matrix

**Document ID:** `docs/feasibility-rebuild/42_business_rule_traceability_matrix.md`  
**Audit Date:** 2026-12-01  
**Scope:** End-to-End Traceability (`Input → Validation → Backend Formula → Calculated Value → Effective Value → Dependent Calculation → Database → Excel/PDF`)  

---

## 1. End-to-End Dependency Chains (Visual Overview)

```
[projects.area_sq_ft] ──(÷ 10.7639104167)──▶ [plot_area_sqm]
                                                    │
[dp_deductions_sqm] ────────────────────────────────┼──▶ [Net Plotable Area (A)]
                                                    │         │
  ┌─────────────────────────────────────────────────┘         ├──▶ [Basic FSI (B)] ──┐
  │                                                           ├──▶ [Paid FSI (C)] ───┼──▶ [Primary FSI (E)]
  └──▶ [road_width_m] ──▶ [Total TDR] ──▶ [Reg/Slum Split] ───┴──▶ [Eligible TDR (D)]┘         │
                                                                                                ├──▶ [Res/Comm Split (FR-11)]
                                                                                                ├──▶ [Res Ancillary 60% (G2)]
                                                                                                └──▶ [Comm Ancillary 80% (G1)]
                                                                                                            │
                                                                                                            ▼
[Floor Config] ──▶ [Habitable vs Parking-Only] ──▶ [Floor P-Line Distribution] ◀──────────── [Total P-Line (H)]
                         │                                  │
                         ├──▶ [Height H & Margin H/5]       ├──▶ [Lobby (15% / Override)]
                         │                                  └──▶ [Saleable = P-Line - Lobby] ──▶ [÷ Units = Per-Unit Area]
                         │                                                                              │
                         ▼                                                                              ▼
[RR Rate, Cost A/B] ──▶ [Section A Statutory] ──┐                                            [Salable Units (Carpet+Loading)]
[Consumed TDR × 55% RR] ──▶ [Section B TDR] ────┼──▶ [Total Project Cost]                    [Developer Units = Total - Owner]
[C, D, E, F, G, H, Infra, Int] ─────────────────┘             │                                         │
                                                              ▼                                         ▼
                                                      [Project Profit = Developer Receipts − Total Project Cost]
```

---

## 2. Area Statement Traceability Matrix

| Rule ID | Input | Validation | Backend Formula | Calculated Value | Effective Value | Dependent Calculation | Database Storage | Excel / PDF |
|---|---|---|---|---|---|---|---|---|
| **AS-01** | `projects.area_sq_ft` | Positive float (`> 0`) | `round(area_sq_ft / 10.7639104167, 4)` | `plotAreaSqm` | `plotAreaSqm` | `AS-04` bound, `AS-05` | `projects.area_sq_ft`, `project_area_statements.plot_area_sqm` | Excel `Area (SQ M)!E5`, `Area (SQ FT)!E5`; PDF Table 1 Row `1` |
| **AS-02** | `city_survey_area_sqm` | `>= 0` | Direct Sq M; `× 10.7639104167` for Sq Ft | `citySurveyAreaSqm` | `citySurveyAreaSqm` | None (Reference only) | `project_area_statements.city_survey_area_sqm` | Excel `E6`; PDF Table 1 Row `2` |
| **AS-03** | `site_area_sqm` | `>= 0` | Direct Sq M; `× 10.7639104167` for Sq Ft | `siteAreaSqm` | `siteAreaSqm` | None (Reference only) | `project_area_statements.site_area_sqm` | Excel `E7`; PDF Table 1 Row `3` |
| **AS-04** | `dp_deductions_sqm` | `0 <= dp <= plotAreaSqm` (no silent clamp) | Direct Sq M | `dpDeductionsSqm` | `dpDeductionsSqm` | `AS-05` | `project_area_statements.dp_deductions_sqm` | Excel `E8`; PDF Table 1 Row `4` |
| **AS-05** | `plotAreaSqm`, `dpDeductionsSqm` | Non-negative result | `round(plotAreaSqm - dpDeductionsSqm, 4)` | `plotableAreaSqm` | `plotableAreaSqm` | `AS-10`, `AS-11`, `AS-12`, `AS-13`, `AS-15`, `AS-18` | Derived on compute | Excel `E9` (`=E5-E8`), `F9` (`=E9`), `FINANCIAL VIABILITY!A4`; PDF Table 1 Row `A` |
| **AS-06** | `building_use` | `IN ('Residential','Commercial','Mixed Use')` | Categorical classification | `buildingUse` | `buildingUse` | `AS-09`, `AS-16`, `AS-17` | `project_area_statements.building_use` | Excel `Area (SQ M)!A2`; PDF Page 1 Header |
| **AS-07** | `is_gunthewari` | Boolean; rejects if `proposed_regular_tdr_factor > 0` | `resolvePermissibleTdr` | `isGunthewari` | `isGunthewari` | `AS-12`, `AS-13`, `AS-14` | `project_area_statements.is_gunthewari` | Excel `Area (SQ M)!A2`, `C12:C14`; PDF Page 1 Header & `D1:D2` |
| **AS-08** | `road_width_m` | `IN [9, 12, 15, 18, 24]` | `ROAD_WIDTH_TOTAL_TDR_MAP[w]` (`24m -> 1.10`) | `totalTdrFactor` | `totalTdrFactor` | `AS-12`, `AS-13`, `AS-14` | `project_area_statements.road_width_m`, `total_tdr_factor` | Excel `Area (SQ M)!A2`; PDF Page 1 Header |
| **AS-09** | `primary_fsi_residential_pct`, `primary_fsi_commercial_pct` | Each `[0,100]`; Mixed Use: both `> 0` & sum `= 100%` | `Res + Comm = 100%` | `primaryFsiResidentialPct`, `primaryFsiCommercialPct` | Same | `AS-16`, `AS-17`, `AS-19` | `project_area_statements.primary_fsi_residential_pct`, `primary_fsi_commercial_pct` | Excel `D17:D18`, `G17:G18`; PDF Table 1 `G1:G2` |
| **AS-10** | `basic_fsi_factor` (default `1.10`) | `>= 0` | `plotableAreaSqm × basic_fsi_factor` | `permissibleFsiSqm` | `proposedBasicFsiSqm` | `AS-15`, `AS-18` | `project_area_statements.basic_fsi_factor` | Excel `D10:G10`, `FINANCIAL VIABILITY!B4:B6`; PDF Table 1 Row `B` |
| **AS-11** | `paid_fsi_factor` (max `0.50`), `proposed_paid_fsi_factor` | `0 <= propPaid <= paid_fsi_factor` | `suggested = min(paidMax, max(0, needed - basic) / plotable)`; `effective = raw ?? suggested` | `suggestedPaidFsiFactor`, `calculatedProposedPaidFsiSqm` | `effectiveProposedPaidFsiFactor`, `proposedPaidFsiSqm` | `AS-15`, `AS-18`, `FV-05` (`PREMIUM_FSI`) | `paid_fsi_factor`, `proposed_paid_fsi_factor` | Excel `D11:G11`, `FINANCIAL VIABILITY!C4:C6`; PDF Table 1 Row `C` |
| **AS-12** | `regular_tdr_factor`, `is_regular_tdr_overridden`, `proposed_regular_tdr_factor` | `0 <= reg <= totalTdr`; `0` on Gunthewari; `0 <= propReg <= eligReg` | `deriveTdrSplit(total, reqReg)` | `defaultRegularTdrFactor`, `suggestedRegularTdrFactor` | `eligibleRegularTdrFactor`, `effectiveProposedRegularTdrFactor`, `regularTdrSqm` | `AS-13`, `AS-15`, `FV-05`, `FV-06` | `regular_tdr_factor`, `is_regular_tdr_overridden`, `proposed_regular_tdr_factor` | Excel `D12:G12`; PDF Table 1 Row `D1` |
| **AS-13** | `proposed_slum_tdr_factor` | `slum_tdr_factor` read-only; `0 <= propSlum <= eligSlum` | `slum = total - reg` (Regular); `50% × total` (Gunthewari) | `defaultSlumTdrFactor`, `suggestedSlumTdrFactor` | `eligibleSlumTdrFactor`, `effectiveProposedSlumTdrFactor`, `slumTdrSqm` | `AS-15`, `FV-05`, `FV-06` | `slum_tdr_factor`, `proposed_slum_tdr_factor` | Excel `D13:G13`; PDF Table 1 Row `D2` |
| **AS-15** | `AS-10`, `AS-11`, `AS-12`, `AS-13` | `propReg + propSlum <= eligTotal` | `proposedBasic + proposedPaid + proposedTdr` | `permissibleTotalBuiltupSqm` | `proposedTotalBuiltupSqm`, `proposedTotalFsi` | `AS-16`, `AS-17`, `AS-18`, `AS-19` | Derived on compute | Excel `E15:F16`; PDF Table 1 Rows `E`, `F` |
| **AS-16** | `ancillary_residential_pct` (`0.60`), `AS-09`, `AS-15` | `>= 0` | `Res Primary FSI × 0.60` | `permissibleResidentialAncillarySqm`, `proposedResidentialAncillarySqm` | *(GAP: No independent editable override)* | `AS-18`, `FV-05` (`ANCILLARY_CHARGES`) | `ancillary_residential_pct` | Excel `E18:F18`; PDF Table 1 Row `G2` |
| **AS-17** | `ancillary_commercial_pct` (`0.80`), `AS-09`, `AS-15` | `>= 0` | `Comm Primary FSI × 0.80` | `permissibleCommercialAncillarySqm`, `proposedCommercialAncillarySqm` | *(GAP: No independent editable override)* | `AS-18`, `FV-05` (`ANCILLARY_CHARGES`) | `ancillary_commercial_pct` | Excel `E17:F17`; PDF Table 1 Row `G1` |
| **AS-18** | `is_proposed_pline_overridden`, `total_proposed_pline_override_sqm` | `>= 0` | `Primary FSI + Comm Anc + Res Anc` | `permissiblePlineTotalSqm`, `calculatedProposedPlineSqm` | `effectiveProposedPlineSqm` | `AS-19`, `AS-24`, `FV-03`, `FV-04`, `FV-05` | `is_proposed_pline_overridden`, `total_proposed_pline_override_sqm` | Excel `E19:F19` *(BUG: `F19` ignores override)*; PDF Row `H` |
| **AS-19** | `floors[].pline_area_sqm`, `is_pline_overridden` | `>= 0`; `0` & not overridable on Parking-only | `distributeFsiAndAncillary` / `distributePlineEqually` | `calculated_pline_sqm` | `evaluatedFloors[].pline_area_sqm`, `totalProposedPlineSqm` | `AS-20`, `AS-22`, `AS-24`, `FV-03`, `FV-04`, `FV-05` | `project_area_floors.pline_area_sqm`, `is_pline_overridden`, `calculated_pline_sqm` | Excel `D23..`, `D{tot}`; PDF Table 2 Col 3 |
| **AS-20** | `floors[].lobby_area_sqm`, `is_lobby_overridden` | `0 <= lobby <= pline`; `0` on non-habitable | `round(pline × 0.15, 2)` unless overridden | `calculated_lobby_sqm` | `lobby_area_sqm`, `totalLobbyAreaSqm` | `AS-22` | `project_area_floors.lobby_area_sqm`, `is_lobby_overridden` | Excel `E23..`, `E{tot}`; PDF Table 2 Col 4 |
| **AS-21** | `floors[].no_of_units` | Non-negative integer; `0` on non-habitable | Integer (default `1` habitable, `0` non-habitable) | `no_of_units` | `no_of_units`, `totalUnitsCount` | `AS-22`, `FV-10` | `project_area_floors.no_of_units` | Excel `F23..`, `F{tot}`; PDF Table 2 Col 5 |
| **AS-22** | `AS-19`, `AS-20`, `AS-21` | `units = 0 => null/'—'` | `Sale = P-Line - Lobby`; `Unit = Sale / Units`; `Tot Avg = Sum(Sale) / Sum(Units)` | `area_for_1_unit_raw`, `weightedAverageAreaPerUnitRaw` | Same | `FV-10` (floor-linked Receipts) | `project_area_floors.builtup_for_sale_sqm`, `area_for_1_unit` | Excel `G23..`, `G{tot}`; PDF Table 2 Col 6 |
| **AS-23** | `floor_type`, `usage_type`, `floor_name`, `floor_key` | Rejects `pline > 0` or `is_pline_overridden` | `isParkingOnlyFloor(floor)` | `is_parking`, `is_habitable` | `pline=0, lobby=0, units=0` | `AS-19`..`AS-22`, `AS-24` | `project_area_floors` | Excel `D..G` (`0, 0, 0, —`); PDF Table 2 |
| **AS-24** | `floors[].height_meters`, `AS-18`, `AS-19` | `height >= 0` | `Balance = Perm P-Line - Floor Sum`; `H = sum(height excl. Basement/Terrace)`; `Margin = H / 5` | `areaBalanceSqm`, `totalHeightMeters`, `marginHBy5Meters` | Same | `isAreaBalanceWithinTolerance` (`±0.05`) | `project_area_floors.height_meters` | Excel Footer rows + `C{tot}`; PDF Table 2 title & total |

---

## 3. Financial Viability Traceability Matrix

| Rule ID | Input | Validation | Backend Formula | Calculated Value | Effective Value | Dependent Calculation | Database Storage | Excel / PDF |
|---|---|---|---|---|---|---|---|---|
| **FV-01** | `rr_rate_per_sqm` | `>= 0` | Direct INR/sq m | `rrRate` | `rrRate` | `FV-05`, `FV-06` | `project_financial_viabilities.rr_rate_per_sqm` | Excel `C10`; PDF Financial Header |
| **FV-02/03** | `estimated_cost_a_rate`, `estimated_cost_b_rate`, `effectivePlineSqm` | `>= 0` | `Cost A = P-Line × Rate A`; `Cost B = P-Line × Rate B` | `estimatedCostA`, `estimatedCostB` | Same (never in Total Cost) | `FV-05` (`SECURITY_DEPOSIT`, `STACKING_CHARGES`, `LABOUR_WELFARE_CESS`) | `estimated_cost_a_rate`, `estimated_cost_b_rate` | Excel `C8:E9`; PDF Financial Header |
| **FV-04** | `cost_of_construction_rate`, `overrides.cost_of_construction` | `>= 0` | `effectivePlineSqm × cost_of_construction_rate` | `costOfConstructionD_details.calculated` | `costOfConstructionD` | `FV-13` | `cost_of_construction_rate`, `overrides` | Excel Section D; PDF Section D |
| **FV-05** | `is_enabled`, `rr_percentage`, `amount` (parking), `overrides.statutory_*` | `>= 0`; Parking manual-only | 12 item formulas (e.g. Dev `2% RR`, Prem `40% RR`, Anc `10% RR`, TDR `3% RR`, Heritage `2% eff Dev`, Cess `1% Cost B`, Caps ₹75k/₹50k/₹25k) | `calculated_amount` | `effective_amount`, `totalStatutoryDemandA` | `FV-13` | `project_statutory_charges`, `overrides` | Excel Section A; PDF Section A |
| **FV-06** | `tdr_purchase_factor` (`0.55`), `overrides.cost_of_tdr` | `>= 0` | `effectiveTdrSqm × (tdr_purchase_factor × rrRate)` | `costOfTdrB_details.calculated` | `costOfTdrB` | `FV-13` | `tdr_purchase_factor`, `overrides` | Excel Section B; PDF Section B |
| **FV-07** | 7 expense fields (`minor`..`advocate`) | `>= 0` | Sum of 7 inputs | `totalExpensesC` | `totalExpensesC` | `FV-13` | `project_financial_viabilities` (7 cols) | Excel Section C; PDF Sections `C1`–`C7`, `C` |
| **FV-08** | `cost_of_plot`, `is_cost_of_plot_included` | `>= 0` | `is_cost_of_plot_included ? cost_of_plot : 0` | `raw_amount` | `costOfPlotH` | `FV-13` | `cost_of_plot`, `is_cost_of_plot_included` | Excel Section H; PDF Section H |
| **FV-09** | Basement (`area×rate`), Rent (`ten×rate×mo`), Parking (`slots×cost`), Infra, Interest + overrides | `>= 0`; int counts | `E = area×rate`, `F = ten×rate×mo`, `G = slots×cost` | `*_details.calculated` | `costOfBasementE`, `rentCostF`, `stackedParkingCostG`, `costOfInfrastructure`, `interestAmount` | `FV-13` | `project_financial_viabilities`, `overrides` | Excel Sections `Infra..G`; PDF Sections `E..G` |
| **FV-10** | `source_floor_id`, `carpet_area_sqft`, `loading_*`, `unit_count`, `rate_per_sqft` | `>= 0`; int units; valid floor link | `Super = Carpet + Loading`; `UnitPrice = round(Super × Rate, 2)` | `carpet_area_sqm`, `super_buildup_area_sqft`, `unit_price` | Same | `FV-11`, `FV-12` | `project_salable_units` | Excel Receipts rows *(Note: `H{r}` lacks `ROUND`)*; PDF Receipts |
| **FV-11** | `landowner_unit_count` | `0 <= owner <= unit_count` | `devUnits = unit_count - landownerUnits` | `developer_unit_count` | `developer_unit_count` | `FV-12` | `project_salable_units.landowner_unit_count` | Excel Receipts Col E–F; PDF Receipts |
| **FV-12** | `FV-10`, `FV-11` | Excludes owner units | `sum(unit_price × developer_unit_count)` | `totalReceipts` | `totalReceipts` | `FV-14` | Derived on compute | Excel Receipts Total & Viability Row 2; PDF Receipts Total & Row 2 |
| **FV-13** | `FV-04`..`FV-09` | Excludes Cost A/B & excluded Plot | `A + B + C + D + E + F + G + H + Infra + Interest` | `totalProjectCost` | `totalProjectCost` | `FV-14` | Derived on compute | Excel Total Cost & Viability Row 1; PDF Total Cost & Row 1 |
| **FV-14** | `FV-12`, `FV-13` | None | `totalReceipts - totalProjectCost` | `netProfit` | `netProfit` | *(FV-15 blocked)* | Derived on compute | Excel Viability Row 3; PDF Viability Row 3 |
| **FV-15** | `FV-13`, `FV-14` | **PROHIBITED** until denominator approved | **CONFLICT:** `roiPct = (netProfit / totalProjectCost) * 100` | `roiPct` *(should be omitted/null)* | `roiPct` | None | None | Excel Viability Row 4; PDF Viability Row 4 |
