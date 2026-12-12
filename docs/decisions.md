# DS16 Open Questions & Architecture Decisions

This file tracks every open question from the DS16 Master Build specification (`Sample_Financial_Viability_Asolkar_Sir.xlsx`), what it blocks, and the safe default currently active in the ruleset configuration.

When a question is answered by the business owner, update the ruleset configuration, the golden fixture (`tests/golden/asolkar_plot82.json`), and this document in the **same commit**.

| ID | Question | Blocks | Safe Default Until Answered | Status |
|---|---|---|---|---|
| **Q1** | Is the financial area basis the FSI-table P-Line (`926.64` m²) or the active floor-wise total? | Section 5 area basis | FSI-table P-Line value, with a visible warning (`FINANCIAL_AREA_BASIS_MISMATCH`) when it differs from the active floor-wise total | Open |
| **Q2** | Exact commercial/residential built-up split rule for ancillary. | Section 4.4 (Ancillary) | 100% residential (`commercial_pct = 0`, `residential_pct = 100`), which reproduces the workbook | Open |
| **Q3** | Should the reconciliation TDR factor (`0.30`) equal the proposed TDR factor (`0.545`)? Using `0.545` changes Paid FSI required from `228.68` m² to `162.53` m². | Section 4.7 (Reconciliations) | Keep `recon.tdr_factor = 0.30`, flagged with warning | Open |
| **Q4** | What is "Built up for Sale"? Is it additional to P-Line (e.g. includes areas outside the FSI P-Line)? The workbook allocation exceeds P-Line. | Section 4.8, unit area sources | Warning only (`FLOOR_ALLOCATION_MISMATCH`), never clamp | Open |
| **Q5** | Should each floor's area appear in one unit row only? | Section 6.1 (Receipts) | Warn on reuse (`UNIT_FLOOR_OVERLAP`) | Open |
| **Q6** | Plot cost rate: `30,000` (label) or `50,000` (formula) per m²? | Category H (Plot cost) | `50,000` per m² (formula), flagged | Open |
| **Q7** | Formulas for Gross Savings, Net Savings, ROI, Initial Investment. | Section 6.2 (Viability) | Return `"Not defined"` in API and UI, never `0` | Open |
| **Q8** | Margin divisor: `5` (m² sheet) or `6` (ft² sheet)? | Section 4.7 (Margin) | `margin.divisor = 5` | Open |
| **Q9** | Line-level rounding policy for charges (none vs 2 dp). | Money totals | 2 decimal places (`ROUND_HALF_UP`) per line, ₹1 test tolerance | Open |
| **Q10** | Exact value of `area.m2_to_ft2`: `10.764` (workbook) or `10.7639`? | All ft² display values | `10.764` | Open |
