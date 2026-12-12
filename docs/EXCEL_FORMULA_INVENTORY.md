# DS16 — Phase 1: Original Excel Formula Inventory

**Authoritative Source Workbook:** `Sample Financial Viability Asolkar Sir.xlsx`  
**Calculation Engine Used:** Microsoft Excel 16.0 COM (`CalculateFullRebuild()`) cross-checked against `openpyxl` cached values.  
**Other Workbooks Found (Not Combined):** `( AKSHAY GULHANE ) Area Statement__25 NOV._2026.xlsx`, `DS16_Feasibility_Akshay_Gulhane_Dabha.xlsx` (excluded as non-authoritative).  

**Workbook Metadata:**
- Defined / Named Ranges: `0` (none)
- External Workbook Links: `0` (none)

## Summary Counts

- **Total Formulas Extracted:** 319
- **Verified / Resolvable Formulas:** 281
- **Broken / Unresolved (`#REF!`) Formulas:** 38

## Worksheet: `PLOT NO. 01 Area (SQ ft)`

- **Hidden Rows:** `[37, 38, 39, 40, 41, 42, 43]`
- **Hidden Columns:** `[]`
- **Merged Ranges:** `42` (B42:D42, B11:D11, B14:D14, B8:D8, B22:C22, B13:D13, A16:A17, B29:D29, B38:D38, B34:D34, B10:D10, B28:D28, A2:F2, B37:D37, C16:D16...)

