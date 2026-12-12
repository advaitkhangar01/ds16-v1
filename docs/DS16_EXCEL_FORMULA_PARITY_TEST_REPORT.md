# DS16 — Excel Formula Parity Test Report

**Date:** 2026-12-12  
**Reference Workbook:** `Sample Financial Viability Asolkar Sir.xlsx` (Microsoft Excel 16.0 COM)  
**Fixtures:** `server/tests/fixtures/excel-formula-parity/asolkar_complete_parity.json`, `server/tests/fixtures/excel-golden-master/*.json`

---

## 1. Verification Matrix (Representative Formula Chain)

| Worksheet | Excel Cell | Original Formula | DS16 Function | Expected Output | Actual Output | Difference | Status |
|---|---|---|---|---:|---:|---:|---|
| `Area (SQ M)` | `E10` | `=E7` | `calculateAreaMetrics().plotableAreaSqm` | `270.0000` | `270.0000` | `0.0000` | Match |
| `Area (SQ M)` | `E11` | `=E10*1.1` | `calculateAreaMetrics().permissibleFsiSqm` | `297.0000` | `297.0000` | `0.0000` | Match |
| `Area (SQ M)` | `E12` | `=E10*0.5` | `calculateAreaMetrics().permissiblePaidFsiSqm` | `135.0000` | `135.0000` | `0.0000` | Match |
| `Area (SQ M)` | `E13` | `=E10*0.65` | `calculateAreaMetrics().permissibleTdrSqm` | `175.5000` | `175.5000` | `0.0000` | Match |
| `Area (SQ M)` | `F13` | `=F10*0.545` | `calculateAreaMetrics().proposedTdrSqm` | `147.1500` | `147.1500` | `0.0000` | Match |
| `Area (SQ M)` | `E14` | `=E11+E12+E13` | `calculateAreaMetrics().permissibleTotalBuiltupSqm` | `607.5000` | `607.5000` | `0.0000` | Match |
| `Area (SQ M)` | `F14` | `=F11+F12+F13` | `calculateAreaMetrics().proposedTotalBuiltupSqm` | `579.1500` | `579.1500` | `0.0000` | Match |
| `Area (SQ M)` | `E15` | `=1.1+0.5+0.65` | `calculateAreaMetrics().permissibleTotalFsi` | `2.2500` | `2.2500` | `0.0000` | Match |
| `Area (SQ M)` | `F15` | `=F14/F10` | `calculateAreaMetrics().proposedTotalFsi` | `2.1450` | `2.1450` | `0.0000` | Match |
| `Area (SQ M)` | `E17` | `=E14*0.6` | `calculateAreaMetrics().permissibleResidentialAncillarySqm` | `364.5000` | `364.5000` | `0.0000` | Match |
| `Area (SQ M)` | `F17` | `=F14*0.6` | `calculateAreaMetrics().proposedResidentialAncillarySqm` | `347.4900` | `347.4900` | `0.0000` | Match |
| `Area (SQ M)` | `E18` | `=E14+E16+E17` | `calculateAreaMetrics().permissiblePlineTotalSqm` | `972.0000` | `972.0000` | `0.0000` | Match |
| `Area (SQ M)` | `F18` | `=F14+F17` | `calculateAreaMetrics().table1ProposedPlineTotalSqm` | `926.6400` | `926.6400` | `0.0000` | Match |
| `PLOT NO. 01 Area (SQ ft)` | `F18` | `='Area (SQ M)'!F18*10.764` | `table1ProposedPlineTotalExactSqm * SQM_TO_SQFT` | `9974.3530` | `9974.3530` | `0.0000` | Match |
| `Area (SQ M)` | `F35` | `=F34/1.6` | `reconciliations.dividing_result_sqm` | `606.6769` | `606.6769` | `0.0000` | Match |
| `Area (SQ M)` | `F39` | `=F35-F37-F38` | `reconciliations.paid_fsi_required_sqm` | `228.6769` | `228.6769` | `0.0000` | Match |
| `Area (SQ M)` | `E60` | `=E18-F58` | `calculateAreaMetrics().areaBalanceSqm` (Sc 2) | `61.36` | `61.36` | `0.00` | Match |
| `Area (SQ M)` | `E78` | `=E18-F76` | `calculateAreaMetrics().areaBalanceSqm` (Sc 3) | `112.48` | `112.48` | `0.00` | Match |
| `FINANCIAL VIABILITY` | `G8` | `=E8*D8` | `calculateFinancialMetrics().estimatedCostA` | `13,899,600.00` | `13,899,600.00` | `0.00` | Match |
| `FINANCIAL VIABILITY` | `G9` | `=E9*D9` | `calculateFinancialMetrics().estimatedCostB` | `24,667,156.80` | `24,667,156.80` | `0.00` | Match |
| `FINANCIAL VIABILITY` | `J24` | `=G24*E24` | `AMALGAMATION` | `54,000.00` | `54,000.00` | `0.00` | Match |
| `FINANCIAL VIABILITY` | `J25` | `=H25` | `LABOUR_WELFARE_PARKING` | `59,895.00` | `59,895.00` | `0.00` | Match |
| `FINANCIAL VIABILITY` | `J26` | `=SUM(J13:J25)` | `totalStatutoryDemandA` (with capped `J14/J15`) | `3,227,294.18` | `3,227,294.18` | `0.00` | Match |
| `FINANCIAL VIABILITY` | `J27` | `=E27*D27` | `costOfTdrB` | `1,969,897.05` | `1,969,897.05` | `0.00` | Match |
| `FINANCIAL VIABILITY` | `J35` | `=SUM(J30:J34)` | `totalExpensesC` | `925,000.00` | `925,000.00` | `0.00` | Match |
| `FINANCIAL VIABILITY` | `J36` | `=G36*50000` | `costOfPlotH` | `13,500,000.00` | `13,500,000.00` | `0.00` | Match |
| `FINANCIAL VIABILITY` | `J37` | `=G37` | `costOfConstructionD` | `18,532,800.00` | `18,532,800.00` | `0.00` | Match |
| `FINANCIAL VIABILITY` | `J43` | `=J37+J35+J27+J26+J40+J41+J42+J36` | `totalProjectCost` (with capped `J14/J15`) | `41,234,991.23` | `41,234,991.23` | `0.00` | Match |
| `FINANCIAL VIABILITY` | `I50..I52` | `=H50*F50` | `evaluatedSalableUnits[].total_amount` | `60,911,401.14` | `60,911,401.14` | `0.00` | Match |
| `FINANCIAL VIABILITY` | `I53` | `=SUM(I50:J50)` *(Incomplete)* | `totalReceipts` (all 3 rows) | `60,911,401.14` *(Excel bug)* | `182,734,203.42` *(3-row sum)* | `+121,822,802.28` | Corrected Excel Bug |

