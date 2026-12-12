# DS16 — Excel Formula Discrepancy & Error Register

**Reference Workbook:** `Sample Financial Viability Asolkar Sir.xlsx` (`Sample Financial Viability Asolkar Sir(6).xlsx` not present in local workspace).

---

## 1. Phase 15 Workbook Error & Discrepancy Register (12 Required Investigations)

| # | Issue | Excel Location | Classification | Details & DS16 Handling |
|---|---|---|---|---|
| 1 | `#REF!` in SQ FT sheet title | `PLOT NO. 01 Area (SQ ft)!A2` (`=#REF!`) | **Broken Reference** | Original workbook title cell is broken. Not copied into DS16. |
| 2 | Broken floor-area refs in SQ FT sheet | `PLOT NO. 01 Area (SQ ft)!F23:I23, F26:I26, F30:I31, F33:I34` (`='Area (SQ M)'!#REF!*10.764`) | **Broken Reference** | 32 cells reference deleted rows in `Area (SQ M)`. DS16 derives ft² from active m² floor rows via `* 10.764`. |
| 3 | Broken floor-allocation formulas in SQ M | `Area (SQ M)!K28:K30` (`=H28+#REF!+G28`) | **Broken Reference** | 3 cells in Scenario 1 Col K have `#REF!`. DS16 computes floor totals directly from `Lobby + Owners + Sale`. |
| 4 | Broken P-Line aggregation refs in SQ FT | `PLOT NO. 01 Area (SQ ft)!F36:I36, K36, F38:F40, F43` | **Broken Reference** | Cascade `#REF!` from `F23:I34`. DS16 computes totals in m² and converts via `* 10.764`. |
| 5 | Proposed TDR label vs formula | `Area (SQ M)!B13` ("65%") vs `F13` (`=F10*0.545`) | **Intentional Manual Consumption** | Permissible TDR is `0.65`; Proposed TDR `0.545` is a manual consumption adjustment. DS16 preserves separate `tdr_factor` and `proposed_tdr_factor`. |
| 6 | "1.6%" label vs division by `1.6` | `Area (SQ M)!B35` ("DIVIDING FACTOR 1.6%") vs `F35` (`=F34/1.6`) | **Label/Formula Mismatch** | Actual Excel formula divides by `1.6` (`F34 / 1.6`), not `1.6%`. DS16 divides by `1.6`. |
| 7 | Incomplete commercial ancillary | `Area (SQ M)!C16` ("Comm. = 80%"), `E16`/`F16` empty | **Incomplete / Unused in Res-only sample** | Asolkar is 100% Residential, so `E16/F16` are blank. DS16 preserves separate 80% Commercial and 60% Residential ancillary rules. |
| 8 | Broken basement construction ref | `FINANCIAL VIABILITY!G40` (`=#REF!*5500`) | **Broken Reference** | Missing basement area reference. DS16 uses configurable `basement_area_sqm * basement_rate_per_sqm` (`0` when no basement). |
| 9 | Missing 3rd salable-unit formula chain | `FINANCIAL VIABILITY!Row 52` (`D52` has formula; `E52:I52` present in extract: `E52=D52+300`, `H52=E52*G52`, `I52=H52*F52`) | **Valid Excel Formula** | All 3 rows (`50, 51, 52`) actually have complete formulas in `Sample Financial Viability Asolkar Sir.xlsx` (`60,911,401.14` each). |
| 10 | Incomplete total-receipts formula | `FINANCIAL VIABILITY!I53` (`=SUM(I50:J50)`) | **Incomplete Formula (Excel Bug)** | Sums only Row 50 (`60,911,401.14`) instead of `I50:I52` (`182,734,203.42`). DS16 intentionally sums all active developer rows (`182,734,203.42`). |
| 11 | Project profit dependency on incomplete `I53` | `FINANCIAL VIABILITY!D63=I53`, `D64=D63-D62` | **Excel Formula Error Cascade** | Original Excel `D64 = 22,756,409.91` uses `I53 = 60,911,401.14` and `J43 = 38,154,991.23` (where `J40` was blank). DS16 computes `Total Receipts - Total Project Cost`. |
| 12 | Absent Gross/Net Savings, ROI, Initial Investment | `FINANCIAL VIABILITY!Rows 54–57` | **Incomplete / Absent Formulas** | Labels only, no formulas in Excel. DS16 returns `null` / `'Not defined'` and never invents formulas. |

---

## 2. DS16 Implementation Discrepancies Found & Corrected

1. **`SQM_TO_SQFT` Constant:** DS16 used `10.7639104167` instead of Excel's `10.764`.
2. **Financial P-Line Area Basis:** `calculateFinancialMetrics()` used floor-wise P-Line sum (`totalProposedPlineSqm`) instead of FSI-table Proposed P-Line (`J6`), unless `area_basis_source === 'floor_wise'`.
3. **Amalgamation Default Rate:** Defaulted `rate_multiplier` to `0` instead of Excel's `200`.
4. **Labour Welfare on Parking:** Forced `is_manual: true` (`0`) instead of `parking_area_sqm * estimatedCostBRate * 0.01`.
5. **Category C Defaults & Extra Consultants Fee:** Used `10k/15k/300k/350k` + `2.5%` consultants fee instead of Excel's `100k/25k/500k/300k` and `0%` consultants fee.
6. **Premature Rounding in Salable Units:** Rounded `superSqft` to 2dp before multiplying by `rate_per_sqft`, causing a `₹58.86` error per row (`60,911,460.00` vs `60,911,401.14`).
7. **Dividing Factor Reconciliation:** Missing `reconciliations` (`F34..F39`) in `calculateAreaMetrics()`.
8. **Loading Zero-Pct & Stale Resurrection:** UI coerced `null` to `0` on mode switch; engine resurrected stale `super_buildup_area_sqft` when `loading = 0` or `not_configured`.
9. **Floor Owners vs Saleable Column Mapping:** Excel `Area (SQ M)` has `Col H = P-Line - Lobby` (Owners) and `Col I = Saleable` (manual); DS16 maps `builtup_for_sale_sqm = P-Line - Lobby` and `builtup_for_owners_sqm = 0` (retained for backward compatibility with existing salable-unit floor linking).