| Cell | Row/Col Label | Formula | Input Refs | Excel Output | Unit | Format | Input Type | Status |
|---|---|---|---|---|---|---|---|---|
| `A2` | -2146826265 [Sr. No] | `=#REF!` | `Literal/None` | `#REF!` | ft² | `General` | Unresolved | Unresolved (`#REF!`) |
| `E6` | 1 / Area Of Plot [Permisible] | `='Area (SQ M)'!E6*10.764` | `'Area (SQ M)'!E6` | `2906.28` | ft² | `0.000` | Calculated | Verified |
| `E7` | 2 / As Per City Survey Record [Permisible] | `='Area (SQ M)'!E7*10.764` | `'Area (SQ M)'!E7` | `2906.28` | ft² | `0.000` | Calculated | Verified |
| `E8` | 3 / As per site [Permisible] | `='Area (SQ M)'!E8*10.764` | `'Area (SQ M)'!E8` | `2906.28` | ft² | `0.000` | Calculated | Verified |
| `E9` | 4 / Deductions For Proposed D.P. [Permisible] | `='Area (SQ M)'!E9*10.764` | `'Area (SQ M)'!E9` | `0` | ft² | `0.000` | Calculated | Verified |
| `E10` | A / Plotable area [Permisible] | `='Area (SQ M)'!E10*10.764` | `'Area (SQ M)'!E10` | `2906.28` | ft² | `0.000` | Calculated | Verified |
| `F10` | A / Plotable area [Proposed] | `='Area (SQ M)'!F10*10.764` | `'Area (SQ M)'!F10` | `2906.28` | ft² | `0.000` | Calculated | Verified |
| `E11` | B / Permissible FSI - 1.25 Times of Plot Area [Permisible] | `='Area (SQ M)'!E11*10.764` | `'Area (SQ M)'!E11` | `3196.908` | ft² | `0.000` | Calculated | Verified |
| `F11` | B / Permissible FSI - 1.25 Times of Plot Area [Proposed] | `='Area (SQ M)'!F11*10.764` | `'Area (SQ M)'!F11` | `3196.908` | ft² | `0.000` | Calculated | Verified |
| `E12` | C / Paid FSI (50% of Plot Area) [Permisible] | `='Area (SQ M)'!E12*10.764` | `'Area (SQ M)'!E12` | `1453.14` | ft² | `0.000` | Calculated | Verified |
| `F12` | C / Paid FSI (50% of Plot Area) [Proposed] | `='Area (SQ M)'!F12*10.764` | `'Area (SQ M)'!F12` | `1453.14` | ft² | `0.000` | Calculated | Verified |
| `E13` | D / TDR (100% of Plot Area) [Permisible] | `='Area (SQ M)'!E13*10.764` | `'Area (SQ M)'!E13` | `1889.082` | ft² | `0.000` | Calculated | Verified |
| `F13` | D / TDR (100% of Plot Area) [Proposed] | `='Area (SQ M)'!F13*10.764` | `'Area (SQ M)'!F13` | `1583.9226` | ft² | `0.000` | Calculated | Verified |
| `E14` | E / Total Builtup Area (B+C+D) [Permisible] | `='Area (SQ M)'!E14*10.764` | `'Area (SQ M)'!E14` | `6539.13` | ft² | `0.000` | Calculated | Verified |
| `F14` | E / Total Builtup Area (B+C+D) [Proposed] | `='Area (SQ M)'!F14*10.764` | `'Area (SQ M)'!F14` | `6233.9706` | ft² | `0.000` | Calculated | Verified |
| `E15` | F / TOTAL FSI [Permisible] | `='Area (SQ M)'!E15*10.764` | `'Area (SQ M)'!E15` | `24.219` | dimensionless (ratio) | `0.000` | Calculated | Verified |
| `F15` | F / TOTAL FSI [Proposed] | `='Area (SQ M)'!F15*10.764` | `'Area (SQ M)'!F15` | `23.08878` | dimensionless (ratio) | `0.000` | Calculated | Verified |
| `E16` | G / ANCILLARY / Comm. = 80% [Permisible] | `='Area (SQ M)'!E16*10.764` | `'Area (SQ M)'!E16` | `0` | ft² | `0.000` | Calculated | Verified |
| `F16` | G / ANCILLARY / Comm. = 80% [Proposed] | `='Area (SQ M)'!F16*10.764` | `'Area (SQ M)'!F16` | `0` | ft² | `0.000` | Calculated | Verified |
| `E17` | Residential = 60% [Permisible] | `='Area (SQ M)'!E17*10.764` | `'Area (SQ M)'!E17` | `3923.478` | ft² | `0.000` | Calculated | Verified |
| `F17` | Residential = 60% [Proposed] | `='Area (SQ M)'!F17*10.764` | `'Area (SQ M)'!F17` | `3740.38236` | ft² | `0.000` | Calculated | Verified |
| `E18` | H / Total Permissible P-Line Area (G+E) [Permisible] | `='Area (SQ M)'!E18*10.764` | `'Area (SQ M)'!E18` | `10462.608` | ft² | `0.000` | Calculated | Verified |
| `F18` | H / Total Permissible P-Line Area (G+E) [Proposed] | `='Area (SQ M)'!F18*10.764` | `'Area (SQ M)'!F18` | `9974.35296` | ft² | `0.000` | Calculated | Verified |
| `F21` | Ground Floor P Line Area [Proposed] | `='Area (SQ M)'!F23*10.764` | `'Area (SQ M)'!F23` | `211.426488` | ft² | `0.000` | Calculated | Verified |
| `G21` | Ground Floor P Line Area [Lobby Area] | `='Area (SQ M)'!G23*10.764` | `'Area (SQ M)'!G23` | `211.426488` | ft² | `0.000` | Calculated | Verified |
| `H21` | Ground Floor P Line Area [Built up for Owners] | `='Area (SQ M)'!H23*10.764` | `'Area (SQ M)'!H23` | `0` | ft² | `0.000` | Calculated | Verified |
| `I21` | Ground Floor P Line Area [Built up for Sale] | `='Area (SQ M)'!I23*10.764` | `'Area (SQ M)'!I23` | `609.417853` | ft² | `0.000` | Calculated | Verified |
| `F22` | First Floor P Line Area / Commercial [Proposed] | `='Area (SQ M)'!F24*10.764` | `'Area (SQ M)'!F24` | `1462.429332` | ft² | `0.000` | Calculated | Verified |
| `G22` | First Floor P Line Area / Commercial [Lobby Area] | `='Area (SQ M)'!G24*10.764` | `'Area (SQ M)'!G24` | `211.40496` | ft² | `0.000` | Calculated | Verified |
| `H22` | First Floor P Line Area / Commercial [Built up for Owners] | `='Area (SQ M)'!H24*10.764` | `'Area (SQ M)'!H24` | `1251.024372` | ft² | `0.000` | Calculated | Verified |
| `I22` | First Floor P Line Area / Commercial [Built up for Sale] | `='Area (SQ M)'!I24*10.764` | `'Area (SQ M)'!I24` | `2601.702932` | ft² | `0.000` | Calculated | Verified |
| `F23` | Residential [Proposed] | `='Area (SQ M)'!#REF!*10.764` | `Literal/None` | `#REF!` | ft² | `0.000` | Unresolved | Unresolved (`#REF!`) |
| `G23` | Residential [Lobby Area] | `='Area (SQ M)'!#REF!*10.764` | `Literal/None` | `#REF!` | ft² | `0.000` | Unresolved | Unresolved (`#REF!`) |
| `H23` | Residential [Built up for Owners] | `='Area (SQ M)'!#REF!*10.764` | `Literal/None` | `#REF!` | ft² | `0.000` | Unresolved | Unresolved (`#REF!`) |
| `I23` | Residential [Built up for Sale] | `='Area (SQ M)'!#REF!*10.764` | `Literal/None` | `#REF!` | ft² | `0.000` | Unresolved | Unresolved (`#REF!`) |
| `F24` | Second Floor P Line Area [Proposed] | `='Area (SQ M)'!F25*10.764` | `'Area (SQ M)'!F25` | `1462.429332` | ft² | `0.000` | Calculated | Verified |
| `G24` | Second Floor P Line Area [Lobby Area] | `='Area (SQ M)'!G25*10.764` | `'Area (SQ M)'!G25` | `211.40496` | ft² | `0.000` | Calculated | Verified |
| `H24` | Second Floor P Line Area [Built up for Owners] | `='Area (SQ M)'!H25*10.764` | `'Area (SQ M)'!H25` | `1251.024372` | ft² | `0.000` | Calculated | Verified |
| `I24` | Second Floor P Line Area [Built up for Sale] | `='Area (SQ M)'!I25*10.764` | `'Area (SQ M)'!I25` | `2601.702932` | ft² | `0.000` | Calculated | Verified |
| `F25` | Third Floor P Line Area [Proposed] | `='Area (SQ M)'!F26*10.764` | `'Area (SQ M)'!F26` | `1462.429332` | ft² | `0.000` | Calculated | Verified |
| `G25` | Third Floor P Line Area [Lobby Area] | `='Area (SQ M)'!G26*10.764` | `'Area (SQ M)'!G26` | `211.40496` | ft² | `0.000` | Calculated | Verified |
| `H25` | Third Floor P Line Area [Built up for Owners] | `='Area (SQ M)'!H26*10.764` | `'Area (SQ M)'!H26` | `1251.024372` | ft² | `0.000` | Calculated | Verified |
| `I25` | Third Floor P Line Area [Built up for Sale] | `='Area (SQ M)'!I26*10.764` | `'Area (SQ M)'!I26` | `1406.834348` | ft² | `0.000` | Calculated | Verified |
| `F26` | Fourth Floor P Line Area [Proposed] | `='Area (SQ M)'!#REF!*10.764` | `Literal/None` | `#REF!` | ft² | `0.000` | Unresolved | Unresolved (`#REF!`) |
| `G26` | Fourth Floor P Line Area [Lobby Area] | `='Area (SQ M)'!#REF!*10.764` | `Literal/None` | `#REF!` | ft² | `0.000` | Unresolved | Unresolved (`#REF!`) |
| `H26` | Fourth Floor P Line Area [Built up for Owners] | `='Area (SQ M)'!#REF!*10.764` | `Literal/None` | `#REF!` | ft² | `0.000` | Unresolved | Unresolved (`#REF!`) |
| `I26` | Fourth Floor P Line Area [Built up for Sale] | `='Area (SQ M)'!#REF!*10.764` | `Literal/None` | `#REF!` | ft² | `0.000` | Unresolved | Unresolved (`#REF!`) |
| `F27` | Fifth Floor P Line Area [Proposed] | `='Area (SQ M)'!F27*10.764` | `'Area (SQ M)'!F27` | `1462.429332` | ft² | `0.000` | Calculated | Verified |
| `G27` | Fifth Floor P Line Area [Lobby Area] | `='Area (SQ M)'!G27*10.764` | `'Area (SQ M)'!G27` | `211.40496` | ft² | `0.000` | Calculated | Verified |
| `H27` | Fifth Floor P Line Area [Built up for Owners] | `='Area (SQ M)'!H27*10.764` | `'Area (SQ M)'!H27` | `1251.024372` | ft² | `0.000` | Calculated | Verified |
| `I27` | Fifth Floor P Line Area [Built up for Sale] | `='Area (SQ M)'!I27*10.764` | `'Area (SQ M)'!I27` | `0` | ft² | `0.000` | Calculated | Verified |
| `F28` | Sixth Floor P Line Area [Proposed] | `='Area (SQ M)'!F28*10.764` | `'Area (SQ M)'!F28` | `1462.429332` | ft² | `0.000` | Calculated | Verified |
| `G28` | Sixth Floor P Line Area [Lobby Area] | `='Area (SQ M)'!G28*10.764` | `'Area (SQ M)'!G28` | `211.40496` | ft² | `0.000` | Calculated | Verified |
| `H28` | Sixth Floor P Line Area [Built up for Owners] | `='Area (SQ M)'!H28*10.764` | `'Area (SQ M)'!H28` | `1251.024372` | ft² | `0.000` | Calculated | Verified |
| `I28` | Sixth Floor P Line Area [Built up for Sale] | `='Area (SQ M)'!I28*10.764` | `'Area (SQ M)'!I28` | `0` | ft² | `0.000` | Calculated | Verified |
| `F29` | Seventh Floor P Line Area [Proposed] | `='Area (SQ M)'!F30*10.764` | `'Area (SQ M)'!F30` | `1462.429332` | ft² | `0.000` | Calculated | Verified |
| `G29` | Seventh Floor P Line Area [Lobby Area] | `='Area (SQ M)'!G30*10.764` | `'Area (SQ M)'!G30` | `211.40496` | ft² | `0.000` | Calculated | Verified |
| `H29` | Seventh Floor P Line Area [Built up for Owners] | `='Area (SQ M)'!H30*10.764` | `'Area (SQ M)'!H30` | `1251.024372` | ft² | `0.000` | Calculated | Verified |
| `I29` | Seventh Floor P Line Area [Built up for Sale] | `='Area (SQ M)'!I30*10.764` | `'Area (SQ M)'!I30` | `0` | ft² | `0.000` | Calculated | Verified |
| `F30` | Eighth Floor P Line Area [Proposed] | `='Area (SQ M)'!#REF!*10.764` | `Literal/None` | `#REF!` | ft² | `0.000` | Unresolved | Unresolved (`#REF!`) |
| `G30` | Eighth Floor P Line Area [Lobby Area] | `='Area (SQ M)'!#REF!*10.764` | `Literal/None` | `#REF!` | ft² | `0.000` | Unresolved | Unresolved (`#REF!`) |
| `H30` | Eighth Floor P Line Area [Built up for Owners] | `='Area (SQ M)'!#REF!*10.764` | `Literal/None` | `#REF!` | ft² | `0.000` | Unresolved | Unresolved (`#REF!`) |
| `I30` | Eighth Floor P Line Area [Built up for Sale] | `='Area (SQ M)'!#REF!*10.764` | `Literal/None` | `#REF!` | ft² | `0.000` | Unresolved | Unresolved (`#REF!`) |
| `F31` | Ninth Floor P Line Area [Proposed] | `='Area (SQ M)'!#REF!*10.764` | `Literal/None` | `#REF!` | ft² | `0.000` | Unresolved | Unresolved (`#REF!`) |
| `G31` | Ninth Floor P Line Area [Lobby Area] | `='Area (SQ M)'!#REF!*10.764` | `Literal/None` | `#REF!` | ft² | `0.000` | Unresolved | Unresolved (`#REF!`) |
| `H31` | Ninth Floor P Line Area [Built up for Owners] | `='Area (SQ M)'!#REF!*10.764` | `Literal/None` | `#REF!` | ft² | `0.000` | Unresolved | Unresolved (`#REF!`) |
| `I31` | Ninth Floor P Line Area [Built up for Sale] | `='Area (SQ M)'!#REF!*10.764` | `Literal/None` | `#REF!` | ft² | `0.000` | Unresolved | Unresolved (`#REF!`) |
| `F33` | Eleventh Floor P Line Area [Proposed] | `='Area (SQ M)'!#REF!*10.764` | `Literal/None` | `#REF!` | ft² | `0.000` | Unresolved | Unresolved (`#REF!`) |
| `G33` | Eleventh Floor P Line Area [Lobby Area] | `='Area (SQ M)'!#REF!*10.764` | `Literal/None` | `#REF!` | ft² | `0.000` | Unresolved | Unresolved (`#REF!`) |
| `H33` | Eleventh Floor P Line Area [Built up for Owners] | `='Area (SQ M)'!#REF!*10.764` | `Literal/None` | `#REF!` | ft² | `0.000` | Unresolved | Unresolved (`#REF!`) |
| `I33` | Eleventh Floor P Line Area [Built up for Sale] | `='Area (SQ M)'!#REF!*10.764` | `Literal/None` | `#REF!` | ft² | `0.000` | Unresolved | Unresolved (`#REF!`) |
| `F34` | Twelveth Floor P Line Area [Proposed] | `='Area (SQ M)'!#REF!*10.764` | `Literal/None` | `#REF!` | ft² | `0.000` | Unresolved | Unresolved (`#REF!`) |
| `G34` | Twelveth Floor P Line Area [Lobby Area] | `='Area (SQ M)'!#REF!*10.764` | `Literal/None` | `#REF!` | ft² | `0.000` | Unresolved | Unresolved (`#REF!`) |
| `H34` | Twelveth Floor P Line Area [Built up for Owners] | `='Area (SQ M)'!#REF!*10.764` | `Literal/None` | `#REF!` | ft² | `0.000` | Unresolved | Unresolved (`#REF!`) |
| `I34` | Twelveth Floor P Line Area [Built up for Sale] | `='Area (SQ M)'!#REF!*10.764` | `Literal/None` | `#REF!` | ft² | `0.000` | Unresolved | Unresolved (`#REF!`) |
| `E35` | TOTAL [Permisible] | `=SUM(E21:E34)` | `E21:E34` | `43.5` | m | `0.00` | Calculated | Verified |
| `F36` | TOTAL PROPOSED P LINE AREA [Proposed] | `=SUM(F21:F35)` | `F21:F35` | `#REF!` | ft² | `0.000` | Calculated | Unresolved (`#REF!`) |
| `G36` | TOTAL PROPOSED P LINE AREA [Lobby Area] | `=SUM(G21:G35)` | `G21:G35` | `#REF!` | ft² | `0.00` | Calculated | Unresolved (`#REF!`) |
| `H36` | TOTAL PROPOSED P LINE AREA [Built up for Owners] | `=SUM(H21:H35)` | `H21:H35` | `#REF!` | ft² | `0.00` | Calculated | Unresolved (`#REF!`) |
| `I36` | TOTAL PROPOSED P LINE AREA [Built up for Sale] | `=SUM(I21:I35)` | `I21:I35` | `#REF!` | ft² | `0.00` | Calculated | Unresolved (`#REF!`) |
| `K36` | TOTAL PROPOSED P LINE AREA [K] | `=SUM(H36:I36)*10.764` | `H36:I36` | `#REF!` | ft² | `0.00` | Calculated | Unresolved (`#REF!`) |
| `F38` | PROPOSED AFTER DEDUCTING EXISTING CONSTRUCTION [Proposed] (HIDDEN) | `=F36-F37` | `F36, F37` | `#REF!` | ft² | `0.000` | Calculated | Unresolved (`#REF!`) |
| `F39` | DIVIDING FACTOR  1.6% [Proposed] (HIDDEN) | `=F38/1.6` | `F38` | `#REF!` | ft² | `0.000` | Calculated | Unresolved (`#REF!`) |
| `F40` | ANCILLARY AREA (A-B)=C [Proposed] (HIDDEN) | `=F36-F39` | `F36, F39` | `#REF!` | ft² | `0.000` | Calculated | Unresolved (`#REF!`) |
| `F41` | BASIC FSI 1.1 OF PLOT AREA [Proposed] (HIDDEN) | `=F10*1.1` | `F10` | `3196.908` | ft² | `0.000` | Calculated | Verified |
| `F42` | TDR 30 % Of Plot [Proposed] (HIDDEN) | `=F10*0.3` | `F10` | `871.884` | ft² | `0.000` | Calculated | Verified |
| `F43` | PAID FSI Required (B-D-E = F) [Proposed] (HIDDEN) | `=F39-F41-F42` | `F39, F41, F42` | `#REF!` | ft² | `0.000` | Calculated | Unresolved (`#REF!`) |