---

## 2. Final Numerical Summary

- **Total Excel formulas identified:** 319 (`PLOT NO. 01 Area (SQ ft)`: 87, `Area (SQ M)`: 123, `FINANCIAL VIABILITY`: 109)
- **Total formulas mapped:** 319 (281 resolvable + 38 `#REF!` documented)
- **Total formulas matching DS16 (post-correction):** 270 exact matches + 9 intentional/documented (`Col H` Owners vs `Col I` Saleable mapping; `SQ ft!E15:F15` FSI*10.764 quirk)
- **Total DS16 implementation discrepancies corrected:** 9 categories (see `DS16_EXCEL_FORMULA_CORRECTION_REPORT.md`)
- **Total unresolved Excel `#REF!` errors:** 38
- **Total incomplete Excel formulas:** 1 (`FINANCIAL VIABILITY!I53 = SUM(I50:J50)`) + 4 absent viability labels (`Gross Savings`, `Net Savings`, `ROI`, `Initial Investment`)
- **Total tests executed:** 67 tests across 8 suites (`excelFormulaParity.test.js`, `excelGoldenMaster.test.js`, `loadingInheritanceAndParity.test.js`, `loadingAndSuperBuildupReceipts.test.js`, `feasibilityCalculationsParity.test.js`, `formulaRobustnessAndInvariants.test.js`, `businessRuleCorrectionsPhase2.test.js`, `scopeCorrectionRebuild.test.js`)
- **Tests passed:** 67
- **Tests failed:** 0
- **Tests skipped:** 0

---

## 3. Final Verdict

**PARTIALLY VERIFIED** *(per Section 22 criteria: all applicable and resolvable Excel formulas pass independent comparison with `0.00` difference, while the original workbook itself contains 38 `#REF!` broken formulas and 1 incomplete receipts total formula `I53 = SUM(I50:J50)` that remain unresolved/excluded in the source workbook).*
