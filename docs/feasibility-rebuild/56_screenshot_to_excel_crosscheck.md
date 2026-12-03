# Screenshot-to-Excel Cross-Check (`Financial Statement for Society`)

**Document ID:** `docs/feasibility-rebuild/56_screenshot_to_excel_crosscheck.md`  
**Audit Date:** 2026-12-03  
**Audit Mode:** STRICTLY READ-ONLY

---

## 1. Source B Availability Status

The supplied screenshot image showing `FINANCIAL STATEMENT OF REDEVELOPMENT` (Source B) **was not found anywhere in the workspace** (`d:\Freelance\ds16-v1`), `docs/feasibility-rebuild/reference/`, or `server/uploads/`. All other workspace images (`WhatsApp Image 2026-11-26...` and `2026-11-27...`) were inspected and confirmed to be Manewada Area Statement/Financial Viability images and DS16 UI annotations.

Therefore, this cross-check compares:
1. **Excel Workbook (`Financial Statement for Society` worksheet)** — exact values read via `openpyxl` from `( AKSHAY GULHANE ) Area Statement__25 NOV._2026.xlsx`.
2. **Audit Brief Section 5 Expected Values** — the transcription provided in the audit request.

---

## 2. Plot-Wise & Combined Comparison Table

| Plot | Cell | Particular | Excel Stored Value | Excel Formula / Type | Section 5 Brief Value | Match? | Discrepancy & Notes |
|---|---|---|---|---|---|---|---|
| **Plot 01** | `D7` | Cost of Construction | `340,845,618.00` (₹34,08,45,618) | Manual value | `₹34,08,45,618` | **MATCH** | Exact match |
| **Plot 01** | `D8` | Cost of TDR | `86,833,328.00` (₹8,68,33,328) | Manual value | `₹8,68,33,328` | **MATCH** | Exact match |
| **Plot 01** | `D9` | Sanctioning Cost | `64,461,186.00` (₹6,44,61,186) | Manual value | `₹6,44,61,186` | **MATCH** | Exact match |
| **Plot 01** | `D10` | `Liasoning Cost` *(Excel spelling)* | `925,000.00` (**₹9,25,000**) | Manual value | **₹92,50,000** | **MISMATCH** | **10x difference:** Excel stores ₹9.25 Lakh; Section 5 lists ₹92.50 Lakh |
| **Plot 01** | `D11` | Rent to be Given | `18,216,000.00` (₹1,82,16,000) | Manual value | `₹1,82,16,000` | **MATCH** | Exact match |
| **Plot 01** | `D12` | Expected Profit from Salable Components | `124,019,192.00` (**₹12,40,19,192**) | Manual value | **₹1,24,01,919.20** | **MISMATCH** | **10x difference:** Excel stores ₹12.40 Cr; Section 5 lists ₹1.24 Cr (shifted decimal) |
| **Plot 02** | `D16` | Cost of Construction | `81,040,944.00` (₹8,10,40,944) | Manual value | `₹8,10,40,944` | **MATCH** | Exact match |
| **Plot 02** | `D17` | Cost of TDR | `15,654,026.00` (₹1,56,54,026) | Manual value | `₹1,56,54,026` | **MATCH** | Exact match |
| **Plot 02** | `D18` | Sanctioning Cost | `19,519,797.00` (₹1,95,19,797) | Manual value | `₹1,95,19,797` | **MATCH** | Exact match |
| **Plot 02** | `D19` | `Liasoning Cost` *(Excel spelling)* | `925,000.00` (**₹9,25,000**) | Manual value | **₹92,50,000** | **MISMATCH** | **10x difference:** Excel stores ₹9.25 Lakh; Section 5 lists ₹92.50 Lakh |
| **Plot 02** | `D20` | Rent to be Given | `3,024,000.00` (₹30,24,000) | Manual value | `₹30,24,000` | **MATCH** | Exact match |
| **Plot 02** | `D21` | Expected Profit from Salable Components | `27,748,561.00` (₹2,77,48,561) | Manual value | `₹2,77,48,561` | **MATCH** | Exact match |
| **Combined** | `D24` | Total Profit from Plot No. 01 & 02 | `151,767,753.00` (**₹15,17,67,753**) | Formula `=D12+D21` | **₹1,51,76,753** | **MISMATCH** | **10x + missing digit:** Excel `124,019,192 + 27,748,561 = 151,767,753` is mathematically consistent; Section 5 `₹1,51,76,753` is neither `1,24,01,919.20 + 2,77,48,561` (`4,01,50,480.20`) nor `15,17,67,753` |

---

## 3. Source Classification & Business Rule Difference

1. **Workbook Behaviour:** In `Financial Statement for Society`, all 12 plot-level figures (`D7:D12` and `D16:D21`) are **hardcoded manual numbers** with no formulas linking to `FINANCIAL VIABILITY` or `AREA BASIC (SQ M)`. Only `D24` (`=D12+D21`) is formula-derived.
2. **DS16 Approved Behaviour:** DS16 requires the 5 cost components (`Cost of Construction`, `Cost of TDR`, `Sanctioning Cost`, `Liaisoning Cost`, `Rent to be Given`) to be **calculated** from DS16 financial calculations, while `Expected Profit from Salable Components` remains a **manual input** per plot and `Total Profit from All Plots` is `SUM(Expected Profit)`.
3. **Action Required:** Client must supply the original `FINANCIAL STATEMENT OF REDEVELOPMENT` screenshot file so the visual amounts can be verified independently.