## Worksheet: `Area (SQ M)`

- **Hidden Rows:** `[33, 34, 35, 36, 37, 38, 39]`
- **Hidden Columns:** `[]`
- **Merged Ranges:** `59` (B60:D60, B14:D14, B67:D67, B61:D61, B23:D23, B57:D57, B8:D8, B64:E64, B73:D73, B53:D53, A16:A17, B20:E20, B78:D78, B29:D29, B69:D69...)

| Cell | Row/Col Label | Formula | Input Refs | Excel Output | Unit | Format | Input Type | Status |
|---|---|---|---|---|---|---|---|---|
| `E7` | 2 / As Per City Survey Record [Permisible] | `=E6` | `E6` | `270` | m² | `0.000` | Inherited/Linked | Verified |
| `E8` | 3 / As per site [Permisible] | `=E7` | `E7` | `270` | m² | `0.000` | Inherited/Linked | Verified |
| `E10` | A / Plotable area [Permisible] | `=E7` | `E7` | `270` | m² | `0.000` | Inherited/Linked | Verified |
| `F10` | A / Plotable area [Proposed] | `=E10` | `E10` | `270` | m² | `0.000` | Inherited/Linked | Verified |
| `E11` | B / Permissible FSI - 1.1 Times of Plot Area 1.1 / 1.1 [Permisible] | `=E10*1.1` | `E10` | `297` | m² | `0.000` | Calculated | Verified |
| `F11` | B / Permissible FSI - 1.1 Times of Plot Area 1.1 / 1.1 [Proposed] | `=F10*1.1` | `F10` | `297` | m² | `0.000` | Calculated | Verified |
| `E12` | C / Paid FSI (50% of Plot Area) .5 / 0.5 [Permisible] | `=E10*0.5` | `E10` | `135` | m² | `0.000` | Calculated | Verified |
| `F12` | C / Paid FSI (50% of Plot Area) .5 / 0.5 [Proposed] | `=F10*0.5` | `F10` | `135` | m² | `0.000` | Calculated | Verified |
| `E13` | D / TDR (65% of Plot Area) .65 / 0.65 [Permisible] | `=E10*0.65` | `E10` | `175.5` | m² | `0.000` | Calculated | Verified |
| `F13` | D / TDR (65% of Plot Area) .65 / 0.65 [Proposed] | `=F10*0.545` | `F10` | `147.15` | m² | `0.000` | Calculated | Verified |
| `E14` | E / Total Builtup Area (B+C+D) [Permisible] | `=E11+E12+E13` | `E11, E12, E13` | `607.5` | m² | `0.000` | Calculated | Verified |
| `F14` | E / Total Builtup Area (B+C+D) [Proposed] | `=F11+F12+F13` | `F11, F12, F13` | `579.15` | m² | `0.000` | Calculated | Verified |
| `E15` | F / TOTAL FSI = 1.1 + 0.5 + 0.65 = 2.25 / 2.25 [Permisible] | `=1.1+0.5+0.65` | `Literal/None` | `2.25` | dimensionless (ratio) | `0.000` | Calculated | Verified |
| `F15` | F / TOTAL FSI = 1.1 + 0.5 + 0.65 = 2.25 / 2.25 [Proposed] | `=F14/F10` | `F14, F10` | `2.145` | dimensionless (ratio) | `0.000` | Calculated | Verified |
| `E17` | Residential = 60% [Permisible] | `=E14*0.6` | `E14` | `364.5` | m² | `0.000` | Calculated | Verified |
| `F17` | Residential = 60% [Proposed] | `=F14*0.6` | `F14` | `347.49` | m² | `0.000` | Calculated | Verified |
| `E18` | H / Total Permissible P-Line Area (G+E) [Permisible] | `=E14+E16+E17` | `E14, E16, E17` | `972` | m² | `0.000` | Calculated | Verified |
| `F18` | H / Total Permissible P-Line Area (G+E) [Proposed] | `=F14+F17` | `F14, F17` | `926.64` | m² | `0.000` | Calculated | Verified |
| `R21` | Row 21 [R] | `=R17-R18` | `R17, R18` | `2154.717` | m² | `General` | Calculated | Verified |
| `G23` | Ground Floor P Line Area [Lobby Area] | `=F23` | `F23` | `19.642` | m² | `0.00` | Inherited/Linked | Verified |
| `K23` | Ground Floor P Line Area [K] | `=I23+H23+G23` | `I23, H23, G23` | `76.2583` | m² | `0.000` | Calculated | Verified |
| `H24` | First Floor P Line Area [Built up for Owners] | `=F24-G24` | `F24, G24` | `116.223` | m² | `0.000` | Calculated | Verified |
| `K24` | First Floor P Line Area [K] | `=I24+H24+G24` | `I24, H24, G24` | `377.5671` | m² | `0.000` | Calculated | Verified |
| `F25` | Second Floor P Line Area [Proposed] | `=F24` | `F24` | `135.863` | m² | `0.000` | Inherited/Linked | Verified |
| `G25` | Second Floor P Line Area [Lobby Area] | `=G24` | `G24` | `19.64` | m² | `0.00` | Inherited/Linked | Verified |
| `H25` | Second Floor P Line Area [Built up for Owners] | `=F25-G25` | `F25, G25` | `116.223` | m² | `0.000` | Calculated | Verified |
| `I25` | Second Floor P Line Area [Built up for Sale] | `=I24` | `I24` | `241.7041` | m² | `0.000` | Inherited/Linked | Verified |
| `K25` | Second Floor P Line Area [K] | `=I25+H25+G25` | `I25, H25, G25` | `377.5671` | m² | `0.000` | Calculated | Verified |
| `F26` | Third Floor P Line Area [Proposed] | `=F25` | `F25` | `135.863` | m² | `0.000` | Inherited/Linked | Verified |
| `G26` | Third Floor P Line Area [Lobby Area] | `=G25` | `G25` | `19.64` | m² | `0.00` | Inherited/Linked | Verified |
| `H26` | Third Floor P Line Area [Built up for Owners] | `=F26-G26` | `F26, G26` | `116.223` | m² | `0.000` | Calculated | Verified |
| `K26` | Third Floor P Line Area [K] | `=I26+H26+G26` | `I26, H26, G26` | `266.5611` | m² | `0.000` | Calculated | Verified |
| `N26` | Third Floor P Line Area [N] | `=E18-F32` | `E18, F32` | `1.317` | m² | `0.000` | Calculated | Verified |
| `F27` | Fourth Floor P Line Area [Proposed] | `=F26` | `F26` | `135.863` | m² | `0.000` | Inherited/Linked | Verified |
| `G27` | Fourth Floor P Line Area [Lobby Area] | `=G26` | `G26` | `19.64` | m² | `0.00` | Inherited/Linked | Verified |
| `H27` | Fourth Floor P Line Area [Built up for Owners] | `=F27-G27` | `F27, G27` | `116.223` | m² | `0.000` | Calculated | Verified |
| `K27` | Fourth Floor P Line Area [K] | `=I27+H27+G27` | `I27, H27, G27` | `135.863` | m² | `0.000` | Calculated | Verified |
| `F28` | Fifth Floor P Line Area [Proposed] | `=F27` | `F27` | `135.863` | m² | `0.000` | Inherited/Linked | Verified |
| `G28` | Fifth Floor P Line Area [Lobby Area] | `=G27` | `G27` | `19.64` | m² | `0.00` | Inherited/Linked | Verified |
| `H28` | Fifth Floor P Line Area [Built up for Owners] | `=F28-G28` | `F28, G28` | `116.223` | m² | `0.000` | Calculated | Verified |
| `K28` | Fifth Floor P Line Area [K] | `=H28+#REF!+G28` | `H28, G28` | `#REF!` | m² | `0.000` | Unresolved | Unresolved (`#REF!`) |
| `F29` | Sixth Floor P Line Area [Proposed] | `=F28` | `F28` | `135.863` | m² | `0.000` | Inherited/Linked | Verified |
| `G29` | Sixth Floor P Line Area [Lobby Area] | `=G28` | `G28` | `19.64` | m² | `0.00` | Inherited/Linked | Verified |
| `H29` | Sixth Floor P Line Area [Built up for Owners] | `=F29-G29` | `F29, G29` | `116.223` | m² | `0.000` | Calculated | Verified |
| `K29` | Sixth Floor P Line Area [K] | `=H29+#REF!+G29` | `H29, G29` | `#REF!` | m² | `0.000` | Unresolved | Unresolved (`#REF!`) |
| `F30` | Seventh Floor P Line Area [Proposed] | `=F29` | `F29` | `135.863` | m² | `0.000` | Inherited/Linked | Verified |
| `G30` | Seventh Floor P Line Area [Lobby Area] | `=G29` | `G29` | `19.64` | m² | `0.00` | Inherited/Linked | Verified |
| `H30` | Seventh Floor P Line Area [Built up for Owners] | `=F30-G30` | `F30, G30` | `116.223` | m² | `0.000` | Calculated | Verified |
| `K30` | Seventh Floor P Line Area [K] | `=H30+#REF!+G30` | `H30, G30` | `#REF!` | m² | `0.000` | Unresolved | Unresolved (`#REF!`) |
| `E31` | TOTAL [Permisible] | `=SUM(E23:E30)` | `E23:E30` | `19.95` | m | `0.00` | Calculated | Verified |
| `F32` | TOTAL PROPOSED P LINE AREA [Proposed] | `=SUM(F23:F31)` | `F23:F31` | `970.683` | m² | `0.000` | Calculated | Verified |
| `G32` | TOTAL PROPOSED P LINE AREA [Lobby Area] | `=SUM(G23:G31)` | `G23:G31` | `157.122` | m² | `0.00` | Calculated | Verified |
| `H32` | TOTAL PROPOSED P LINE AREA [Built up for Owners] | `=SUM(H23:H31)` | `H23:H31` | `813.561` | m² | `0.00` | Calculated | Verified |
| `I32` | TOTAL PROPOSED P LINE AREA [Built up for Sale] | `=SUM(I23:I31)` | `I23:I31` | `670.7226` | m² | `0.00` | Calculated | Verified |
| `K32` | TOTAL PROPOSED P LINE AREA [K] | `=SUM(H32:I32)*10.764` | `H32:I32` | `15976.82867` | ft² | `0.00` | Calculated | Verified |
| `F34` | PROPOSED AFTER DEDUCTING EXISTING CONSTRUCTION [Proposed] (HIDDEN) | `=F32-F33` | `F32, F33` | `970.683` | m² | `0.000` | Calculated | Verified |
| `F35` | DIVIDING FACTOR  1.6% [Proposed] (HIDDEN) | `=F34/1.6` | `F34` | `606.676875` | m² | `0.000` | Calculated | Verified |
| `F36` | ANCILLARY AREA (A-B)=C [Proposed] (HIDDEN) | `=F32-F35` | `F32, F35` | `364.006125` | m² | `0.000` | Calculated | Verified |
| `F37` | BASIC FSI 1.1 OF PLOT AREA [Proposed] (HIDDEN) | `=F10*1.1` | `F10` | `297` | m² | `0.000` | Calculated | Verified |
| `F38` | TDR 30 % Of Plot [Proposed] (HIDDEN) | `=F10*0.3` | `F10` | `81` | m² | `0.000` | Calculated | Verified |
| `F39` | PAID FSI Required (B-D-E = F) [Proposed] (HIDDEN) | `=F35-F37-F38` | `F35, F37, F38` | `228.676875` | m² | `0.000` | Calculated | Verified |
| `E41` | Margin [Permisible] | `=E31/5` | `E31` | `3.99` | m | `0.00` | Calculated | Verified |
| `H41` | Margin [Built up for Owners] | `=H32/H42` | `H32, H42` | `0.548117` | m² | `0%` | Calculated | Verified |
| `I41` | Margin [Built up for Sale] | `=I32/H42` | `I32, H42` | `0.451883` | m² | `0%` | Calculated | Verified |
| `K41` | Margin [K] | `=I32+H32` | `I32, H32` | `1484.2836` | m² | `0.00` | Calculated | Verified |
| `M41` | Margin [M] | `=K41*L41` | `K41, L41` | `15976.82867` | ft² | `General` | Calculated | Verified |
| `H42` | Row 42 [Built up for Owners] | `=H32+I32` | `H32, I32` | `1484.2836` | m² | `0.00` | Calculated | Verified |
| `J43` | Row 43 [J] | `=I43/I45` | `I43, I45` | `0` | ratio / % | `0%` | Calculated | Verified |
| `I44` | Row 44 [Built up for Sale] | `=F32` | `F32` | `970.683` | m² | `0.0000` | Inherited/Linked | Verified |
| `J44` | Row 44 [J] | `=I44/I45` | `I44, I45` | `1` | ratio / % | `0%` | Calculated | Verified |
| `I45` | Row 45 [Built up for Sale] | `=SUM(I43:I44)` | `I43:I44` | `970.683` | m² | `0.0000` | Calculated | Verified |
| `G49` | Ground Floor P Line Area [Lobby Area] | `=F49` | `F49` | `19.642` | m² | `0.00` | Inherited/Linked | Verified |
| `K49` | Ground Floor P Line Area [K] | `=F32-F58` | `F32, F58` | `60.041` | m² | `0.000` | Calculated | Verified |
| `H50` | First Floor P Line Area [Built up for Owners] | `=F50-G50` | `F50, G50` | `128.85` | m² | `0.000` | Calculated | Verified |
| `K50` | First Floor P Line Area [K] | `=K49/6` | `K49` | `10.006833` | m² | `General` | Calculated | Verified |
| `F51` | Second Floor P Line Area [Proposed] | `=F50` | `F50` | `148.5` | m² | `0.000` | Inherited/Linked | Verified |
| `G51` | Second Floor P Line Area [Lobby Area] | `=G50` | `G50` | `19.65` | m² | `0.00` | Inherited/Linked | Verified |
| `H51` | Second Floor P Line Area [Built up for Owners] | `=F51-G51` | `F51, G51` | `128.85` | m² | `0.000` | Calculated | Verified |
| `I51` | Second Floor P Line Area [Built up for Sale] | `=I50` | `I50` | `241.7041` | m² | `0.000` | Inherited/Linked | Verified |
| `F52` | Third Floor P Line Area [Proposed] | `=F51` | `F51` | `148.5` | m² | `0.000` | Inherited/Linked | Verified |
| `G52` | Third Floor P Line Area [Lobby Area] | `=G51` | `G51` | `19.65` | m² | `0.00` | Inherited/Linked | Verified |
| `H52` | Third Floor P Line Area [Built up for Owners] | `=F52-G52` | `F52, G52` | `128.85` | m² | `0.000` | Calculated | Verified |
| `F53` | Fourth Floor P Line Area [Proposed] | `=F52` | `F52` | `148.5` | m² | `0.000` | Inherited/Linked | Verified |
| `G53` | Fourth Floor P Line Area [Lobby Area] | `=G52` | `G52` | `19.65` | m² | `0.00` | Inherited/Linked | Verified |
| `H53` | Fourth Floor P Line Area [Built up for Owners] | `=F53-G53` | `F53, G53` | `128.85` | m² | `0.000` | Calculated | Verified |
| `K53` | Fourth Floor P Line Area [K] | `=135.863+K50` | `K50` | `145.869833` | m² | `General` | Calculated | Verified |
| `F54` | Fifth Floor P Line Area [Proposed] | `=F53` | `F53` | `148.5` | m² | `0.000` | Inherited/Linked | Verified |
| `G54` | Fifth Floor P Line Area [Lobby Area] | `=G53` | `G53` | `19.65` | m² | `0.00` | Inherited/Linked | Verified |
| `H54` | Fifth Floor P Line Area [Built up for Owners] | `=F54-G54` | `F54, G54` | `128.85` | m² | `0.000` | Calculated | Verified |
| `F55` | Sixth Floor P Line Area [Proposed] | `=F54` | `F54` | `148.5` | m² | `0.000` | Inherited/Linked | Verified |
| `G55` | Sixth Floor P Line Area [Lobby Area] | `=G54` | `G54` | `19.65` | m² | `0.00` | Inherited/Linked | Verified |
| `H55` | Sixth Floor P Line Area [Built up for Owners] | `=F55-G55` | `F55, G55` | `128.85` | m² | `0.000` | Calculated | Verified |
| `E57` | TOTAL [Permisible] | `=SUM(E49:E56)` | `E49:E56` | `19.8` | m | `0.00` | Calculated | Verified |
| `F58` | TOTAL PROPOSED P LINE AREA [Proposed] | `=SUM(F49:F57)` | `F49:F57` | `910.642` | m² | `0.000` | Calculated | Verified |
| `G58` | TOTAL PROPOSED P LINE AREA [Lobby Area] | `=SUM(G49:G57)` | `G49:G57` | `137.542` | m² | `0.00` | Calculated | Verified |
| `H58` | TOTAL PROPOSED P LINE AREA [Built up for Owners] | `=SUM(H49:H57)` | `H49:H57` | `773.1` | m² | `0.00` | Calculated | Verified |
| `I58` | TOTAL PROPOSED P LINE AREA [Built up for Sale] | `=SUM(I49:I57)` | `I49:I57` | `670.7226` | m² | `0.00` | Calculated | Verified |
| `E60` | Area Balance is [Permisible] | `=E18-F58` | `E18, F58` | `61.358` | m² | `0.000` | Calculated | Verified |
| `E61` | Margin [Permisible] | `=E57/5` | `E57` | `3.96` | m | `0.000` | Calculated | Verified |
| `G67` | Ground Floor P Line Area [Lobby Area] | `=F67` | `F67` | `0` | m² | `0.00` | Inherited/Linked | Verified |
| `H68` | First Floor P Line Area [Built up for Owners] | `=F68-G68` | `F68, G68` | `131.3675` | m² | `0.000` | Calculated | Verified |
| `G69` | Second Floor P Line Area [Lobby Area] | `=G68` | `G68` | `19.65` | m² | `0.00` | Inherited/Linked | Verified |
| `H69` | Second Floor P Line Area [Built up for Owners] | `=F69-G69` | `F69, G69` | `115.84` | m² | `0.000` | Calculated | Verified |
| `I69` | Second Floor P Line Area [Built up for Sale] | `=I68` | `I68` | `241.7041` | m² | `0.000` | Inherited/Linked | Verified |
| `F70` | Third Floor P Line Area [Proposed] | `=F68` | `F68` | `151.0175` | m² | `0.000` | Inherited/Linked | Verified |
| `G70` | Third Floor P Line Area [Lobby Area] | `=G69` | `G69` | `19.65` | m² | `0.00` | Inherited/Linked | Verified |
| `H70` | Third Floor P Line Area [Built up for Owners] | `=F70-G70` | `F70, G70` | `131.3675` | m² | `0.000` | Calculated | Verified |
| `F71` | Fourth Floor P Line Area [Proposed] | `=F69` | `F69` | `135.49` | m² | `0.000` | Inherited/Linked | Verified |
| `G71` | Fourth Floor P Line Area [Lobby Area] | `=G70` | `G70` | `19.65` | m² | `0.00` | Inherited/Linked | Verified |
| `H71` | Fourth Floor P Line Area [Built up for Owners] | `=F71-G71` | `F71, G71` | `115.84` | m² | `0.000` | Calculated | Verified |
| `F72` | Fifth Floor P Line Area [Proposed] | `=F70` | `F70` | `151.0175` | m² | `0.000` | Inherited/Linked | Verified |
| `G72` | Fifth Floor P Line Area [Lobby Area] | `=G71` | `G71` | `19.65` | m² | `0.00` | Inherited/Linked | Verified |
| `H72` | Fifth Floor P Line Area [Built up for Owners] | `=F72-G72` | `F72, G72` | `131.3675` | m² | `0.000` | Calculated | Verified |
| `F73` | Sixth Floor P Line Area [Proposed] | `=F71` | `F71` | `135.49` | m² | `0.000` | Inherited/Linked | Verified |
| `G73` | Sixth Floor P Line Area [Lobby Area] | `=G72` | `G72` | `19.65` | m² | `0.00` | Inherited/Linked | Verified |
| `H73` | Sixth Floor P Line Area [Built up for Owners] | `=F73-G73` | `F73, G73` | `115.84` | m² | `0.000` | Calculated | Verified |
| `E75` | TOTAL [Permisible] | `=SUM(E67:E74)` | `E67:E74` | `19.8` | m | `0.00` | Calculated | Verified |
| `F76` | TOTAL PROPOSED P LINE AREA [Proposed] | `=SUM(F67:F75)` | `F67:F75` | `859.5225` | m² | `0.000` | Calculated | Verified |
| `G76` | TOTAL PROPOSED P LINE AREA [Lobby Area] | `=SUM(G67:G75)` | `G67:G75` | `117.9` | m² | `0.00` | Calculated | Verified |
| `H76` | TOTAL PROPOSED P LINE AREA [Built up for Owners] | `=SUM(H67:H75)` | `H67:H75` | `741.6225` | m² | `0.00` | Calculated | Verified |
| `I76` | TOTAL PROPOSED P LINE AREA [Built up for Sale] | `=SUM(I67:I75)` | `I67:I75` | `670.7226` | m² | `0.00` | Calculated | Verified |
| `E78` | Area Balance is [Permisible] | `=E18-F76` | `E18, F76` | `112.4775` | m² | `0.000` | Calculated | Verified |
| `E79` | Margin [Permisible] | `=E75/5` | `E75` | `3.96` | m | `0.000` | Calculated | Verified |

