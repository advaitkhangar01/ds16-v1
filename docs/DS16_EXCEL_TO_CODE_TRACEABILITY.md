# DS16 — Excel to Code Formula Traceability Matrix

**Reference Workbook:** `Sample Financial Viability Asolkar Sir.xlsx` (`Sample Financial Viability Asolkar Sir(6).xlsx` not present in local workspace)  
**Authoritative DS16 Backend Engine:** `server/services/feasibilityEngine.js` (`calculateAreaMetrics`, `calculateFinancialMetrics`)  
**API Layer:** `server/routes/feasibility.js`  
**Frontend Display Helpers:** `client/src/utils/feasibilityCalculations.js`, `client/src/components/projects/feasibility/FinancialViabilityForm.jsx`

---

## 1. Area Statement (`Area (SQ M)` & `PLOT NO. 01 Area (SQ ft)`)

| Excel Loc | Original Formula | Plain Meaning | DS16 Function & Location | Status |
|---|---|---|---|---|
| `Area!E7, E8, E10, F10` | `E7=E6`, `E8=E7`, `E10=E7`, `F10=E10` | Plotable Area (`270 m²`) | `calculateAreaMetrics()` (`feasibilityEngine.js:713-720`): `plotableAreaSqm = plotAreaSqm - dpDeductionsSqm` | Match |
| `Area!E11, F11` | `=E10*1.1`, `=F10*1.1` | Basic FSI (`297.00 m²`) | `feasibilityEngine.js:845, 961` | Match |
| `Area!E12, F12` | `=E10*0.5`, `=F10*0.5` | Premium / Paid FSI (`135.00 m²`) | `feasibilityEngine.js:846, 963` | Match |
| `Area!E13, F13` | `=E10*0.65`, `=F10*0.545` | Perm TDR (`175.50 m²`), Prop TDR (`147.15 m²`) | `feasibilityEngine.js:850-852, 925-973` | Match |
| `Area!E14, F14` | `=E11+E12+E13`, `=F11+F12+F13` | Total Built-up (`607.50` / `579.15 m²`) | `feasibilityEngine.js:853, 982` | Match |
| `Area!E15, F15` | `=1.1+0.5+0.65`, `=F14/F10` | Total FSI (`2.25` / `2.145`) | `feasibilityEngine.js:854, 983` | Match |
| `Area!E16:E17, F16:F17` | `Comm=80%`, `Res=E14*0.6`, `F17=F14*0.6` | Ancillary (`364.50` / `347.49 m²`, separate Comm/Res) | `feasibilityEngine.js:859-863, 986-1013` | Match |
| `Area!E18, F18` | `=E14+E16+E17`, `=F14+F17` | Total P-Line (`972.00` / `926.64 m²`) | `feasibilityEngine.js:864, 1322` | Match |
| `SQ ft!E6:F18` | `='Area (SQ M)'!<cell>*10.764` | Sq. Ft. Conversion (`SQM_TO_SQFT = 10.764`) | `feasibilityEngine.js:5`, `feasibilityCalculations.js:6` | Match (corrected from `10.7639104167`) |
| `Area!F23:I32` (Sc 1) | `F25=F24..F30`, `H24=F24-G24`, `SUM` | Floor Scenario 1 (`970.683 m²`) | `evaluatedFloors[]` (`feasibilityEngine.js:1140-1308`) | Match (except `Col H` vs `Col I` naming) |
| `Area!F33:F39` (Hidden) | `F34=F32-F33`, `F35=F34/1.6`, `F36=F32-F35`, `F37=F10*1.1`, `F38=F10*0.3`, `F39=F35-F37-F38` | Dividing Factor (`1.6`) & Paid FSI Required | `reconciliations` (`feasibilityEngine.js:1320-1330`) | Match (added) |
| `Area!F49:E61` (Sc 2) | `F51=F50..`, `F58=SUM`, `E60=E18-F58`, `E61=E57/5` | Floor Scenario 2 (`910.642 m²`, Bal `61.358`, Margin `3.96`) | `evaluatedFloors[]`, `areaBalanceSqm`, `marginHBy5Meters` | Match |
| `Area!F67:E79` (Sc 3) | `F70=F68`, `F71=F69..`, `F76=SUM`, `E78=E18-F76`, `E79=E75/5` | Floor Scenario 3 (`859.5225 m²`, Bal `112.4775`, Margin `3.96`) | `evaluatedFloors[]`, `areaBalanceSqm`, `marginHBy5Meters` | Match |

---

## 2. Financial Viability (`FINANCIAL VIABILITY`)

