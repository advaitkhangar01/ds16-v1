# DS16 Three Plot Classification Implementation Report

## 1. Previous versus new classifications

The legacy boolean `is_gunthewari` remains for compatibility. New records and calculations use `plot_classification`: `nmc`, `nmrda`, or `gunthewari`. Legacy false maps to NMC and true maps to Gunthewari. No legacy row is inferred as NMRDA. The single-project, single-plot model is unchanged.

## 2. Exact master table implemented

Factors below are sourced from `shared/plotClassificationMaster.json`, used by both the client presentation and server calculation engine. Road bands are lower-inclusive and upper-exclusive; exact boundary widths enter the next band.

| Classification | Road width | Basic FSI | Premium FSI | Total TDR | Regular TDR | Slum TDR |
|---|---|---:|---:|---:|---:|---:|
| NMC | Below 9 m | 1.10 | N/A | 0 | 0 | 0 |
| NMC | 9–12 m | 1.10 | 0.50 | 0.40 | 0.20 | 0.20 |
| NMC | 12–15 m | 1.10 | 0.50 | 0.65 | 0.325 | 0.325 |
| NMC | 15–24 m | 1.10 | 0.50 | 0.90 | 0.45 | 0.45 |
| NMC | 24–30 m | 1.10 | 0.50 | 1.15 | 0.575 | 0.575 |
| NMC | 30 m+ | 1.10 | 0.50 | 1.40 | 0.70 | 0.70 |
| NMRDA | Below 9 m | 1.10 | N/A | 0 | 0 | 0 |
| NMRDA | 9–12 m | 1.10 | 0.30 | 0.30 | 0.15 | 0.15 |
| NMRDA | 12–15 m | 1.10 | 0.30 | 0.60 | 0.30 | 0.30 |
| NMRDA | 15–24 m | 1.10 | 0.30 | 0.70 | 0.35 | 0.35 |
| NMRDA | 24–30 m | 1.10 | 0.30 | 0.90 | 0.45 | 0.45 |
| NMRDA | 30 m+ | 1.10 | 0.30 | 1.10 | 0.55 | 0.55 |
| Gunthewari | Below 9 m | 1.10 | N/A | 0 | 0 | 0 |
| Gunthewari | 9–12 m | 1.10 | 0.50 | 0.20 | 0.10 | 0.10 |
| Gunthewari | 12–15 m | 1.10 | 0.50 | 0.325 | 0.1625 | 0.1625 |
| Gunthewari | 15–24 m | 1.10 | 0.50 | 0.45 | 0.225 | 0.225 |
| Gunthewari | 24–30 m | 1.10 | 0.50 | 0.575 | 0.2875 | 0.2875 |
| Gunthewari | 30 m+ | 1.10 | 0.50 | 0.70 | 0.35 | 0.35 |

## 3. Database changes and legacy mapping

Migration `053_three_plot_classifications_master_table.sql` adds classification and band columns, backfills legacy rows, applies defaults and check constraints. A NULL legacy road width maps to Below 9 m; the implementation preserves historical area/financial/snapshot inputs. The migration has not been executed against any database.

## 4. Frontend changes

The Area Statement form offers only the three new classification labels and six road-width categories, and presents factors plus permissible areas from the shared JSON. Classification or band changes clear proposed FSI/TDR overrides. Client-side validation is advisory; the backend remains authoritative.

## 5. Backend calculation changes

The area engine resolves Basic, Premium, Total TDR, Regular TDR and Slum TDR from the master table. Gunthewari Regular TDR is enabled. Below 9 m uses a null Premium factor and zero permissible/proposed Premium allowance. TDR area is the sum of Regular and Slum areas once; no double count is applied. API validation rejects unsupported factors and proposed usage beyond component or combined eligibility.

## 6. API compatibility

The API accepts/returns the new classification and road-width category while retaining `is_gunthewari` compatibility. Legacy false maps to NMC on migration; true maps to Gunthewari. Existing numeric road width inputs are bucketed with exact-boundary-next-band behavior.

## 7. Financial viability impact

Existing financial formulas are retained. Corrected proposed area metrics continue to feed existing statutory charges, TDR costs, construction costs, receipts, and profit calculations. No new classification-based charge was introduced. Runtime end-to-end financial checks remain pending.

## 8. PDF/Excel changes

Both exporters consume the shared report model and engine metrics; banners show classification and road-width category, and the Area Statement labels Premium FSI (N/A when inapplicable), Regular TDR, and Slum TDR without obsolete Slum-only language. Unit checks confirm the common model and generated Excel factor outputs agree; PDF generation was smoke-checked. Full API export parity remains unverified.

## 9. Test results

The isolated unit regression suite covers all 18 combinations, permissible area outputs, boundary bucketing, below-9 behavior, Gunthewari split, validation rejection, and report/Excel/PDF output. The focused Jest suite passes: 27 tests. `npm run build` passes. The configured test target is `localhost:5432/ds16_test`. A database-backed persistence/export test was attempted but PostgreSQL was unreachable (`AggregateError` during the initial pool query); the migration was therefore not applied, and no fixture records were created.

## 10. Remaining risks and limitations

The migration is unexecuted, so database save/reload and backfill behavior remain unverified. Historical snapshot rendering uses stored snapshot content and may preserve legacy calculation output by design. API-level export parity, visual rendering, financial end-to-end impact, and unrelated module regression still require verification.