## Worksheet: `FINANCIAL VIABILITY`

- **Hidden Rows:** `[]`
- **Hidden Columns:** `[]`
- **Merged Ranges:** `65` (H35:I35, B60:D60, C24:D24, H20:I20, C39:F39, C15:D15, H29:I29, H43:I43, I49:J49, C38:F38, H41:I41, C14:D14, H31:I31, C37:F37, H40:I40...)

| Cell | Row/Col Label | Formula | Input Refs | Excel Output | Unit | Format | Input Type | Status |
|---|---|---|---|---|---|---|---|---|
| `G4` | 270 / 1.1 [G] | `=D4+E4+F4` | `D4, E4, F4` | `2.25` | ratio | `0.00` | Calculated | Verified |
| `D5` | PERMISSIBLE / 297.0 [D] | `=C4*D4` | `C4, D4` | `297` | m² | `General` | Calculated | Verified |
| `E5` | PERMISSIBLE / 297.0 [E] | `=C4*E4` | `C4, E4` | `135` | m² | `General` | Calculated | Verified |
| `F5` | PERMISSIBLE / 297.0 [F] | `=C4*F4` | `C4, F4` | `175.5` | m² | `General` | Calculated | Verified |
| `G5` | PERMISSIBLE / 297.0 [G] | `=E5+D5+F5` | `E5, D5, F5` | `607.5` | m² | `0.000` | Calculated | Verified |
| `I5` | PERMISSIBLE / 297.0 [I] | `=G5*0.6` | `G5` | `364.5` | m² | `General` | Calculated | Verified |
| `J5` | PERMISSIBLE / 297.0 [J] | `=SUM(G5:I5)` | `G5:I5` | `972` | m² | `0.000` | Calculated | Verified |
| `D6` | PROPOSED / 297.0 [D] | `=C4*D4` | `C4, D4` | `297` | m² | `General` | Calculated | Verified |
| `E6` | PROPOSED / 297.0 [E] | `=C4*E4` | `C4, E4` | `135` | m² | `0.000` | Calculated | Verified |
| `F6` | PROPOSED / 297.0 [F] | `=C4*0.545` | `C4` | `147.15` | m² | `0.000` | Calculated | Verified |
| `G6` | PROPOSED / 297.0 [G] | `='Area (SQ M)'!F14` | `'Area (SQ M)'!F14` | `579.15` | m² | `0.000` | Calculated | Verified |
| `H6` | PROPOSED / 297.0 [H] | `='Area (SQ M)'!F16` | `'Area (SQ M)'!F16` | `0` | m² | `0.000` | Calculated | Verified |
| `I6` | PROPOSED / 297.0 [I] | `='Area (SQ M)'!F17` | `'Area (SQ M)'!F17` | `347.49` | m² | `0.000` | Calculated | Verified |
| `J6` | PROPOSED / 297.0 [J] | `=SUM(G6:I6)` | `G6:I6` | `926.64` | m² | `0.000` | Calculated | Verified |
| `E8` | ESTIMATED COST-A / 15000 [E] | `=J6` | `J6` | `926.64` | m² | `0.000` | Inherited/Linked | Verified |
| `G8` | ESTIMATED COST-A / 15000 [G] | `=E8*D8` | `E8, D8` | `13899600` | INR | `0.00` | Calculated | Verified |
| `E9` | ESTIMATED COST-B / 26620 [E] | `=J6` | `J6` | `926.64` | m² | `0.000` | Inherited/Linked | Verified |
| `G9` | ESTIMATED COST-B / 26620 [G] | `=E9*D9` | `E9, D9` | `24667156.8` | INR | `0.00` | Calculated | Verified |
| `E13` | 1 / PLAN REGISTRATION FEES [E] | `=J6` | `J6` | `926.64` | m² | `0.00` | Inherited/Linked | Verified |
| `H13` | 1 / PLAN REGISTRATION FEES [H] | `=G13*E13` | `G13, E13` | `5467.176` | INR | `0.00` | Calculated | Verified |
| `J13` | 1 / PLAN REGISTRATION FEES [J] | `=H13` | `H13` | `5467.176` | INR | `_ * #,##0.00_ ;_ * \-#,##0.00_ ;_ * "-"??_ ;_ @_ ` | Inherited/Linked | Verified |
| `E14` | 2 / SECURITY DEPOSIT(MAX-RS 75000.00) 1% [E] | `=G8` | `G8` | `13899600` | numeric | `0.00` | Inherited/Linked | Verified |
| `F14` | 2 / SECURITY DEPOSIT(MAX-RS 75000.00) 1% [F] | `=1/100` | `Literal/None` | `0.01` | numeric | `0.00` | Calculated | Verified |
| `G14` | 2 / SECURITY DEPOSIT(MAX-RS 75000.00) 1% [G] | `=F14*E14` | `F14, E14` | `138996` | INR | `0.00` | Calculated | Verified |
| `H14` | 2 / SECURITY DEPOSIT(MAX-RS 75000.00) 1% [H] | `=G14` | `G14` | `138996` | INR | `0.00` | Inherited/Linked | Verified |
| `E15` | 3 / STACKING CHARGES (MAX RS 50000.00).05% [E] | `=G8` | `G8` | `13899600` | numeric | `0.00` | Inherited/Linked | Verified |
| `G15` | 3 / STACKING CHARGES (MAX RS 50000.00).05% [G] | `=F15*E15` | `F15, E15` | `69498` | INR | `0.00` | Calculated | Verified |
| `H15` | 3 / STACKING CHARGES (MAX RS 50000.00).05% [H] | `=G15` | `G15` | `69498` | INR | `0.00` | Inherited/Linked | Verified |
| `N15` | 3 / STACKING CHARGES (MAX RS 50000.00).05% [N] | `='Area (SQ M)'!E78` | `'Area (SQ M)'!E78` | `112.4775` | numeric | `General` | Calculated | Verified |
| `E16` | 4 / ANCILLARY AREA (10% OF RR) [E] | `=I6` | `I6` | `347.49` | m² | `0.00` | Inherited/Linked | Verified |
| `F16` | 4 / ANCILLARY AREA (10% OF RR) [F] | `=G10*0.1` | `G10` | `2434` | numeric | `0.00` | Calculated | Verified |
| `G16` | 4 / ANCILLARY AREA (10% OF RR) [G] | `=F16*E16` | `F16, E16` | `845790.66` | INR | `0.00` | Calculated | Verified |
| `H16` | 4 / ANCILLARY AREA (10% OF RR) [H] | `=G16` | `G16` | `845790.66` | INR | `0.00` | Inherited/Linked | Verified |
| `J16` | 4 / ANCILLARY AREA (10% OF RR) [J] | `=H16` | `H16` | `845790.66` | INR | `_ * #,##0.00_ ;_ * \-#,##0.00_ ;_ * "-"??_ ;_ @_ ` | Inherited/Linked | Verified |
| `E17` | 5 / SEWER CONNECTION CHARGES [E] | `=J6` | `J6` | `926.64` | m² | `0.00` | Inherited/Linked | Verified |
| `G17` | 5 / SEWER CONNECTION CHARGES [G] | `=F17` | `F17` | `2.5` | INR | `0.00` | Inherited/Linked | Verified |
| `H17` | 5 / SEWER CONNECTION CHARGES [H] | `=G17*E17` | `G17, E17` | `2316.6` | INR | `0.00` | Calculated | Verified |
| `J17` | 5 / SEWER CONNECTION CHARGES [J] | `=H17` | `H17` | `2316.6` | INR | `_ * #,##0.00_ ;_ * \-#,##0.00_ ;_ * "-"??_ ;_ @_ ` | Inherited/Linked | Verified |
| `N17` | 5 / SEWER CONNECTION CHARGES [N] | `=N14-N15` | `N14, N15` | `62.5225` | numeric | `General` | Calculated | Verified |
| `E18` | 6 / DEVELOPMENT CHARGES (2% OF RR) [E] | `=J6` | `J6` | `926.64` | m² | `0.00` | Inherited/Linked | Verified |
| `F18` | 6 / DEVELOPMENT CHARGES (2% OF RR) [F] | `=G10*0.02` | `G10` | `486.8` | numeric | `0.00` | Calculated | Verified |
| `G18` | 6 / DEVELOPMENT CHARGES (2% OF RR) [G] | `=F18*E18` | `F18, E18` | `451088.352` | INR | `0.00` | Calculated | Verified |
| `H18` | 6 / DEVELOPMENT CHARGES (2% OF RR) [H] | `=G18` | `G18` | `451088.352` | INR | `0.00` | Inherited/Linked | Verified |
| `J18` | 6 / DEVELOPMENT CHARGES (2% OF RR) [J] | `=H18` | `H18` | `451088.352` | INR | `_ * #,##0.00_ ;_ * \-#,##0.00_ ;_ * "-"??_ ;_ @_ ` | Inherited/Linked | Verified |
| `E19` | 7 / PREMIUM FSI CHARGES (40% OF RR) [E] | `=E6` | `E6` | `135` | m² | `0.00` | Inherited/Linked | Verified |
| `F19` | 7 / PREMIUM FSI CHARGES (40% OF RR) [F] | `=G10*0.4` | `G10` | `9736` | numeric | `0.00` | Calculated | Verified |
| `G19` | 7 / PREMIUM FSI CHARGES (40% OF RR) [G] | `=F19*E19` | `F19, E19` | `1314360` | INR | `0.00` | Calculated | Verified |
| `H19` | 7 / PREMIUM FSI CHARGES (40% OF RR) [H] | `=G19` | `G19` | `1314360` | INR | `0.00` | Inherited/Linked | Verified |
| `J19` | 7 / PREMIUM FSI CHARGES (40% OF RR) [J] | `=H19` | `H19` | `1314360` | INR | `_ * #,##0.00_ ;_ * \-#,##0.00_ ;_ * "-"??_ ;_ @_ ` | Inherited/Linked | Verified |
| `E20` | 8 / TREE PLANTATION(RS 500.00/74.32 SQM(MAX 25000.00) [E] | `=J6` | `J6` | `926.64` | m² | `0.00` | Inherited/Linked | Verified |
| `F20` | 8 / TREE PLANTATION(RS 500.00/74.32 SQM(MAX 25000.00) [F] | `=E20/74.32` | `E20` | `12.468245` | numeric | `0` | Calculated | Verified |
| `H20` | 8 / TREE PLANTATION(RS 500.00/74.32 SQM(MAX 25000.00) [H] | `=G20*F20` | `G20, F20` | `6234.122713` | INR | `0.00` | Calculated | Verified |
| `J20` | 8 / TREE PLANTATION(RS 500.00/74.32 SQM(MAX 25000.00) [J] | `=H20` | `H20` | `6234.122713` | INR | `_ * #,##0.00_ ;_ * \-#,##0.00_ ;_ * "-"??_ ;_ @_ ` | Inherited/Linked | Verified |
| `E21` | 9 / HERITAGE FUND( 2% OF Development Charges) [E] | `=J18` | `J18` | `451088.352` | numeric | `0.00` | Inherited/Linked | Verified |
| `G21` | 9 / HERITAGE FUND( 2% OF Development Charges) [G] | `=F21*E21` | `F21, E21` | `9021.76704` | INR | `0.00` | Calculated | Verified |
| `H21` | 9 / HERITAGE FUND( 2% OF Development Charges) [H] | `=G21` | `G21` | `9021.76704` | INR | `0.00` | Inherited/Linked | Verified |
| `J21` | 9 / HERITAGE FUND( 2% OF Development Charges) [J] | `=H21` | `H21` | `9021.76704` | INR | `_ * #,##0.00_ ;_ * \-#,##0.00_ ;_ * "-"??_ ;_ @_ ` | Inherited/Linked | Verified |
| `O21` | 9 / HERITAGE FUND( 2% OF Development Charges) [O] | `=M21*N21` | `M21, N21` | `9974.35296` | INR | `General` | Calculated | Verified |
| `Q21` | 9 / HERITAGE FUND( 2% OF Development Charges) [Q] | `=O21*P21` | `O21, P21` | `17953835.328` | INR | `General` | Calculated | Verified |
| `E22` | 10 / LABOUR WELFARE CESS (1% of RR Const. cost) [E] | `=G9` | `G9` | `24667156.8` | numeric | `0.00` | Inherited/Linked | Verified |
| `G22` | 10 / LABOUR WELFARE CESS (1% of RR Const. cost) [G] | `=F22*E22` | `F22, E22` | `246671.568` | INR | `0.00` | Calculated | Verified |
| `H22` | 10 / LABOUR WELFARE CESS (1% of RR Const. cost) [H] | `=G22` | `G22` | `246671.568` | INR | `0.00` | Inherited/Linked | Verified |
| `J22` | 10 / LABOUR WELFARE CESS (1% of RR Const. cost) [J] | `=H22` | `H22` | `246671.568` | INR | `_ * #,##0.00_ ;_ * \-#,##0.00_ ;_ * "-"??_ ;_ @_ ` | Inherited/Linked | Verified |
| `Q22` | 10 / LABOUR WELFARE CESS (1% of RR Const. cost) [Q] | `=M22*P22` | `M22, P22` | `18532800` | INR | `General` | Calculated | Verified |
| `E23` | 11 / TDR LOADING CHARGES (3% OF RR RATES) [E] | `=F6` | `F6` | `147.15` | m² | `0.000` | Inherited/Linked | Verified |
| `F23` | 11 / TDR LOADING CHARGES (3% OF RR RATES) [F] | `=0.03*G10` | `G10` | `730.2` | numeric | `0.00` | Calculated | Verified |
| `G23` | 11 / TDR LOADING CHARGES (3% OF RR RATES) [G] | `=F23*E23` | `F23, E23` | `107448.93` | INR | `0.00` | Calculated | Verified |
| `H23` | 11 / TDR LOADING CHARGES (3% OF RR RATES) [H] | `=G23` | `G23` | `107448.93` | INR | `0.00` | Inherited/Linked | Verified |
| `J23` | 11 / TDR LOADING CHARGES (3% OF RR RATES) [J] | `=H23` | `H23` | `107448.93` | INR | `_ * #,##0.00_ ;_ * \-#,##0.00_ ;_ * "-"??_ ;_ @_ ` | Inherited/Linked | Verified |
| `Q23` | 11 / TDR LOADING CHARGES (3% OF RR RATES) [Q] | `=O21*P23` | `O21, P23` | `748076.472` | INR | `General` | Calculated | Verified |
| `E24` | 12 / AMALGAMATION CHARGES (RS 200.00 PER SQM) [E] | `=C4` | `C4` | `270` | m² | `General` | Inherited/Linked | Verified |
| `J24` | 12 / AMALGAMATION CHARGES (RS 200.00 PER SQM) [J] | `=G24*E24` | `G24, E24` | `54000` | INR | `_ * #,##0.00_ ;_ * \-#,##0.00_ ;_ * "-"??_ ;_ @_ ` | Calculated | Verified |
| `F25` | 13 / LABOUR WALFARE ON PARKING AREA [F] | `=E25*D9` | `E25, D9` | `5989500` | numeric | `General` | Calculated | Verified |
| `H25` | 13 / LABOUR WALFARE ON PARKING AREA [H] | `=F25*0.01` | `F25` | `59895` | INR | `General` | Calculated | Verified |
| `J25` | 13 / LABOUR WALFARE ON PARKING AREA [J] | `=H25` | `H25` | `59895` | INR | `_ * #,##0.00_ ;_ * \-#,##0.00_ ;_ * "-"??_ ;_ @_ ` | Inherited/Linked | Verified |
| `J26` | NMC/DEMAND RS [J] | `=SUM(J13:J25)` | `J13:J25` | `3227294.175753` | INR | `_ * #,##0.00_ ;_ * \-#,##0.00_ ;_ * "-"??_ ;_ @_ ` | Calculated | Verified |
| `D27` | 14 / COST OF TDR / 147.15 [D] | `=F6` | `F6` | `147.15` | m² | `0.000` | Inherited/Linked | Verified |
| `E27` | 14 / COST OF TDR / 147.15 [E] | `=G10*0.55` | `G10` | `13387` | INR/m² | `General` | Calculated | Verified |
| `J27` | 14 / COST OF TDR / 147.15 [J] | `=E27*D27` | `E27, D27` | `1969897.05` | INR | `_ * #,##0.00_ ;_ * \-#,##0.00_ ;_ * "-"??_ ;_ @_ ` | Calculated | Verified |
| `L33` | ENTERTAINMENT CHARGES [L] | `=J33+J32+J31+J30` | `J33, J32, J31, J30` | `925000` | INR | `_(* #,##0.00_);_(* \(#,##0.00\);_(* "-"??_);_(@_)` | Calculated | Verified |
| `L34` | EXTRA STAMP DUTY ON POTENTIAL [L] | `=L33+J26` | `L33, J26` | `4152294.175753` | INR | `_(* #,##0.00_);_(* \(#,##0.00\);_(* "-"??_);_(@_)` | Calculated | Verified |
| `J35` | TOTAL [J] | `=SUM(J30:J34)` | `J30:J34` | `925000` | INR | `_ * #,##0.00_ ;_ * \-#,##0.00_ ;_ * "-"??_ ;_ @_ ` | Calculated | Verified |
| `J36` | COST OF PLOT [J] | `=G36*50000` | `G36` | `13500000` | INR | `_ * #,##0.00_ ;_ * \-#,##0.00_ ;_ * "-"??_ ;_ @_ ` | Calculated | Verified |
| `G37` | COST OF CONSTRUCTION [G] | `=J6*20000` | `J6` | `18532800` | INR | `0.00` | Calculated | Verified |
| `J37` | COST OF CONSTRUCTION [J] | `=G37` | `G37` | `18532800` | INR | `_ * #,##0.00_ ;_ * \-#,##0.00_ ;_ * "-"??_ ;_ @_ ` | Inherited/Linked | Verified |
| `G40` | COST OF BASEMENT CONSTRUCTION [G] | `=#REF!*5500` | `Literal/None` | `#REF!` | INR | `0.00` | Unresolved | Unresolved (`#REF!`) |
| `G41` | RENT [G] | `=15000*3*24` | `Literal/None` | `1080000` | INR | `0.00` | Calculated | Verified |
| `G42` | STACKED PARKING [G] | `=10*200000` | `Literal/None` | `2000000` | INR | `0.00` | Calculated | Verified |
| `J43` | TOTAL (A+B+C+D+E+F+G) [J] | `=J37+J35+J27+J26+J40+J41+J42+J36` | `J37, J35, J27, J26, J40, J41, J42, J36` | `38154991.225753` | INR | `_ * #,##0.00_ ;_ * \-#,##0.00_ ;_ * "-"??_ ;_ @_ ` | Calculated | Verified |
| `D50` | RESIDENTIAL UNITS 01 / 3083.9667300000006 [D] | `=('Area (SQ M)'!F68+'Area (SQ M)'!F69)*10.764` | `'Area (SQ M)'!F68, 'Area (SQ M)'!F69` | `3083.96673` | ft² | `General` | Calculated | Verified |
| `E50` | RESIDENTIAL UNITS 01 / 3083.9667300000006 [E] | `=D50+300` | `D50` | `3383.96673` | ft² | `General` | Calculated | Verified |
| `H50` | RESIDENTIAL UNITS 01 / 3083.9667300000006 [H] | `=E50*G50` | `E50, G50` | `20303800.38` | INR | `_ * #,##0.00_ ;_ * \-#,##0.00_ ;_ * "-"??_ ;_ @_ ` | Calculated | Verified |
| `I50` | RESIDENTIAL UNITS 01 / 3083.9667300000006 [I] | `=H50*F50` | `H50, F50` | `60911401.14` | INR | `_ * #,##0.00_ ;_ * \-#,##0.00_ ;_ * "-"??_ ;_ @_ ` | Calculated | Verified |
| `D51` | RESIDENTIAL UNITS 01 / 3083.9667300000006 [D] | `=('Area (SQ M)'!F69+'Area (SQ M)'!F70)*10.764` | `'Area (SQ M)'!F69, 'Area (SQ M)'!F70` | `3083.96673` | ft² | `General` | Calculated | Verified |
| `E51` | RESIDENTIAL UNITS 01 / 3083.9667300000006 [E] | `=D51+300` | `D51` | `3383.96673` | ft² | `General` | Calculated | Verified |
| `H51` | RESIDENTIAL UNITS 01 / 3083.9667300000006 [H] | `=E51*G51` | `E51, G51` | `20303800.38` | INR | `_ * #,##0.00_ ;_ * \-#,##0.00_ ;_ * "-"??_ ;_ @_ ` | Calculated | Verified |
| `I51` | RESIDENTIAL UNITS 01 / 3083.9667300000006 [I] | `=H51*F51` | `H51, F51` | `60911401.14` | INR | `_ * #,##0.00_ ;_ * \-#,##0.00_ ;_ * "-"??_ ;_ @_ ` | Calculated | Verified |
| `D52` | RESIDENTIAL UNITS 01 / 3083.9667300000006 [D] | `=('Area (SQ M)'!F70+'Area (SQ M)'!F71)*10.764` | `'Area (SQ M)'!F70, 'Area (SQ M)'!F71` | `3083.96673` | ft² | `General` | Calculated | Verified |
| `E52` | RESIDENTIAL UNITS 01 / 3083.9667300000006 [E] | `=D52+300` | `D52` | `3383.96673` | ft² | `General` | Calculated | Verified |
| `H52` | RESIDENTIAL UNITS 01 / 3083.9667300000006 [H] | `=E52*G52` | `E52, G52` | `20303800.38` | INR | `_ * #,##0.00_ ;_ * \-#,##0.00_ ;_ * "-"??_ ;_ @_ ` | Calculated | Verified |
| `I52` | RESIDENTIAL UNITS 01 / 3083.9667300000006 [I] | `=H52*F52` | `H52, F52` | `60911401.14` | INR | `_ * #,##0.00_ ;_ * \-#,##0.00_ ;_ * "-"??_ ;_ @_ ` | Calculated | Verified |
| `I53` | 3 / Total [I] | `=SUM(I50:J50)` | `I50:J50` | `60911401.14` | INR | `_ * #,##0.00_ ;_ * \-#,##0.00_ ;_ * "-"??_ ;_ @_ ` | Calculated | Verified |
| `D62` | 1 / Project Cost / 38154991.22575259 [D] | `=J43` | `J43` | `38154991.225753` | numeric | `_ * #,##0_ ;_ * \-#,##0_ ;_ * "-"??_ ;_ @_ ` | Inherited/Linked | Verified |
| `M62` | 1 / Project Cost / 38154991.22575259 [M] | `=M60*M61` | `M60, M61` | `15000000` | INR | `General` | Calculated | Verified |
| `Q62` | 1 / Project Cost / 38154991.22575259 [Q] | `=O62/P62` | `O62, P62` | `333.333333` | INR | `General` | Calculated | Verified |
| `S62` | 1 / Project Cost / 38154991.22575259 [S] | `=Q62*R62` | `Q62, R62` | `4000` | INR | `General` | Calculated | Verified |
| `D63` | 2 / Receipts / 60911401.14000001 [D] | `=I53` | `I53` | `60911401.14` | numeric | `_ * #,##0_ ;_ * \-#,##0_ ;_ * "-"??_ ;_ @_ ` | Inherited/Linked | Verified |
| `O63` | 2 / Receipts / 60911401.14000001 [O] | `=O62-S62` | `O62, S62` | `6000` | INR | `General` | Calculated | Verified |
| `D64` | 3 / Profit / 22756409.914247416 [D] | `=D63-D62` | `D63, D62` | `22756409.914247` | numeric | `_ * #,##0_ ;_ * \-#,##0_ ;_ * "-"??_ ;_ @_ ` | Calculated | Verified |