| Excel Loc | Original Formula | Plain Meaning | DS16 Function & Location | Status |
|---|---|---|---|---|
| `FV!G8, G9` | `=J6*15000`, `=J6*26620` | Cost A (`13,899,600`), Cost B (`24,667,156.80`) | `calculateFinancialMetrics()` (`feasibilityEngine.js:1541-1553`) | Match (`J6` basis) |
| `FV!J13` | `=5.9*J6` | 1. Plan Registration (`5,467.18`) | `feasibilityEngine.js:1578` | Match |
| `FV!H14, J14` | `H14=G8*0.01`, `J14=75000` | 2. Security Deposit (`min(1% Cost A, 75000)`) | `feasibilityEngine.js:1581` | Match |
| `FV!H15, J15` | `H15=G8*0.005`, `J15=50000` | 3. Stacking (`min(0.5% Cost A, 50000)`) | `feasibilityEngine.js:1583` | Match |
| `FV!J16` | `=(G10*0.1)*I6` | 4. Ancillary Charges (`845,790.66`) | `feasibilityEngine.js:1585` | Match |
| `FV!J17` | `=2.5*J6` | 5. Sewer Connection (`2,316.60`) | `feasibilityEngine.js:1587` | Match |
| `FV!J18` | `=(G10*0.02)*J6` | 6. Development Charges (`451,088.35`) | `feasibilityEngine.js:1589` | Match |
| `FV!J19` | `=(G10*0.4)*E6` | 7. Premium FSI (`1,314,360.00`) | `feasibilityEngine.js:1591` | Match |
| `FV!J20` | `=500*(J6/74.32)` | 8. Tree Plantation (`6,234.12`, cap `25000`) | `feasibilityEngine.js:1593` | Match |
| `FV!J21` | `=0.02*J18` | 9. Heritage Fund (`9,021.77`) | `feasibilityEngine.js:1594-1610` | Match |
| `FV!J22` | `=0.01*G9` | 10. Labour Welfare Cess (`246,671.57`) | `feasibilityEngine.js:1612` | Match |
| `FV!J23` | `=(0.03*G10)*F6` | 11. TDR Loading (`107,448.93`) | `feasibilityEngine.js:1614` | Match |
| `FV!J24` | `=200*C4` | 12. Amalgamation (`54,000.00`) | `feasibilityEngine.js:1618-1622` | Match (default `200`) |
| `FV!J25` | `=(E25*D9)*0.01` | 13. Parking Labour Welfare (`59,895.00`) | `feasibilityEngine.js:1623-1628` | Match (calculated) |
| `FV!J26` | `=SUM(J13:J25)` | Category A NMC/Demand (`3,227,294.18` with capped `J14/J15`) | `feasibilityEngine.js:1630` | Match |
| `FV!J27` | `=(G10*0.55)*F6` | Category B Cost of TDR (`1,969,897.05`) | `feasibilityEngine.js:1770-1772` | Match |
| `FV!J35` | `=SUM(J30:J34)` | Category C Expenses (`925,000.00`) | `feasibilityEngine.js:1780-1809` | Match (Excel defaults, 0% consultants) |
| `FV!J36` | `=G36*50000` | Category H Cost of Plot (`13,500,000.00`) | `feasibilityEngine.js:1813-1830` | Match |
| `FV!J37` | `=J6*20000` | Category D Construction (`18,532,800.00`) | `feasibilityEngine.js:1775-1777` | Match |
| `FV!G40` | `=#REF!*5500` | Category E Basement | `feasibilityEngine.js:1833-1836` | Unresolved in Excel; `area * rate` in DS16 |
| `FV!G41, G42` | `=15000*3*24`, `=10*200000` | Category F Rent (`1,080,000`), Category G Stacked Parking (`2,000,000`) | `feasibilityEngine.js:1839-1852` | Match |
| `FV!J43` | `=J37+J35+J27+J26+J40+J41+J42+J36` | Total Development Cost (`41,234,991.23` with capped `J14/J15`) | `feasibilityEngine.js:1878-1882` | Match |
| `FV!D50:I52` | `D=(F68+F69)*10.764`, `E=D+300`, `H=E*G`, `I=H*F` | Salable Units (`20,303,800.38/unit`, `60,911,401.14/row`) | `feasibilityEngine.js:2005-2123` | Match (full precision) |
| `FV!I53` | `=SUM(I50:J50)` | Total Receipts (`60,911,401.14` in Excel vs `182,734,203.42` 3-row sum) | `feasibilityEngine.js:2091` | Intentional Excel bug fix (sums all rows) |
| `FV!D62:D64` | `D62=J43`, `D63=I53`, `D64=D63-D62` | Project Viability (`Profit = Receipts - Cost`) | `feasibilityEngine.js:2127` | Match (with corrected receipts) |
