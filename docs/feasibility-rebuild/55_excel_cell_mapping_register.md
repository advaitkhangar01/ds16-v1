# Excel Cell-by-Cell Mapping Register

**Document ID:** `docs/feasibility-rebuild/55_excel_cell_mapping_register.md`  
**Workbook Audited:** [`( AKSHAY GULHANE ) Area Statement__25 NOV._2026.xlsx`](file:///d:/Freelance/ds16-v1/(%20AKSHAY%20GULHANE%20)%20Area%20Statement__25%20NOV._2026.xlsx)  
**Audit Mode:** Read-Only (`openpyxl` `data_only=False` & `data_only=True`)

---

## 1. `AREA BASIC (SQ M)`

| Worksheet | Cell | Field Name | Stored Value | Formula | Cached Result | Classification | Dependency | DS16 Mapping | Discrepancy | Severity |
|---|---|---|---|---|---|---|---|---|---|---|
| `AREA BASIC (SQ M)` | `E7` | Area Of Plot | `532.2743` | None | `532.2743` | Manual input | None | `plot_area_sqm` | None | — |
| `AREA BASIC (SQ M)` | `E8` | As Per City Survey Record | `=E7` | `=E7` | `532.2743` | Formula-derived | `E7` | `city_survey_area_sqm` | DS16 stores independently | Low |
| `AREA BASIC (SQ M)` | `E9` | As per site | `=E8` | `=E8` | `532.2743` | Formula-derived | `E8` | `site_area_sqm` | DS16 stores independently | Low |
| `AREA BASIC (SQ M)` | `E10` | Deductions For Proposed D.P. | `0` | None | `0` | Manual input | None | `dp_deduction_sqm` | None | — |
| `AREA BASIC (SQ M)` | `E11` | Plotable area (Permissible) | `=E8` | `=E8` | `532.2743` | Formula-derived | `E8` | `plotableAreaSqm` | Excel omits `-E10` (0 here) | Low |
| `AREA BASIC (SQ M)` | `E12` | Permissible FSI (1.1) | `=E11*1.1` | `=E11*1.1` | `585.50173` | Formula-derived | `E11`, hardcoded `1.1` | `permissibleFsiSqm` | Hardcoded `1.1` vs `basic_fsi_factor` | Low |
| `AREA BASIC (SQ M)` | `E13` | Paid FSI (0.5) | `=E11*0.5` | `=E11*0.5` | `266.13715` | Formula-derived | `E11`, hardcoded `0.5` | `permissiblePaidFsiSqm` | Hardcoded `0.5` vs `paid_fsi_factor` | Low |
| `AREA BASIC (SQ M)` | `E14` | TDR (20% of Plot Area) | `=E11*0.2` | `=E11*0.2` | `106.45486` | Formula-derived | `E11`, hardcoded `0.2` | `permissibleTdrSqm` | Excel uses 0.20; DS16 uses road-width/Gunthewari split | Medium |
| `AREA BASIC (SQ M)` | `E15` | Total Builtup Area (B+C+D) | `=E12+E13+E14` | `=E12+E13+E14` | `958.09374` | Formula-derived | `E12:E14` | `permissibleTotalBuiltupSqm` | Matches formula | — |
| `AREA BASIC (SQ M)` | `E16` | TOTAL FSI | `=E15/E11` | `=E15/E11` | `1.8` | Formula-derived | `E15, E11` | `permissibleTotalFsi` | Matches formula | — |
| `AREA BASIC (SQ M)` | `E17` | Ancillary Comm. = 80% | Blank | None | `None` | Unused/Missing | None | `permissibleCommercialAncillarySqm` | Missing formula in Excel | High |
| `AREA BASIC (SQ M)` | `E18` | Ancillary Residential = 60% | `=E15*0.6` | `=E15*0.6` | `574.856244` | Formula-derived | `E15`, `0.6` | `permissibleResidentialAncillarySqm` | Matches 60% rule | — |
| `AREA BASIC (SQ M)` | `E19` | Total Permissible P-Line Area | `=E15+E17+E18` | `=E15+E17+E18` | `1532.949984` | Formula-derived | `E15, E17, E18` | `permissiblePlineTotalSqm` | `F19` uses `=F15+F18` (inconsistent) | Medium |
| `AREA BASIC (SQ M)` | `G35:G42` | Floor-wise Proposed P-Line | `0, 284.8916×5, 106.5401, 0` | `=G36`..`=G39` | `1530.9981` | Mixed input/ref | `G36` | `floors[].pline_area_sqm` | Ground `E35=0, G35=0` (Parking-only) | — |
| `AREA BASIC (SQ M)` | `G44` | TOTAL PROPOSED P LINE AREA | `=SUM(G35:G43)` | `=SUM(G35:G43)` | `1530.9981` | Formula-derived | `G35:G43` | `totalProposedPlineSqm` | Range includes `TOTAL` row 43 | Low |

---

## 2. `PLOT NO. 01 Area (SQ ft)`

| Worksheet | Cell | Field Name | Stored Value | Formula | Cached Result | Classification | Dependency | DS16 Mapping | Discrepancy | Severity |
|---|---|---|---|---|---|---|---|---|---|---|
| `PLOT NO. 01 Area (SQ ft)` | `A2` | Project Header | `=#REF!` | `=#REF!` | `#REF!` | Broken | Deleted sheet/ref | `project_name` | Broken `#REF!` | Medium |
| `PLOT NO. 01 Area (SQ ft)` | `E6:E14` | Permissible Areas (Sq ft) | `='AREA BASIC (SQ M)'!E7*10.764` | Cross-sheet × `10.764` | `5729.40..10312.92` | Cross-sheet ref | `AREA BASIC (SQ M)` | `* SQM_TO_SQFT` | Excel uses `10.764`; DS16 uses `10.7639104167` | Low |
| `PLOT NO. 01 Area (SQ ft)` | `E15` | TOTAL FSI (Sq ft sheet) | `='AREA BASIC (SQ M)'!E16*10.764` | `='AREA BASIC (SQ M)'!E16*10.764` | `19.3752` | Broken/Erroneous | `AREA BASIC (SQ M)!E16` | `permissibleTotalFsi` | Multiplies dimensionless FSI `1.8` by `10.764` | High |
| `PLOT NO. 01 Area (SQ ft)` | `F21:I31, F33:I34` | Floor-wise P-Line (Sq ft) | `='AREA BASIC (SQ M)'!#REF!*10.764` | Broken cross-sheet | `#REF!` | Broken | Deleted range | `floors[]` (Sq ft) | Broken `#REF!` across 13 floor rows | High |

---

## 3. `FINANCIAL VIABILITY`

| Worksheet | Cell | Field Name | Stored Value | Formula | Cached Result | Classification | Dependency | DS16 Mapping | Discrepancy | Severity |
|---|---|---|---|---|---|---|---|---|---|---|
| `FINANCIAL VIABILITY` | `C4` | Plot Area | `='AREA BASIC (SQ M)'!E7` | Cross-sheet ref | `532.2743` | Cross-sheet ref | `AREA BASIC (SQ M)!E7` | `plotAreaSqm` | Matches | — |
| `FINANCIAL VIABILITY` | `H5` | Permissible Comm. Ancillary | `=G5*0` | `=G5*0` | `0` | Formula (hardcoded 0) | `G5` | `permissibleCommercialAncillarySqm` | Hardcoded `*0` instead of `0.80` | High |
| `FINANCIAL VIABILITY` | `I5` | Permissible Res. Ancillary | `=G5*0.6` | `=G5*0.6` | `574.856244` | Formula-derived | `G5` | `permissibleResidentialAncillarySqm` | Matches 60% | — |
| `FINANCIAL VIABILITY` | `D8, G8` | ESTIMATED COST-A | `15000`, `=E8*D8` | `=J6*15000` | `22994249.76` | Assumption + Formula | `J6, D8` | `estimatedCostA` | Matches ₹15,000/sqm default | — |
| `FINANCIAL VIABILITY` | `D9, G9` | ESTIMATED COST-B | `26620`, `=E9*D9` | `=J6*26620` | `40807128.57` | Assumption + Formula | `J6, D9` | `estimatedCostB` | Matches ₹26,620/sqm default | — |
| `FINANCIAL VIABILITY` | `G10` | RR RATES RS | `10500` | None | `10500` | Manual input | None | `rr_rate_per_sqm` | Matches | — |
| `FINANCIAL VIABILITY` | `J13` | PLAN REGISTRATION FEES | `0` | None (`H13=G13*E13`) | `0` | Manual override | `E13, G13` | `PLAN_REGISTRATION` | Excel `J13` hardcoded `0`; DS16 calculates `9,032.90` | Medium |
| `FINANCIAL VIABILITY` | `J14` | SECURITY DEPOSIT | `=H14` | `=F14*E14` | `229942.50` | Formula-derived | `G8` | `SECURITY_DEPOSIT` | Excel uncapped; DS16 caps at ₹75,000 | Medium |
| `FINANCIAL VIABILITY` | `J15` | STACKING CHARGES | `=H15` | `=F15*E15` | `114971.25` | Formula-derived | `G8` | `STACKING_CHARGES` | Excel uncapped; DS16 caps at ₹50,000 | Medium |
| `FINANCIAL VIABILITY` | `F19, J19` | PREMIUM FSI CHARGES | `=G10*0.35`, `=F19*E19` | `35%` of RR | `978054.03` | Formula-derived | `G10, E6` | `PREMIUM_FSI` | Excel uses `35%`; DS16 default is `40%` | Medium |
| `FINANCIAL VIABILITY` | `C23` | RAIN WATER HARVESTING CHARGES | Blank | None | `None` | Unused/Manual | None | `RAIN_WATER_HARVESTING` | Blank in Excel; manual input in DS16 | — |
| `FINANCIAL VIABILITY` | `J25` | AMALGAMATION CHARGES | `=G25*E25` | `0 * C4` | `0` | Formula-derived | `C4, G25` | `AMALGAMATION` | Matches `plotAreaSqm * rate` | — |
| `FINANCIAL VIABILITY` | `J26` | LABOUR WALFARE ON PARKING | `=H26` | `=(225*D9)*0.01` | `59895` | Formula-derived | `D9` | `LABOUR_WELFARE_PARKING` | Hardcoded `225` in Excel; manual in DS16 | Low |
| `FINANCIAL VIABILITY` | `J27` | DEMAND RS (Total A) | `=SUM(J13:J26)` | `=SUM(J13:J26)` | `2770569.83` | Formula-derived | `J13:J26` | `totalStatutoryDemandA` | Differs due to `J13`, caps, `F19` | High |
| `FINANCIAL VIABILITY` | `J28` | COST OF TDR (B) | `=E28*D28` | `=(G10*0.65)*F6` | `726554.42` | Formula-derived | `G10, F6` | `costOfTdrB` | Matches `0.65 * RR * TDR_sqm` | — |
| `FINANCIAL VIABILITY` | `J35` | CONSULTANTS FEES | `=J39*0.025` | `2.5%` of Const. | `825033.68` | Formula-derived | `J39` | `consultantsFees` | Matches `2.5%` | — |
| `FINANCIAL VIABILITY` | `J38` | COST OF PLOT (H) | `=G38*H38` | `(C4*10.764)*3500` | `20052901.98` | Formula-derived | `C4, H38` | `costOfPlotH` | Excel rate is per sq ft; DS16 is per sq m | Medium |
| `FINANCIAL VIABILITY` | `J39` | COST OF CONSTRUCTION (D) | `=I39*H39` | `(J5*10.764)*2000` | `33001347.26` | Formula-derived | `J5` (Permissible!) | `costOfConstructionD` | Excel uses Permissible `J5`; DS16 uses Proposed | High |
| `FINANCIAL VIABILITY` | `J40` | INFRASTRUCTURE CONST. | `=I40*H40` | `((J6/6)*10.764)*2000` | `5500224.54` | Formula-derived | `L6=J6/6` | `costOfInfrastructure` | Excel uses `1×1-slab` (`J6/6`); DS16 uses `2×1-slab` | High |
| `FINANCIAL VIABILITY` | `G44` | STACKED PARKING (G) | `=7*300000` | `7 * 300000` | `2100000` | Formula-derived | Hardcoded | `stackedParkingCostG` | Label `H44` says `2 lac per Stack` vs `300000` | Medium |
| `FINANCIAL VIABILITY` | `J45` | TOTAL PROJECT COST | `=J39+J37+J28+J27+J42+J43+J44+J38+J40` | Sum of A–H + Infra | `63551631.71` | Formula-derived | `J27..J44` | `totalProjectCost` | Label says `A+B+C+D+E+F+G` (omits H & Infra) | Low |
| `FINANCIAL VIABILITY` | `I59` | Receipts Total | `=I52+I57+I53+I54+I55+I56` | Sum of 6 unit rows | `103948755.30` | Formula-derived | `I52:I57` | `totalReceipts` | Matches unit math | — |
| `FINANCIAL VIABILITY` | `D70` | Profit | `=D69-D68` | `Receipts - Cost` | `40397123.59` | Formula-derived | `D68, D69` | `netProfit` | Matches `Receipts - Cost` | — |

---

## 4. `Financial Statement for Society` & Remaining Sheets

| Worksheet | Cell | Field Name | Stored Value | Formula | Cached Result | Classification | Dependency | DS16 Mapping | Discrepancy | Severity |
|---|---|---|---|---|---|---|---|---|---|---|
| `Financial Statement for Society` | `D7:D12` | Plot No. 01 (6 rows) | `340845618`, `86833328`, `64461186`, `925000`, `18216000`, `124019192` | None | Same | Manual input | None | `redevelopmentPlots[0]` | `D10` (`925000`) & `D12` (`124019192`) differ 10x from prompt Sec. 5 | Critical |
| `Financial Statement for Society` | `D16:D21` | Plot No. 02 (6 rows) | `81040944`, `15654026`, `19519797`, `925000`, `3024000`, `27748561` | None | Same | Manual input | None | `redevelopmentPlots[1]` | `D19` (`925000`) differs 10x from prompt Sec. 5 | Critical |
| `Financial Statement for Society` | `D24` | Total Profit from Plot No. 01 & 02 | `=D12+D21` | `=D12+D21` | `151767753` | Formula-derived | `D12, D21` | `redevelopmentSummary.totalProfitAllPlots` | Prompt Sec. 5 says `₹1,51,76,753` (10x + missing digit) | Critical |
| `AREA DISTRIBUTION` | `F8, D9:F10, F15:H23, J28` | Super B/Up & Lobby | `#REF!` | Broken `'AREA BASIC (SQ M)'!#REF!` | `#REF!` | Broken | Deleted ref | `lobby_area_sqm` / `super_buildup` | Broken `#REF!` | High |
| `P LINE AREA` | `F90:F97` | Duplicate Floor B/U | `#REF!` | Broken `'AREA BASIC (SQ M)'!#REF!` | `#REF!` | Broken | Deleted ref | None (duplicate) | Broken `#REF!` | Medium |
| `PARKING` | `F26, H26, J26, H29:J32` | Total Plots Parking | `#REF!` | Broken `'AREA BASIC (SQ M)'!#REF!` | `#REF!` | Broken | Deleted ref | Not implemented | Broken `#REF!` | Medium |
| `AREA SUBMISSION` | `C44:C46` | Proposed B/U & FSI Consumed | `#REF!` | `='P LINE AREA'!F97` | `#REF!` | Broken | `P LINE AREA!F97` | Not implemented | Stale Wardha data + `#REF!` | Low |
| `FEES` | `H5, H6, G23` | Architect Fees (3%) | `=F5*G5`, `=H5*0.03`, `=SUM(G9:G22)` | Cross-sheet ref | `33001347.26`, `990040.42` | Formula-derived | `'FINANCIAL VIABILITY'!J6` | Not in DS16 | Stage-wise fee schedule not in DS16 | Low |
