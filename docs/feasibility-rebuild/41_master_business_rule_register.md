# DS16 — Master Business Rule Register (Area Statement & Financial Viability)

**Document ID:** `docs/feasibility-rebuild/41_master_business_rule_register.md`  
**Audit Date:** 2026-12-01  
**Modules:** Project Details → Area & Financial Feasibility (`Area Statement`, `Financial Viability`)  
**Execution Phase:** Phase 1 — Read-Only Audit & Documentation (No code, schema, or data modified)  
**Baseline Reference:** DS16 Approved Business Rules & Formula Specification  

---

## Status Legend

- **PASS:** Fully implemented and independently verified across backend, DB, API, frontend, and exports.
- **FAIL:** Implementation differs from the approved rule.
- **PARTIAL:** Some functionality exists, but key requirements or channels are incomplete.
- **MISSING:** Rule is not implemented.
- **CONFLICT:** Multiple implementations or contradictory rules exist.
- **REQUIRES CLARIFICATION:** The business basis has not been approved.
- **NOT TESTED:** Verification could not be completed.

---

## Section A — Area Statement (`AS-01` to `AS-24`)

### `AS-01`: Project Plot Area Inheritance
- **Rule Name:** Project Plot Area Single Source of Truth
- **Description:** Existing Project Details Plot Area (`projects.area_sq_ft`) is authoritative. Area Statement must fetch and convert it automatically; it must not create an independently editable duplicate. Historical snapshots must remain preserved.
- **Approved Formula:** `plot_area_sqm = round(projects.area_sq_ft / 10.7639104167, 4)`
- **Input Fields:** `projects.area_sq_ft` (edited via Project Details or the "Edit in Project" modal `PATCH /api/projects/:projectId`)
- **Automatically Derived Fields:** `statement.plot_area_sqm`, `areaMetrics.plotAreaSqm`, `areaMetrics.plotAreaSqft`
- **Editable Fields:** None inside Area Statement directly (read-only/disabled; edits route to `PATCH /api/projects/:projectId`).
- **Validation Requirements:** Must be positive when edited in modal (`> 0`). If `projects.area_sq_ft` is missing/null, `plot_area_sqm` must not be fabricated from City Survey or Site Area.
- **Dependencies:** `AS-05` (Net Plotable Area), all FSI/TDR area derivations.
- **Backend Implementation:** [`server/routes/feasibility.js`](file:///d:/Freelance/ds16-v1/server/routes/feasibility.js#L72-L81), [`L138-L158`](file:///d:/Freelance/ds16-v1/server/routes/feasibility.js#L138-L158), [`L374-L382`](file:///d:/Freelance/ds16-v1/server/routes/feasibility.js#L374-L382); [`server/services/feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L702)
- **Database Storage:** `projects.area_sq_ft`, `project_area_statements.plot_area_sqm` (synced), `project_plot_area_reconciliation_audit` (migration 043)
- **Frontend Display:** [`AreaStatementForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx#L300-L326), [`L684-L698`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx#L684-L698); [`AreaFeasibilityTab.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaFeasibilityTab.jsx#L677-L709)
- **Export References:** Excel `'Area (SQ M)'!E5`, `'Area (SQ FT)'!E5`; PDF Table 1 Row `1`
- **Test Coverage:** `projectPlotAreaReconciliation.test.js`, `criticalAreaCorrection.test.js`
- **Approval Status:** **PASS**

### `AS-02`: City Survey Record Area
- **Rule Name:** Independent City Survey Record Measurement
- **Description:** Preserves City Survey (PR Card) area as an independent reference measurement. Never substituted into Net Plotable Area or Plot Area.
- **Approved Formula:** Direct input in canonical Sq. M. (`city_survey_area_sqft = city_survey_area_sqm × 10.7639104167`)
- **Input Fields:** `city_survey_area_sqm`
- **Automatically Derived Fields:** `areaMetrics.citySurveyAreaSqft`
- **Editable Fields:** `city_survey_area_sqm` (unit-aware input in Sq M / Sq Ft)
- **Validation Requirements:** Non-negative numeric (`>= 0`); explicit `0` preserved.
- **Dependencies:** None (informational/reference only).
- **Backend Implementation:** [`feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L703), [`routes/feasibility.js`](file:///d:/Freelance/ds16-v1/server/routes/feasibility.js#L328)
- **Database Storage:** `project_area_statements.city_survey_area_sqm`
- **Frontend Display:** [`AreaStatementForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx#L327-L336), [`L700-L707`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx#L700-L707)
- **Export References:** Excel `'Area (SQ M)'!E6`, `'Area (SQ FT)'!E6`; PDF Table 1 Row `2`
- **Test Coverage:** `criticalAreaCorrection.test.js`, `scopeCorrectionRebuild.test.js`
- **Approval Status:** **PASS**

### `AS-03`: Area as per Site
- **Rule Name:** Independent Actual Site Measurement
- **Description:** Preserves actual measured site area as an independent reference measurement. Never substituted into Net Plotable Area or Plot Area.
- **Approved Formula:** Direct input in canonical Sq. M. (`site_area_sqft = site_area_sqm × 10.7639104167`)
- **Input Fields:** `site_area_sqm`
- **Automatically Derived Fields:** `areaMetrics.siteAreaSqft`
- **Editable Fields:** `site_area_sqm` (unit-aware input in Sq M / Sq Ft)
- **Validation Requirements:** Non-negative numeric (`>= 0`); explicit `0` preserved.
- **Dependencies:** None (informational/reference only).
- **Backend Implementation:** [`feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L704), [`routes/feasibility.js`](file:///d:/Freelance/ds16-v1/server/routes/feasibility.js#L329)
- **Database Storage:** `project_area_statements.site_area_sqm`
- **Frontend Display:** [`AreaStatementForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx#L337-L346), [`L708-L716`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx#L708-L716)
- **Export References:** Excel `'Area (SQ M)'!E7`, `'Area (SQ FT)'!E7`; PDF Table 1 Row `3`
- **Test Coverage:** `criticalAreaCorrection.test.js`, `scopeCorrectionRebuild.test.js`
- **Approval Status:** **PASS**

### `AS-04`: Proposed DP Deductions
- **Rule Name:** Deductions for Proposed D.P. / Road Widening
- **Description:** Area deducted from Project Plot Area for Development Plan (D.P.) roads/reservations.
- **Approved Formula:** Direct input in canonical Sq. M. (`dp_deductions_sqft = dp_deductions_sqm × 10.7639104167`)
- **Input Fields:** `dp_deductions_sqm`
- **Automatically Derived Fields:** `areaMetrics.dpDeductionsSqft`
- **Editable Fields:** `dp_deductions_sqm`
- **Validation Requirements:** `0 <= dp_deductions_sqm <= plot_area_sqm` (rejects negative or `dp > plot` with HTTP 400; never silently clamps).
- **Dependencies:** `AS-01` (upper bound), feeds `AS-05` (Net Plotable Area).
- **Backend Implementation:** [`feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L337-L347), [`L705`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L705); [`routes/feasibility.js`](file:///d:/Freelance/ds16-v1/server/routes/feasibility.js#L384-L392)
- **Database Storage:** `project_area_statements.dp_deductions_sqm`
- **Frontend Display:** [`AreaStatementForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx#L347-L356), [`L717-L725`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx#L717-L725)
- **Export References:** Excel `'Area (SQ M)'!E8`, `'Area (SQ FT)'!E8`; PDF Table 1 Row `4`
- **Test Coverage:** `criticalAreaCorrection.test.js`
- **Approval Status:** **PASS**

### `AS-05`: Net Plotable Area (`FR-02`)
- **Rule Name:** Net Plotable Area
- **Description:** Authoritative base area for all FSI and TDR calculations. Strictly derived from Project Plot Area minus DP Deductions.
- **Approved Formula:** `Net Plotable Area = Project Plot Area - Proposed DP Deductions`
- **Input Fields:** `plot_area_sqm` (`AS-01`), `dp_deductions_sqm` (`AS-04`)
- **Automatically Derived Fields:** `areaMetrics.plotableAreaSqm`, `areaMetrics.plotableAreaSqft`
- **Editable Fields:** None (purely derived).
- **Validation Requirements:** Cannot be negative (`dp_deductions_sqm <= plot_area_sqm`).
- **Dependencies:** Feeds `AS-10`, `AS-11`, `AS-12`, `AS-13`, `AS-15`, `AS-18`.
- **Backend Implementation:** [`feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L709)
- **Database Storage:** Derived on read/compute (not stored as separate mutable column).
- **Frontend Display:** [`AreaStatementForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx#L726-L734); [`FinancialViabilityForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/FinancialViabilityForm.jsx#L272)
- **Export References:** Excel `'Area (SQ M)'!E9` (`=E5-E8`), `'Area (SQ M)'!F9` (`=E9`), `'FINANCIAL VIABILITY'!A4`; PDF Table 1 Row `A`
- **Test Coverage:** `criticalAreaCorrection.test.js`, `finalCalculationLogicVerification.test.js`, `manewadaBenchmark.test.js`
- **Approval Status:** **PASS**

### `AS-06`: Building Use
- **Rule Name:** Building Use Classification
- **Description:** Classifies project building use as `Residential`, `Commercial`, or `Mixed Use`. Governs ancillary percentages and Primary FSI allocation requirements.
- **Approved Formula:** Categorical selection (`Residential` | `Commercial` | `Mixed Use`)
- **Input Fields:** `building_use`
- **Automatically Derived Fields:** `areaMetrics.buildingUse`, `isResidential`, `isCommercial`, `isMixedUse`
- **Editable Fields:** `building_use`
- **Validation Requirements:** DB check constraint `IN ('Residential', 'Commercial', 'Mixed Use')`.
- **Dependencies:** Feeds `AS-09`, `AS-16`, `AS-17`.
- **Backend Implementation:** [`feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L732-L737)
- **Database Storage:** `project_area_statements.building_use`
- **Frontend Display:** [`AreaStatementForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx#L361-L373)
- **Export References:** Excel `'Area (SQ M)'!A2` banner; PDF Page 1 subtitle
- **Test Coverage:** `criticalAreaCorrection.test.js`, `scopeCorrectionRebuild.test.js`
- **Approval Status:** **PASS**

### `AS-07`: Plot Classification
- **Rule Name:** Regular Development vs Gunthewari Plot Classification
- **Description:** Determines whether plot is Regular Development (eligible for Regular + Slum TDR) or Gunthewari (eligible for Slum TDR only = 50% of Road Total TDR; Regular TDR = 0).
- **Approved Formula:** Boolean `is_gunthewari`
- **Input Fields:** `is_gunthewari`
- **Automatically Derived Fields:** `areaMetrics.isGunthewari`, `eligibleRegularTdrFactor`, `eligibleSlumTdrFactor`, `eligibleTdrFactor`
- **Editable Fields:** `is_gunthewari`
- **Validation Requirements:** Switching to Gunthewari requires `proposed_regular_tdr_factor` = 0/null (rejects if existing > 0). Underlying 50/50 split preserved across toggles.
- **Dependencies:** Feeds `AS-12`, `AS-13`, `AS-14`, `AS-15`.
- **Backend Implementation:** [`feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L175-L257), [`routes/feasibility.js`](file:///d:/Freelance/ds16-v1/server/routes/feasibility.js#L473-L522)
- **Database Storage:** `project_area_statements.is_gunthewari`
- **Frontend Display:** [`AreaStatementForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx#L375-L386)
- **Export References:** Excel `'Area (SQ M)'!A2` banner & Rows 12–14 notes; PDF Page 1 subtitle
- **Test Coverage:** `criticalAreaCorrection.test.js`, `tdrSplitAndOverrides.test.js`
- **Approval Status:** **PASS**

### `AS-08`: Abutting Road Width
- **Rule Name:** Road-Width-Derived TDR Matrix
- **Description:** Prescribes Total TDR strictly from abutting road width: `9m → 0.40`, `12m → 0.65`, `15m → 0.80`, `18m → 0.90`, `24m → 1.10`. Preserves 24m = `1.10` (does not substitute historical `1.15`).
- **Approved Formula:** `ROAD_WIDTH_TOTAL_TDR_MAP[road_width_m]` (`9: 0.40, 12: 0.65, 15: 0.80, 18: 0.90, 24: 1.10`)
- **Input Fields:** `road_width_m`
- **Automatically Derived Fields:** `totalTdrFactor`, default `regularTdrFactor` (50%), default `slumTdrFactor` (50%)
- **Editable Fields:** `road_width_m` (dropdown: `9`, `12`, `15`, `18`, `24`)
- **Validation Requirements:** Strictly in `[9, 12, 15, 18, 24]` when supplied; HTTP 400 otherwise.
- **Dependencies:** Feeds `AS-12`, `AS-13`, `AS-14`.
- **Backend Implementation:** [`feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L55-L69), [`L349-L353`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L349-L353)
- **Database Storage:** `project_area_statements.road_width_m`
- **Frontend Display:** [`AreaStatementForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx#L388-L403)
- **Export References:** Excel `'Area (SQ M)'!A2` banner; PDF Page 1 subtitle
- **Test Coverage:** `criticalAreaCorrection.test.js`, `tdrSplitAndOverrides.test.js`
- **Approval Status:** **PASS**

### `AS-09`: Primary FSI Allocation (`FR-11`)
- **Rule Name:** Residential / Commercial Primary FSI Allocation
- **Description:** Admin/Architect explicitly allocates Residential and Commercial Primary FSI totaling 100%. For Residential: `100% / 0%`. For Commercial: `0% / 100%`. For Mixed Use: both must be `> 0%` and sum to `100%`.
- **Approved Formula:** `Residential Allocation (%) + Commercial Allocation (%) = 100%`
- **Input Fields:** `primary_fsi_residential_pct`, `primary_fsi_commercial_pct`
- **Automatically Derived Fields:** `primaryFsiResidentialPct`, `primaryFsiCommercialPct`, `permissibleResidentialFsiSqm`, `permissibleCommercialFsiSqm`, `proposedResidentialFsiSqm`, `proposedCommercialFsiSqm`
- **Editable Fields:** `primary_fsi_residential_pct`, `primary_fsi_commercial_pct` (when `building_use === 'Mixed Use'`)
- **Validation Requirements:** Each in `[0, 100]`; for Mixed Use, both `> 0` and `|Res + Comm - 100| <= 0.01`.
- **Dependencies:** `AS-06` (Building Use), feeds `AS-16`, `AS-17`.
- **Backend Implementation:** [`feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L368-L394), [`L789-L824`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L789-L824); [`routes/feasibility.js`](file:///d:/Freelance/ds16-v1/server/routes/feasibility.js#L410-L457)
- **Database Storage:** `project_area_statements.primary_fsi_residential_pct`, `project_area_statements.primary_fsi_commercial_pct`
- **Frontend Display:** [`AreaStatementForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx#L405-L455)
- **Export References:** Excel `'Area (SQ M)'!D17:D18`, `G17:G18`; PDF Table 1 Rows `G1`, `G2`
- **Test Coverage:** `criticalAreaCorrection.test.js`, `finalCalculationLogicVerification.test.js`
- **Approval Status:** **PASS**

### `AS-10`: Basic FSI
- **Rule Name:** Basic Permissible FSI
- **Description:** Base FSI potential of Net Plotable Area (default factor `1.10`).
- **Approved Formula:** `Basic FSI Area = Net Plotable Area × basic_fsi_factor`
- **Input Fields:** `basic_fsi_factor` (default `1.10`), `plotableAreaSqm` (`AS-05`)
- **Automatically Derived Fields:** `permissibleFsiSqm`, `proposedBasicFsiSqm`
- **Editable Fields:** `basic_fsi_factor`
- **Validation Requirements:** Non-negative (`>= 0`).
- **Dependencies:** `AS-05`, feeds `AS-18` (Primary FSI / Total Builtup).
- **Backend Implementation:** [`feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L712), [`L827`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L827), [`L949`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L949)
- **Database Storage:** `project_area_statements.basic_fsi_factor`
- **Frontend Display:** [`AreaStatementForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx#L499-L507), [`L735-L743`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx#L735-L743)
- **Export References:** Excel `'Area (SQ M)'!D10:G10`, `'FINANCIAL VIABILITY'!B4:B6`; PDF Table 1 Row `B`
- **Test Coverage:** `criticalAreaCorrection.test.js`, `scopeCorrectionRebuild.test.js`
- **Approval Status:** **PASS**

### `AS-11`: Paid FSI (`FR-05` / `FR-09`)
- **Rule Name:** Permissible & Proposed Paid FSI
- **Description:** Maximum Paid FSI factor (default `0.50`). Suggested proposed Paid FSI is `0` unless floor/P-Line demand exceeds Basic FSI, and Architect/Admin can edit (including explicit `0`). Unused Paid FSI is not consumed or charged.
- **Approved Formula:** `Permissible Paid FSI = Net Plotable Area × paid_fsi_factor`; `Proposed Paid FSI = Net Plotable Area × effectiveProposedPaidFsiFactor`
- **Input Fields:** `paid_fsi_factor` (max, default `0.50`), `proposed_paid_fsi_factor` (nullable override)
- **Automatically Derived Fields:** `permissiblePaidFsiSqm`, `suggestedPaidFsiFactor`, `effectiveProposedPaidFsiFactor`, `calculatedProposedPaidFsiSqm`, `proposedPaidFsiSqm`, `remainingPaidFsiFactor`, `remainingPaidFsiSqm`
- **Editable Fields:** `paid_fsi_factor`, `proposed_paid_fsi_factor`
- **Validation Requirements:** `0 <= proposed_paid_fsi_factor <= paid_fsi_factor`; explicit `0` preserved (not overwritten by `||`).
- **Dependencies:** `AS-05`, feeds `AS-18`, `FV-05` (`PREMIUM_FSI`).
- **Backend Implementation:** [`feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L396-L404), [`L872-L908`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L872-L908), [`L950-L953`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L950-L953)
- **Database Storage:** `project_area_statements.paid_fsi_factor`, `project_area_statements.proposed_paid_fsi_factor`
- **Frontend Display:** [`AreaStatementForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx#L509-L517), [`L583-L602`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx#L583-L602), [`L744-L754`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx#L744-L754)
- **Export References:** Excel `'Area (SQ M)'!D11:G11`, `'FINANCIAL VIABILITY'!C4:C6`; PDF Table 1 Row `C`
- **Test Coverage:** `criticalAreaCorrection.test.js`, `scopeCorrectionRebuild.test.js`
- **Approval Status:** **PASS**

### `AS-12`: Regular TDR
- **Rule Name:** Permissible & Proposed Regular TDR
- **Description:** Default 50% of Road-Width Total TDR. Editable by authorised Admin within `[0, Total TDR]`; invalid values rejected, not clamped. Locked to `0` eligibility for Gunthewari plots.
- **Approved Formula:** `Permissible Regular TDR = Net Plotable Area × eligibleRegularTdrFactor`; `Proposed Regular TDR = Net Plotable Area × effectiveProposedRegularTdrFactor`
- **Input Fields:** `regular_tdr_factor`, `is_regular_tdr_overridden`, `proposed_regular_tdr_factor`
- **Automatically Derived Fields:** `defaultRegularTdrFactor` (`Total TDR / 2`), `permissibleRegularTdrSqm`, `suggestedRegularTdrFactor`, `regularTdrSqm`, `remainingRegularTdrFactor`
- **Editable Fields:** `regular_tdr_factor` (Regular plots only), `proposed_regular_tdr_factor` (Regular plots only)
- **Validation Requirements:** `0 <= regular_tdr_factor <= totalTdrFactor`; `0 <= proposed_regular_tdr_factor <= eligibleRegularTdrFactor` (must be `0` for Gunthewari).
- **Dependencies:** `AS-07`, `AS-08`, feeds `AS-13`, `AS-15`, `FV-05`, `FV-06`.
- **Backend Implementation:** [`feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L98-L257), [`L437-L474`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L437-L474), [`routes/feasibility.js`](file:///d:/Freelance/ds16-v1/server/routes/feasibility.js#L523-L649)
- **Database Storage:** `project_area_statements.regular_tdr_factor`, `is_regular_tdr_overridden`, `proposed_regular_tdr_factor`
- **Frontend Display:** [`AreaStatementForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx#L518-L529), [`L604-L624`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx#L604-L624), [`L755-L767`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx#L755-L767)
- **Export References:** Excel `'Area (SQ M)'!D12:G12`; PDF Table 1 Row `D1`
- **Test Coverage:** `tdrSplitAndOverrides.test.js`, `criticalAreaCorrection.test.js`
- **Approval Status:** **PASS**

### `AS-13`: Slum TDR
- **Rule Name:** Permissible & Proposed Slum TDR
- **Description:** Automatically derived as the remaining balance `Total TDR - Regular TDR` on Regular plots (independent override rejected). On Gunthewari plots, eligible Slum TDR = 50% of Road Total TDR.
- **Approved Formula:** `slumTdrFactor = Total TDR - Regular TDR`; `Proposed Slum TDR = Net Plotable Area × effectiveProposedSlumTdrFactor`
- **Input Fields:** `proposed_slum_tdr_factor` (consumption only)
- **Automatically Derived Fields:** `slumTdrFactor`, `permissibleSlumTdrSqm`, `suggestedSlumTdrFactor`, `slumTdrSqm`, `remainingSlumTdrFactor`
- **Editable Fields:** `proposed_slum_tdr_factor` (consumption); `slum_tdr_factor` is read-only.
- **Validation Requirements:** `Regular + Slum = Total TDR`; `0 <= proposed_slum_tdr_factor <= eligibleSlumTdrFactor`.
- **Dependencies:** `AS-08`, `AS-12`, `AS-14`.
- **Backend Implementation:** [`feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L142-L165), [`L460-L482`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L460-L482)
- **Database Storage:** `project_area_statements.slum_tdr_factor`, `proposed_slum_tdr_factor`
- **Frontend Display:** [`AreaStatementForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx#L530-L541), [`L625-L644`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx#L625-L644), [`L768-L780`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx#L768-L780)
- **Export References:** Excel `'Area (SQ M)'!D13:G13`; PDF Table 1 Row `D2`
- **Test Coverage:** `tdrSplitAndOverrides.test.js`, `criticalAreaCorrection.test.js`
- **Approval Status:** **PASS**

### `AS-14`: Gunthewari TDR Eligibility
- **Rule Name:** Gunthewari Slum-TDR-Only Eligibility
- **Description:** Gunthewari plots use Slum TDR only (`Eligible Regular TDR = 0`, `Eligible Slum TDR = 50% of Road Total TDR`). Underlying 50/50 road-width split is preserved if toggled back to Regular.
- **Approved Formula:** `eligibleRegularTdrFactor = 0`; `eligibleSlumTdrFactor = ROAD_WIDTH_TDR_MAP[road_width_m].gunthewari` (`= Total TDR × 0.50`)
- **Input Fields:** `is_gunthewari`, `road_width_m`
- **Automatically Derived Fields:** `eligibleRegularTdrFactor`, `eligibleSlumTdrFactor`, `eligibleTdrFactor`
- **Editable Fields:** `is_gunthewari`
- **Validation Requirements:** Rejects `regular_tdr_factor` override or `proposed_regular_tdr_factor > 0` when `is_gunthewari = true`.
- **Dependencies:** `AS-07`, `AS-08`.
- **Backend Implementation:** [`feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L217-L241), [`L410-L435`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L410-L435)
- **Database Storage:** `project_area_statements.is_gunthewari`
- **Frontend Display:** [`AreaStatementForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx#L458-L463), [`L549-L551`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx#L549-L551)
- **Export References:** Excel `'Area (SQ M)'!C12:C14`; PDF Table 1 Rows `D1`, `D2`, `D`
- **Test Coverage:** `criticalAreaCorrection.test.js`
- **Approval Status:** **PASS**

### `AS-15`: Proposed FSI and TDR Consumption (`FR-05` / `FR-09`)
- **Rule Name:** Suggested vs Effective Proposed Consumption
- **Description:** Automatically suggests Paid FSI and TDR consumption sequentially (`Basic -> Paid -> Eligible TDR`) only if floor/P-Line demand exceeds Basic FSI (`0` otherwise). Architect/Admin can edit; calculated and effective values remain separate; explicit `0` is valid.
- **Approved Formula:** `proposedTotalBuiltupSqm = proposedBasicFsiSqm + proposedPaidFsiSqm + proposedTdrSqm`
- **Input Fields:** `proposed_paid_fsi_factor`, `proposed_regular_tdr_factor`, `proposed_slum_tdr_factor`, `total_proposed_pline_override_sqm`, floor P-Line overrides
- **Automatically Derived Fields:** `suggestedPaidFsiFactor`, `suggestedRegularTdrFactor`, `suggestedSlumTdrFactor`, `effectiveProposed*`, `calculatedProposed*`, `remaining*`, `proposedTotalBuiltupSqm`, `proposedTotalFsi`
- **Editable Fields:** `proposed_paid_fsi_factor`, `proposed_regular_tdr_factor`, `proposed_slum_tdr_factor`, plus "Reset to Calculated" button
- **Validation Requirements:** Combined `proposed_regular_tdr_factor + proposed_slum_tdr_factor <= eligibleTdrFactor`; each non-negative and within its respective limit.
- **Dependencies:** `AS-10`..`AS-14`, feeds `AS-16`, `AS-17`, `AS-18`, `FV-05`, `FV-06`.
- **Backend Implementation:** [`feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L860-L972)
- **Database Storage:** `project_area_statements.proposed_paid_fsi_factor`, `proposed_regular_tdr_factor`, `proposed_slum_tdr_factor`
- **Frontend Display:** [`AreaStatementForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx#L555-L655)
- **Export References:** Excel `'Area (SQ M)'!F10:G16`; PDF Table 1 Rows `B`–`F`
- **Test Coverage:** `criticalAreaCorrection.test.js`, `scopeCorrectionRebuild.test.js`
- **Approval Status:** **PASS**

### `AS-16`: Residential Ancillary Area
- **Rule Name:** Residential Ancillary Area (60%)
- **Description:** `Residential Ancillary = Residential Primary FSI × 60%`. Calculated independently from Commercial Ancillary. Suggested and effective proposed ancillary values must remain separate and editable.
- **Approved Formula:** `Permissible Res Ancillary = permissibleResidentialFsiSqm × 0.60`; `Suggested Proposed Res Ancillary = proposedResidentialFsiSqm × 0.60`
- **Input Fields:** `ancillary_residential_pct` (default `0.60`), `primary_fsi_residential_pct`, `proposedTotalBuiltupSqm`
- **Automatically Derived Fields:** `permissibleResidentialAncillarySqm`, `proposedResidentialAncillarySqm`
- **Editable Fields:** **GAP:** No editable field exists for Proposed Residential Ancillary Area (only `ancillary_residential_pct` factor in DB/API, not exposed in UI, and no suggested vs effective proposed ancillary override).
- **Validation Requirements:** Non-negative; proposed effective ancillary should be distinct from suggested.
- **Dependencies:** `AS-09`, `AS-15`, feeds `AS-18`, `FV-05` (`ANCILLARY_CHARGES`).
- **Backend Implementation:** [`feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L842-L845), [`L1188-L1203`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L1188-L1203)
- **Database Storage:** `project_area_statements.ancillary_residential_pct` (no proposed ancillary override column)
- **Frontend Display:** [`AreaStatementForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx#L821-L831) (read-only Table 1 row `G2`)
- **Export References:** Excel `'Area (SQ M)'!E18:F18`; PDF Table 1 Row `G2`
- **Test Coverage:** `criticalAreaCorrection.test.js` (permissible/derived only; no editability test)
- **Approval Status:** **FAIL** *(Suggested and effective proposed ancillary values are not separate or editable per §4.4)*

### `AS-17`: Commercial Ancillary Area
- **Rule Name:** Commercial Ancillary Area (80%)
- **Description:** `Commercial Ancillary = Commercial Primary FSI × 80%`. Calculated independently from Residential Ancillary. Suggested and effective proposed ancillary values must remain separate and editable.
- **Approved Formula:** `Permissible Comm Ancillary = permissibleCommercialFsiSqm × 0.80`; `Suggested Proposed Comm Ancillary = proposedCommercialFsiSqm × 0.80`
- **Input Fields:** `ancillary_commercial_pct` (default `0.80`), `primary_fsi_commercial_pct`, `proposedTotalBuiltupSqm`
- **Automatically Derived Fields:** `permissibleCommercialAncillarySqm`, `proposedCommercialAncillarySqm`
- **Editable Fields:** **GAP:** No editable field exists for Proposed Commercial Ancillary Area (same gap as `AS-16`).
- **Validation Requirements:** Non-negative; proposed effective ancillary should be distinct from suggested.
- **Dependencies:** `AS-09`, `AS-15`, feeds `AS-18`, `FV-05` (`ANCILLARY_CHARGES`).
- **Backend Implementation:** [`feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L841-L845), [`L1188-L1203`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L1188-L1203)
- **Database Storage:** `project_area_statements.ancillary_commercial_pct` (no proposed ancillary override column)
- **Frontend Display:** [`AreaStatementForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx#L810-L820) (read-only Table 1 row `G1`)
- **Export References:** Excel `'Area (SQ M)'!E17:F17`; PDF Table 1 Row `G1`
- **Test Coverage:** `criticalAreaCorrection.test.js` (permissible/derived only; no editability test)
- **Approval Status:** **FAIL** *(Suggested and effective proposed ancillary values are not separate or editable per §4.4)*

### `AS-18`: Permissible and Proposed P-Line
- **Rule Name:** Total Permissible & Proposed P-Line Area (Row H)
- **Description:** Total P-Line equals Primary FSI + Commercial Ancillary + Residential Ancillary. Supports optional project-level manual Proposed Total P-Line override while keeping calculated value separate.
- **Approved Formula:** `Total P-Line = Primary FSI + Comm Ancillary + Res Ancillary`
- **Input Fields:** `is_proposed_pline_overridden`, `total_proposed_pline_override_sqm`, `proposed_pline_override_reason`
- **Automatically Derived Fields:** `permissiblePlineTotalSqm`, `calculatedProposedPlineSqm`, `effectiveProposedPlineSqm`
- **Editable Fields:** `total_proposed_pline_override_sqm` (via Override/Reset H button)
- **Validation Requirements:** Non-negative.
- **Dependencies:** `AS-15`, `AS-16`, `AS-17`, feeds `AS-19`, `FV-03`, `FV-04`, `FV-05`.
- **Backend Implementation:** [`feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L846), [`L1221-L1226`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L1221-L1226)
- **Database Storage:** `project_area_statements.is_proposed_pline_overridden`, `total_proposed_pline_override_sqm`, `proposed_pline_override_reason`
- **Frontend Display:** [`AreaStatementForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx#L832-L900)
- **Export References:** Excel `'Area (SQ M)'!E19:F19` (**BUG:** `F19` always uses `=F15+F17+F18` even when `is_proposed_pline_overridden` is true); PDF Table 1 Row `H`
- **Test Coverage:** `equalPlineDistribution.test.js`
- **Approval Status:** **PARTIAL** *(Backend/UI pass; Excel `'Area (SQ M)'!F19` ignores manual Row H override)*

### `AS-19`: Floor-wise P-Line
- **Rule Name:** Floor-wise P-Line Distribution & Override
- **Description:** Distributes Target Proposed Primary FSI + Ancillary equally across habitable floors with cent-level (`0.01`) rounding reconciliation. Individual habitable floors can be manually overridden (`is_pline_overridden = true`), reallocating remaining P-Line to unoverridden floors and flagging `isPlineInconsistent` if overridden sum exceeds target.
- **Approved Formula:** `distributeFsiAndAncillary` / `distributePlineEqually`
- **Input Fields:** `project_area_floors.pline_area_sqm`, `is_pline_overridden`, `pline_override_reason`
- **Automatically Derived Fields:** `evaluatedFloors[].pline_area_sqm`, `totalProposedPlineSqm`, `isPlineInconsistent`
- **Editable Fields:** `pline_area_sqm` (for habitable floors only; reset button reverts `is_pline_overridden = false`)
- **Validation Requirements:** `>= 0`; parking-only/terrace/service floors must have `0` P-Line and cannot be overridden.
- **Dependencies:** `AS-18`, `AS-23`, feeds `AS-20`, `AS-22`.
- **Backend Implementation:** [`feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L532-L695), [`L974-L1034`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L974-L1034)
- **Database Storage:** `project_area_floors.pline_area_sqm`, `is_pline_overridden`, `calculated_pline_sqm`, `pline_override_reason`
- **Frontend Display:** [`AreaStatementForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx#L998-L1029)
- **Export References:** Excel `'Area (SQ M)'!D23..`, `'Area (SQ FT)'!D23..`; PDF Table 2 Col 3
- **Test Coverage:** `equalPlineDistribution.test.js`, `parkingOnlyFloorPlineExclusion.test.js`
- **Approval Status:** **PASS**

### `AS-20`: Lobby Area
- **Rule Name:** Floor-wise Lobby Area (15% Default + Override)
- **Description:** Default Lobby Area is `15%` of Floor P-Line Area for habitable floors, and strictly `0` for parking-only/non-habitable floors. Supports manual override (`is_lobby_overridden`) and reset.
- **Approved Formula:** `Default Lobby = round(P-Line × 0.15, 2)`
- **Input Fields:** `lobby_area_sqm`, `is_lobby_overridden`
- **Automatically Derived Fields:** `calculated_lobby_sqm`, `lobby_area_sqm` (effective), `totalLobbyAreaSqm`
- **Editable Fields:** `lobby_area_sqm` (habitable floors only)
- **Validation Requirements:** `0 <= lobby_area_sqm <= pline_area_sqm`.
- **Dependencies:** `AS-19`, feeds `AS-22`.
- **Backend Implementation:** [`feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L502-L509), [`L1107-L1117`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L1107-L1117)
- **Database Storage:** `project_area_floors.lobby_area_sqm`, `is_lobby_overridden`
- **Frontend Display:** [`AreaStatementForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx#L1030-L1061)
- **Export References:** Excel `'Area (SQ M)'!E23..` (`=D{r}*0.15` when not overridden); PDF Table 2 Col 4
- **Test Coverage:** `criticalAreaCorrection.test.js`, `scopeCorrectionRebuild.test.js`
- **Approval Status:** **PASS**

### `AS-21`: Number of Units
- **Rule Name:** Floor-wise Number of Units
- **Description:** Integer count of saleable units per habitable floor (default `1` if unset; `0` for parking-only/non-habitable floors). Explicit `0` is valid.
- **Approved Formula:** Integer `no_of_units >= 0` (`0` for non-habitable)
- **Input Fields:** `no_of_units`
- **Automatically Derived Fields:** `totalUnitsCount`
- **Editable Fields:** `no_of_units` (habitable floors only)
- **Validation Requirements:** Non-negative integer (`Number.isInteger(u) && u >= 0`).
- **Dependencies:** Feeds `AS-22`, `FV-10` (Salable Units floor sync).
- **Backend Implementation:** [`feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L510-L515), [`L1130-L1134`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L1130-L1134)
- **Database Storage:** `project_area_floors.no_of_units`
- **Frontend Display:** [`AreaStatementForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx#L1062-L1075)
- **Export References:** Excel `'Area (SQ M)'!F23..`; PDF Table 2 Col 5
- **Test Coverage:** `criticalAreaCorrection.test.js`, `equalPlineDistribution.test.js`
- **Approval Status:** **PASS**

### `AS-22`: Built-up for Sale per Unit
- **Rule Name:** Floor Saleable Area & Per-Unit Saleable Area (Weighted Average Total)
- **Description:** Per-floor `Total Saleable Area = P-Line Area - Lobby Area`. `Built-up for Sale (1 Unit) = Total Saleable Area / No. of Units` (full precision; `null`/`—` when units = 0 or non-habitable). Total row Col 6 displays weighted average `Total Saleable Area / Total Units`, NOT sum of per-unit values.
- **Approved Formula:** `Total Saleable = P-Line - Lobby`; `Per Unit = Total Saleable / No. of Units`; `Total Row Avg = sum(Total Saleable) / sum(No. of Units)`
- **Input Fields:** Floor P-Line (`AS-19`), Lobby (`AS-20`), No. of Units (`AS-21`)
- **Automatically Derived Fields:** `builtup_for_sale_sqm`, `total_saleable_area_sqm`, `area_for_1_unit_raw`, `area_for_1_unit`, `area_for_1_unit_sqft`, `totalBuiltupForSaleSqm`, `weightedAverageAreaPerUnitRaw`, `weightedAverageAreaPerUnitSqm`, `weightedAverageAreaPerUnitSqft`
- **Editable Fields:** None (purely derived).
- **Validation Requirements:** Zero-unit floors must not cause division-by-zero (returns `null`/`—`).
- **Dependencies:** `AS-19`, `AS-20`, `AS-21`, feeds `FV-10`.
- **Backend Implementation:** [`feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L1120-L1140), [`L1213-L1216`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L1213-L1216)
- **Database Storage:** `project_area_floors.builtup_for_sale_sqm`, `area_for_1_unit`
- **Frontend Display:** [`AreaStatementForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx#L1076-L1115)
- **Export References:** Excel `'Area (SQ M)'!G23..` (`=IF(F{r}>0,(D{r}-E{r})/F{r},"—")`), Total row `G{tot}` (`=IF(F{tot}>0,(D{tot}-E{tot})/F{tot},"—")`); PDF Table 2 Col 6
- **Test Coverage:** `criticalAreaCorrection.test.js`, `finalCalculationLogicVerification.test.js`
- **Approval Status:** **PASS**

### `AS-23`: Parking-Only Floor Exclusion
- **Rule Name:** Parking-Only Floor P-Line, Lobby & Unit Exclusion
- **Description:** Parking-only floors (Basements, Stilt Parking, Upper Parking) must have `P-Line = 0`, `Lobby = 0`, `No. of Units = 0`, and be excluded from Proposed P-Line total, while preserving physical floor configuration and height. Ground floors with residential/commercial/mixed use are NOT parking-only.
- **Approved Formula:** `isParkingOnlyFloor(floor) => pline = 0, lobby = 0, no_of_units = 0, area_for_1_unit_raw = null`
- **Input Fields:** `floor_type`, `usage_type`, `floor_name`, `floor_key`
- **Automatically Derived Fields:** `is_parking`, `is_habitable`
- **Editable Fields:** `height_meters` only (P-Line/Lobby/Units locked).
- **Validation Requirements:** Rejects non-zero `pline_area_sqm` or `is_pline_overridden = true` on parking-only floors (HTTP 400).
- **Dependencies:** `buildingHierarchyService.js`, feeds `AS-19`..`AS-22`, `AS-24`.
- **Backend Implementation:** [`feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L284-L316), [`L1089-L1095`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L1089-L1095); [`routes/feasibility.js`](file:///d:/Freelance/ds16-v1/server/routes/feasibility.js#L817-L826), [`L922-L931`](file:///d:/Freelance/ds16-v1/server/routes/feasibility.js#L922-L931)
- **Database Storage:** `project_area_floors.floor_type`, `usage_type`, `floor_key`
- **Frontend Display:** [`AreaStatementForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx#L959-L1082)
- **Export References:** Excel `'Area (SQ M)'!D..G` (`0`, `0`, `0`, `—`); PDF Table 2
- **Test Coverage:** `parkingOnlyFloorPlineExclusion.test.js`, `equalPlineDistribution.test.js`
- **Approval Status:** **PASS**

### `AS-24`: Area Balance and Height Calculations
- **Rule Name:** Area Balance (±0.05 m² Tolerance) & Building Height H / Margin (H/5)
- **Description:** `Area Balance = Permissible P-Line - Total Proposed Floor P-Line Sum` (within `±0.05 m²` rounding tolerance). `Building Height H` sums above-ground contributing floors (excluding Basements and Terrace). `Margin Required = H / 5`.
- **Approved Formula:** `areaBalanceSqm = round(permissiblePlineTotalSqm - totalProposedPlineSqm, 2)`; `totalHeightMeters = sum(height_meters where isHeightContributingFloor)`; `marginHBy5Meters = round(totalHeightMeters / 5, 2)`
- **Input Fields:** `floors[].height_meters`, `permissiblePlineTotalSqm`, `totalProposedPlineSqm`
- **Automatically Derived Fields:** `areaBalanceExactSqm`, `areaBalanceSqm`, `isAreaBalanceWithinTolerance`, `totalHeightMeters`, `excludedHeightFloorsCount`, `marginHBy5Meters`
- **Editable Fields:** `floors[].height_meters` (`>= 0`)
- **Validation Requirements:** `height_meters >= 0`.
- **Dependencies:** `AS-18`, `AS-19`, `AS-23`.
- **Backend Implementation:** [`feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L263-L270), [`L1097-L1103`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L1097-L1103), [`L1217-L1246`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L1217-L1246)
- **Database Storage:** `project_area_floors.height_meters`
- **Frontend Display:** [`AreaStatementForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx#L1091-L1135)
- **Export References:** Excel `'Area (SQ M)'` Total Row + Margin/Balance footer rows; PDF Table 2 title & total row
- **Test Coverage:** `criticalAreaCorrection.test.js`, `finalCalculationLogicVerification.test.js`
- **Approval Status:** **PASS**

---

## Section B — Financial Viability (`FV-01` to `FV-15`)

### `FV-01`: RR Rate
- **Rule Name:** Ready Reckoner (RR) Rate per Sq. M.
- **Description:** Authoritative Ready Reckoner rate (`₹ / sq m`) used as basis for RR-linked Statutory Charges (Ancillary, Development, Premium FSI, TDR Loading) and TDR Acquisition Cost (Section B). Never used to derive Cost of Plot.
- **Approved Formula:** Direct input `rr_rate_per_sqm >= 0`
- **Input Fields:** `rr_rate_per_sqm`
- **Automatically Derived Fields:** `financialMetrics.rrRate`
- **Editable Fields:** `rr_rate_per_sqm`
- **Validation Requirements:** Non-negative numeric (`>= 0`); explicit `0` preserved.
- **Dependencies:** Feeds `FV-05`, `FV-06`.
- **Backend Implementation:** [`feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L1428)
- **Database Storage:** `project_financial_viabilities.rr_rate_per_sqm`
- **Frontend Display:** [`FinancialViabilityForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/FinancialViabilityForm.jsx#L358-L375)
- **Export References:** Excel `'FINANCIAL VIABILITY'!C10`; PDF Financial Header
- **Test Coverage:** `statutoryOverridesAndPlotRemoval.test.js`, `manewadaBenchmark.test.js`
- **Approval Status:** **PASS**

### `FV-02`: RR Construction Cost
- **Rule Name:** Ready Reckoner Construction Cost (Cost B)
- **Description:** Benchmark RR construction cost used strictly for Labour Welfare Cess (`1% of Cost B`). Never added directly to Total Project Cost.
- **Approved Formula:** `estimatedCostB = effectivePlineSqm × estimated_cost_b_rate`
- **Input Fields:** `estimated_cost_b_rate` (default `26620.00`), `effectivePlineSqm`
- **Automatically Derived Fields:** `financialMetrics.estimatedCostB`
- **Editable Fields:** `estimated_cost_b_rate`
- **Validation Requirements:** Non-negative (`>= 0`).
- **Dependencies:** `AS-18`/`AS-19`, feeds `FV-05` (`LABOUR_WELFARE_CESS`).
- **Backend Implementation:** [`feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L1430), [`L1444`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L1444)
- **Database Storage:** `project_financial_viabilities.estimated_cost_b_rate`
- **Frontend Display:** [`FinancialViabilityForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/FinancialViabilityForm.jsx#L337-L357)
- **Export References:** Excel `'FINANCIAL VIABILITY'!C9:E9`; PDF Financial Header
- **Test Coverage:** `scopeCorrectionRebuild.test.js`, `manewadaBenchmark.test.js`
- **Approval Status:** **PASS**

### `FV-03`: Cost A and Cost B
- **Rule Name:** Estimated Cost A & Estimated Cost B Benchmark Norms
- **Description:** `Cost A = effectivePlineSqm × estimated_cost_a_rate` (default `15000.00`, used for Security Deposit & Stacking Charges). `Cost B = effectivePlineSqm × estimated_cost_b_rate` (default `26620.00`, used for Labour Welfare Cess). Neither is added directly to Total Project Cost.
- **Approved Formula:** `Cost A = Effective P-Line × Rate A`; `Cost B = Effective P-Line × Rate B`
- **Input Fields:** `estimated_cost_a_rate`, `estimated_cost_b_rate`
- **Automatically Derived Fields:** `estimatedCostA`, `estimatedCostB`
- **Editable Fields:** `estimated_cost_a_rate`, `estimated_cost_b_rate`
- **Validation Requirements:** Non-negative (`>= 0`).
- **Dependencies:** `AS-18`/`AS-19`, feeds `FV-05`. Note: `feasibilityEngine.js:1433` uses `totalProposedPlineSqm > 0 ? totalProposedPlineSqm : effectiveProposedPlineSqm` whereas Excel `H6` uses `F19` if Row H is overridden.
- **Backend Implementation:** [`feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L1429-L1445)
- **Database Storage:** `project_financial_viabilities.estimated_cost_a_rate`, `estimated_cost_b_rate`
- **Frontend Display:** [`FinancialViabilityForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/FinancialViabilityForm.jsx#L316-L357)
- **Export References:** Excel `'FINANCIAL VIABILITY'!C8:E9`; PDF Financial Header
- **Test Coverage:** `scopeCorrectionRebuild.test.js`, `remediationDefects.test.js`
- **Approval Status:** **PARTIAL** *(Passes in standard flow; minor `effectivePlineSqm` divergence vs Excel `H6` when Row H override coexists with non-zero floor P-Line)*

### `FV-04`: Actual Estimated Construction Cost (`Section D`)
- **Rule Name:** Actual Civil Construction Cost (Decoupled from Cost B)
- **Description:** Independent civil construction cost (`Section D`). Strictly decoupled from Cost B; explicit `0` preserved. Supports Admin override with separate calculated/effective values.
- **Approved Formula:** `Calculated Cost D = effectivePlineSqm × cost_of_construction_rate`
- **Input Fields:** `cost_of_construction_rate` (default `0`), `overrides.cost_of_construction`
- **Automatically Derived Fields:** `costOfConstructionD`, `costOfConstructionD_details.{calculated, effective, has_override, has_basis_drift}`
- **Editable Fields:** `cost_of_construction_rate`, override modal
- **Validation Requirements:** Non-negative (`>= 0`).
- **Dependencies:** Feeds `FV-13` (Total Project Cost).
- **Backend Implementation:** [`feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L1638-L1640)
- **Database Storage:** `project_financial_viabilities.cost_of_construction_rate`, `overrides`
- **Frontend Display:** [`FinancialViabilityForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/FinancialViabilityForm.jsx#L662-L694)
- **Export References:** Excel `'FINANCIAL VIABILITY'` Section D row; PDF Sections B–H row `D`
- **Test Coverage:** `tdrSplitAndOverrides.test.js`, `remediationDefects.test.js`
- **Approval Status:** **PASS**

### `FV-05`: Statutory Charges (`Section A`)
- **Rule Name:** Statutory Charges & NMC Demand (12 Approved Items, Amalgamation Excluded)
- **Description:** Evaluates 12 statutory items with enable/disable toggle, RR% configurability, Admin overrides (with basis drift tracking), and manual input for Labour Welfare on Parking:
  1. `PLAN_REGISTRATION`: `effectivePlineSqm × 5.90`
  2. `SECURITY_DEPOSIT`: `min(0.01 × Cost A, 75000)`
  3. `STACKING_CHARGES`: `min(0.005 × Cost A, 50000)`
  4. `ANCILLARY_CHARGES`: `effectiveAncillarySqm × (10% × rrRate)`
  5. `SEWER_CONNECTION`: `effectivePlineSqm × 2.50`
  6. `DEVELOPMENT_CHARGES`: `effectivePlineSqm × (2% × rrRate)`
  7. `PREMIUM_FSI`: `effectivePaidFsiSqm × (40% × rrRate)`
  8. `TREE_PLANTATION`: `min((effectivePlineSqm / 74.32) × 500, 25000)`
  9. `HERITAGE_FUND`: `2% × effective Development Charges` (`0` if Dev Charges disabled)
  10. `LABOUR_WELFARE_CESS`: `1% × Cost B`
  11. `TDR_LOADING_CHARGES`: `effectiveTdrSqm × (3% × rrRate)` (uses actual consumed TDR)
  12. `LABOUR_WELFARE_PARKING`: Manual Admin input (`is_manual: true`, no formula override)
  - `AMALGAMATION`: Explicitly excluded (`0` and filtered from UI/exports).
- **Approved Formula:** Sum of enabled `effective_amount` across visible statutory items = `totalStatutoryDemandA`
- **Input Fields:** `is_enabled`, `rr_percentage`, `amount` (manual/custom), `overrides.statutory_*`
- **Automatically Derived Fields:** `calculated_amount`, `effective_amount`, `has_override`, `has_basis_drift`, `totalStatutoryDemandA`
- **Editable Fields:** `is_enabled`, `rr_percentage` (`pct_of_rr` items), `amount` (`LABOUR_WELFARE_PARKING`/custom), override modal
- **Validation Requirements:** Non-negative amounts/percentages; `LABOUR_WELFARE_PARKING` cannot be saved as formula override (HTTP 400).
- **Dependencies:** `AS-11`, `AS-15`, `AS-16`/`AS-17`, `FV-01`, `FV-03`, feeds `FV-13`.
- **Backend Implementation:** [`feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L1451-L1588)
- **Database Storage:** `project_statutory_charges`, `project_financial_viabilities.overrides`
- **Frontend Display:** [`FinancialViabilityForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/FinancialViabilityForm.jsx#L381-L493) *(Note: `has_basis_drift` warning badge is not rendered in UI)*
- **Export References:** Excel `'FINANCIAL VIABILITY'` Rows 12..Total A; PDF Section A Table
- **Test Coverage:** `statutoryOverridesAndPlotRemoval.test.js`, `manewadaBenchmark.test.js`, `remediationDefects.test.js`
- **Approval Status:** **PARTIAL** *(All 12 formulas, caps, and Amalgamation exclusion PASS; UI does not render `has_basis_drift` indicator)*

### `FV-06`: TDR Acquisition Cost (`Section B`)
- **Rule Name:** Cost of TDR Purchase
- **Description:** Charges only actual consumed TDR (`effectiveTdrSqm`), never unused permissible TDR potential. Configurable purchase factor (default `0.55` = 55% of RR). Supports Admin override.
- **Approved Formula:** `Calculated Cost B_TDR = effectiveTdrSqm × (tdr_purchase_factor × rrRate)`
- **Input Fields:** `tdr_purchase_factor` (default `0.55`), `overrides.cost_of_tdr`
- **Automatically Derived Fields:** `costOfTdrB`, `costOfTdrB_details`
- **Editable Fields:** `tdr_purchase_factor`, override modal
- **Validation Requirements:** Non-negative (`>= 0`).
- **Dependencies:** `AS-15` (`proposedTdrSqm`), `FV-01` (`rrRate`), feeds `FV-13`.
- **Backend Implementation:** [`feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L1610-L1613)
- **Database Storage:** `project_financial_viabilities.tdr_purchase_factor`, `overrides`
- **Frontend Display:** [`FinancialViabilityForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/FinancialViabilityForm.jsx#L497-L555)
- **Export References:** Excel `'FINANCIAL VIABILITY'` Section B row; PDF Sections B–H row `B`
- **Test Coverage:** `tdrSplitAndOverrides.test.js`, `criticalAreaCorrection.test.js`
- **Approval Status:** **PASS**

### `FV-07`: Additional Expenses (`Section C`)
- **Rule Name:** Additional / NOC Project Expenses
- **Description:** Sum of 7 independent lump-sum expense inputs: Minor Expenses, BPMS Staff Charges, Airport NOC, Fire NOC, Entertainment Charges, Consultants/Advocate Fees, Extra Stamp Duty on Potential.
- **Approved Formula:** `totalExpensesC = minor + bpms + airport + fire + entertainment + extra_stamp_duty + advocate_fees`
- **Input Fields:** `minor_expenses`, `bpms_staff_charges`, `airport_noc`, `fire_noc`, `entertainment_charges`, `extra_stamp_duty`, `advocate_fees`
- **Automatically Derived Fields:** `totalExpensesC`
- **Editable Fields:** All 7 fields
- **Validation Requirements:** Non-negative (`>= 0`).
- **Dependencies:** Feeds `FV-13`.
- **Backend Implementation:** [`feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L1615-L1623)
- **Database Storage:** `project_financial_viabilities` (7 columns)
- **Frontend Display:** [`FinancialViabilityForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/FinancialViabilityForm.jsx#L557-L592)
- **Export References:** Excel `'FINANCIAL VIABILITY'` Section C rows + Total C; PDF Sections B–H rows `C1`–`C7`, `C`
- **Test Coverage:** `scopeCorrectionRebuild.test.js`, `manewadaBenchmark.test.js`
- **Approval Status:** **PASS**

### `FV-08`: Cost of Plot (`Section H`)
- **Rule Name:** Independent Lump-Sum Cost of Plot with Inclusion Toggle
- **Description:** Independent lump-sum input. No compulsory acquisition rate, no derivation from RR Rate or Plot Area. Include/exclude toggle (`is_cost_of_plot_included`) preserves excluded raw value while contributing `0` to Total Project Cost when excluded. Included exactly once when enabled.
- **Approved Formula:** `effective = is_cost_of_plot_included ? cost_of_plot : 0`
- **Input Fields:** `cost_of_plot`, `is_cost_of_plot_included`
- **Automatically Derived Fields:** `costOfPlotH`, `costOfPlotH_details.raw_amount`, `isCostOfPlotIncluded`
- **Editable Fields:** `cost_of_plot`, `is_cost_of_plot_included`
- **Validation Requirements:** Non-negative (`>= 0`).
- **Dependencies:** Feeds `FV-13`. *(Legacy `cost_of_plot_rate_per_sqm` column remains in DB/PUT payload as unused dead field.)*
- **Backend Implementation:** [`feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L1626-L1635)
- **Database Storage:** `project_financial_viabilities.cost_of_plot`, `is_cost_of_plot_included`
- **Frontend Display:** [`FinancialViabilityForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/FinancialViabilityForm.jsx#L619-L659)
- **Export References:** Excel `'FINANCIAL VIABILITY'` Section H row; PDF Sections B–H row `H`
- **Test Coverage:** `statutoryOverridesAndPlotRemoval.test.js`, `tdrSplitAndOverrides.test.js`
- **Approval Status:** **PASS**

### `FV-09`: Project Development Costs (`Sections E, F, G, Infra, Interest`)
- **Rule Name:** Basement, Rent, Stacked Parking, Infrastructure & Interest Costs
- **Description:**
  - `E` (Basement): `basement_area_sqm × basement_rate_per_sqm` (overrideable)
  - `F` (Rent): `rent_tenements × rent_per_tenement_per_month × rent_months` (overrideable)
  - `G` (Stacked Parking): `stacked_parking_slots × stacked_parking_cost_per_slot` (overrideable)
  - `Infra`: direct lump-sum `cost_of_infrastructure`
  - `Interest`: direct lump-sum `interest_amount`
- **Approved Formula:** See above (`E`, `F`, `G`, `Infra`, `Interest`)
- **Input Fields:** `basement_area_sqm`, `basement_rate_per_sqm`, `rent_tenements`, `rent_per_tenement_per_month`, `rent_months`, `stacked_parking_slots`, `stacked_parking_cost_per_slot`, `cost_of_infrastructure`, `interest_amount`, plus overrides
- **Automatically Derived Fields:** `costOfBasementE`, `rentCostF`, `stackedParkingCostG`, `costOfInfrastructure`, `interestAmount`
- **Editable Fields:** All input parameters + override modals for `E`, `F`, `G`
- **Validation Requirements:** Non-negative; integer counts for `rent_tenements`, `rent_months`, `stacked_parking_slots`. *(Note: `feasibilityEngine.js:1645-1668` falls back to legacy `cost_of_basement`/`rent_amount`/`stacked_parking_cost` when both multipliers are `0`, which can resurrect stale DB values if not cleared.)*
- **Dependencies:** Feeds `FV-13`.
- **Backend Implementation:** [`feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L1642-L1671)
- **Database Storage:** `project_financial_viabilities`
- **Frontend Display:** [`FinancialViabilityForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/FinancialViabilityForm.jsx#L696-L867)
- **Export References:** Excel `'FINANCIAL VIABILITY'` Rows `Infra`, `Interest`, `E`, `F`, `G`; PDF Sections B–H
- **Test Coverage:** `tdrSplitAndOverrides.test.js`, `scopeCorrectionRebuild.test.js`
- **Approval Status:** **PASS** *(with minor legacy fallback risk noted in §5)*

### `FV-10`: Sales Inventory (`Salable Units`)
- **Rule Name:** Salable Units & Floor-Linked Area Realisation
- **Description:** Supports both floor-linked rows (`source_floor_id` synced from Area Statement `area_for_1_unit_raw × 10.7639104167` and `no_of_units`) and manual rows. Supports fixed sq ft or percentage loading to compute Super Built-up Area and Unit Price.
- **Approved Formula:** `Super Built-up = Carpet + Loading`; `Unit Price = round(Effective Super Built-up × rate_per_sqft, 2)`
- **Input Fields:** `source_floor_id`, `unit_name`, `building_use`, `carpet_area_sqft`, `loading_mode`, `super_buildup_loading_sqft`, `loading_pct`, `unit_count`, `rate_per_sqft`
- **Automatically Derived Fields:** `carpet_area_sqm`, `super_buildup_area_sqft`, `unit_price`, `total_amount`
- **Editable Fields:** All fields (when floor-linked, `carpet_area_sqft`, `loading`, and `unit_count` lock to Area Statement floor).
- **Validation Requirements:** Non-negative areas/rates; integer counts; `source_floor_id` must belong to project.
- **Dependencies:** `AS-21`, `AS-22`, feeds `FV-11`, `FV-12`.
- **Backend Implementation:** [`feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L1694-L1795); [`routes/feasibility.js`](file:///d:/Freelance/ds16-v1/server/routes/feasibility.js#L1559-L1908)
- **Database Storage:** `project_salable_units`
- **Frontend Display:** [`FinancialViabilityForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/FinancialViabilityForm.jsx#L883-L1213)
- **Export References:** Excel `'FINANCIAL VIABILITY'` Receipts section; PDF Receipts Table *(Note: Excel `H{r}` `=D{r}*G{r}` lacks `ROUND(..., 2)`)*
- **Test Coverage:** `criticalAreaCorrection.test.js`, `scopeCorrectionRebuild.test.js`
- **Approval Status:** **PASS**

### `FV-11`: Owner and Developer Allocation
- **Rule Name:** Landowner vs Developer Unit Allocation
- **Description:** Splits total units per salable row into `landowner_unit_count` (excluded from developer revenue) and `developer_unit_count = unit_count - landowner_unit_count`.
- **Approved Formula:** `landownerUnits = min(totalUnitsCount, max(0, landowner_unit_count))`; `developerUnits = max(0, totalUnitsCount - landownerUnits)`
- **Input Fields:** `landowner_unit_count`
- **Automatically Derived Fields:** `developer_unit_count`, `developer_amount`, `landowner_amount`, `totalDeveloperUnits`, `totalLandownerUnits`, `totalLandownerReceipts`
- **Editable Fields:** `landowner_unit_count`
- **Validation Requirements:** Non-negative integer, clamped to `unit_count`.
- **Dependencies:** `FV-10`, feeds `FV-12`.
- **Backend Implementation:** [`feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L1753-L1770)
- **Database Storage:** `project_salable_units.landowner_unit_count`
- **Frontend Display:** [`FinancialViabilityForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/FinancialViabilityForm.jsx#L1066-L1076), [`L1157-L1162`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/FinancialViabilityForm.jsx#L1157-L1162)
- **Export References:** Excel `'FINANCIAL VIABILITY'` Col E–F; PDF Receipts Table
- **Test Coverage:** `scopeCorrectionRebuild.test.js`, `finalCalculationLogicVerification.test.js`
- **Approval Status:** **PASS**

### `FV-12`: Developer Receipts
- **Rule Name:** Total Developer Receipts (Excluding Owner Inventory)
- **Description:** Sums `unit_price × developer_unit_count` across all salable unit rows, strictly excluding landowner-allocated units.
- **Approved Formula:** `Developer Receipts = sum(unit_price × developer_unit_count)`
- **Input Fields:** Evaluated `salableUnits` (`FV-10`, `FV-11`)
- **Automatically Derived Fields:** `financialMetrics.totalReceipts`, `totalGrossReceipts`
- **Editable Fields:** None (purely derived).
- **Validation Requirements:** Must exclude `landowner_unit_count`.
- **Dependencies:** `FV-10`, `FV-11`, feeds `FV-14`.
- **Backend Implementation:** [`feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L1762-L1768), [`L1832`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L1832)
- **Database Storage:** Derived on read/compute
- **Frontend Display:** [`FinancialViabilityForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/FinancialViabilityForm.jsx#L1194-L1209), [`L1228-L1231`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/FinancialViabilityForm.jsx#L1228-L1231)
- **Export References:** Excel `'FINANCIAL VIABILITY'` `Total Developer Receipts`; PDF Receipts Total + Viability Row `2`
- **Test Coverage:** `scopeCorrectionRebuild.test.js`, `finalCalculationLogicVerification.test.js`
- **Approval Status:** **PASS**

### `FV-13`: Total Project Cost
- **Rule Name:** Total Project Cost Aggregation
- **Description:** Sums all approved cost sections (`A + B + C + D + E + F + G + H + Infra + Interest`) using effective values. Excludes Cost A, Cost B, and excluded Cost of Plot.
- **Approved Formula:** `Total Project Cost = A + B + C + D + E + F + G + H + Infra + Interest`
- **Input Fields:** Effective values from `FV-04`..`FV-09`
- **Automatically Derived Fields:** `financialMetrics.totalProjectCost`
- **Editable Fields:** None (purely derived).
- **Validation Requirements:** Cost of Plot included at most once (0 when excluded); Cost A and Cost B never added.
- **Dependencies:** `FV-04`..`FV-09`, feeds `FV-14`.
- **Backend Implementation:** [`feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L1673-L1683), [`L1831`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L1831)
- **Database Storage:** Derived on read/compute
- **Frontend Display:** [`FinancialViabilityForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/FinancialViabilityForm.jsx#L869-L878), [`L1222-L1226`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/FinancialViabilityForm.jsx#L1222-L1226)
- **Export References:** Excel `'FINANCIAL VIABILITY'` `TOTAL PROJECT COST` & Viability Row `1`; PDF Total Project Cost & Viability Row `1`
- **Test Coverage:** `statutoryOverridesAndPlotRemoval.test.js`, `manewadaBenchmark.test.js`
- **Approval Status:** **PASS**

### `FV-14`: Project Profit
- **Rule Name:** Net Project Profit
- **Description:** `Project Profit = Developer Receipts - Total Project Cost`.
- **Approved Formula:** `netProfit = totalReceipts - totalProjectCost`
- **Input Fields:** `totalReceipts` (`FV-12`), `totalProjectCost` (`FV-13`)
- **Automatically Derived Fields:** `financialMetrics.netProfit`
- **Editable Fields:** None (purely derived).
- **Validation Requirements:** Can be negative (loss) or positive (profit).
- **Dependencies:** `FV-12`, `FV-13`.
- **Backend Implementation:** [`feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L1798), [`L1837`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L1837)
- **Database Storage:** Derived on read/compute
- **Frontend Display:** [`FinancialViabilityForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/FinancialViabilityForm.jsx#L1232-L1238)
- **Export References:** Excel `'FINANCIAL VIABILITY'` Viability Row `3` (`=D{rec}-D{cost}`); PDF Viability Row `3`
- **Test Coverage:** `scopeCorrectionRebuild.test.js`, `finalCalculationLogicVerification.test.js`
- **Approval Status:** **PASS**

### `FV-15`: ROI and Other Financial Indicators
- **Rule Name:** ROI (%) Prohibition Until Denominator Approved
- **Description:** Per DS16 §4.11, **ROI must not be calculated until its denominator is explicitly approved.**
- **Approved Formula:** **UNAPPROVED / PROHIBITED** (denominator not approved).
- **Input Fields:** None approved
- **Automatically Derived Fields:** Currently computes `roiPct = totalProjectCost > 0 ? (netProfit / totalProjectCost) * 100 : 0` and `profitMarginPct = totalReceipts > 0 ? (netProfit / totalReceipts) * 100 : 0`
- **Editable Fields:** None
- **Validation Requirements:** Must not calculate or display ROI until denominator is approved.
- **Dependencies:** `FV-13`, `FV-14`
- **Backend Implementation:** [`feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L1799-L1800) *(CONFLICT: actively calculates `roiPct`)*
- **Database Storage:** None
- **Frontend Display:** [`FinancialViabilityForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/FinancialViabilityForm.jsx#L1239-L1245) *(displays `ROI (%)`)*
- **Export References:** Excel `'FINANCIAL VIABILITY'` Row `4: ROI (%)`; PDF Viability Row `4: ROI (%)`; JSON `/export` `roi_pct`
- **Test Coverage:** `scopeCorrectionRebuild.test.js` asserts `roiPct`
- **Approval Status:** **CONFLICT** *(Implementation calculates and exports `ROI (%)` using `totalProjectCost` denominator, violating §4.11)*

---

## Section C — Data and Calculation Architecture (`ARC-01` to `ARC-08`)

### `ARC-01`: Authoritative Input Sources
- **Rule Name:** Single-Source Input Ownership
- **Description:** `projects.area_sq_ft` is authoritative for Plot Area; `timeline_configurations` is authoritative for Floor Hierarchy (`reconcileBuildingFloors`); `project_area_statements`, `project_area_floors`, `project_financial_viabilities`, `project_statutory_charges`, and `project_salable_units` store module-specific inputs.
- **Approved Formula:** N/A (Architectural rule)
- **Input Fields:** Project Details, Building Configuration, Area/Financial forms
- **Automatically Derived Fields:** Synced `plot_area_sqm` and `project_area_floors`
- **Editable Fields:** Per module permissions (`requireFeasibilityEdit`)
- **Validation Requirements:** Role-based access control (`admin`, `back_office`, `accounts`, `design_head`, `project_head`) + `checkProjectAccess()`.
- **Dependencies:** All `AS-*` and `FV-*` rules.
- **Backend Implementation:** [`routes/feasibility.js`](file:///d:/Freelance/ds16-v1/server/routes/feasibility.js#L26-L42), [`buildingHierarchyService.js`](file:///d:/Freelance/ds16-v1/server/services/buildingHierarchyService.js)
- **Database Storage:** `projects`, `timeline_configurations`, `project_area_*`, `project_financial_*`
- **Frontend Display:** [`AreaFeasibilityTab.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaFeasibilityTab.jsx#L197-L202)
- **Export References:** N/A
- **Test Coverage:** `accessControlNegative.test.js`, `projectPlotAreaReconciliation.test.js`
- **Approval Status:** **PASS**

### `ARC-02`: Backend Calculation Engine
- **Rule Name:** Single Authoritative Backend Engine
- **Description:** `server/services/feasibilityEngine.js` is the sole authoritative calculation engine. Frontend delegates via `GET /feasibility` and `POST /feasibility/preview` without duplicating a second engine.
- **Approved Formula:** `calculateAreaMetrics`, `calculateFinancialMetrics`
- **Input Fields:** DB records / preview draft payload
- **Automatically Derived Fields:** `areaMetrics`, `financialMetrics`
- **Editable Fields:** N/A
- **Validation Requirements:** No duplicate competing calculation engine in frontend; legacy/dead formulas removed.
- **Dependencies:** All `AS-*` and `FV-*` rules.
- **Backend Implementation:** [`feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js), [`routes/feasibility.js`](file:///d:/Freelance/ds16-v1/server/routes/feasibility.js#L234-L268)
- **Database Storage:** N/A
- **Frontend Display:** [`AreaFeasibilityTab.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaFeasibilityTab.jsx#L277-L305); [`client/src/utils/feasibilityCalculations.js`](file:///d:/Freelance/ds16-v1/client/src/utils/feasibilityCalculations.js) *(contains duplicate `ROAD_WIDTH_*`, `isParkingOnlyFloor`, `deriveTdrSplit` UI helpers)*
- **Export References:** `feasibilityExportService.js`
- **Test Coverage:** `feasibilityCalculationsParity.test.js`
- **Approval Status:** **PARTIAL** *(Backend is authoritative, but `feasibilityEngine.js` still retains dead legacy `dividing_factor`/`0.30 TDR` math at L1229–1234, and `feasibilityCalculations.js` duplicates `isParkingOnlyFloor`/`ROAD_WIDTH_*`/`deriveTdrSplit`)*

### `ARC-03`: Database Persistence
- **Rule Name:** Canonical Storage & Schema Integrity
- **Description:** Canonical area storage in `Sq. M.`, financial in `INR (₹)`, explicit `0` preserved, overrides stored separately from calculated values.
- **Approved Formula:** N/A
- **Input Fields:** All persisted columns
- **Automatically Derived Fields:** `version` (optimistic locking), `updated_at`
- **Editable Fields:** Via `PUT /area`, `PUT /area/floors/batch`, `PUT /financial`, `PUT /financial/overrides`, `PATCH /statutory/:id`, `salable-units`
- **Validation Requirements:** `CHECK` constraints, `NOT NULL` where required, `COALESCE` / `CASE` preserving `0` and `null`.
- **Dependencies:** Migrations `028`–`043`.
- **Backend Implementation:** [`routes/feasibility.js`](file:///d:/Freelance/ds16-v1/server/routes/feasibility.js)
- **Database Storage:** `project_area_statements`, `project_area_floors`, `project_financial_viabilities`, `project_statutory_charges`, `project_salable_units`, `feasibility_audit_logs`
- **Frontend Display:** N/A
- **Export References:** N/A
- **Test Coverage:** `remediationDefects.test.js`, `scopeCorrectionRebuild.test.js`
- **Approval Status:** **PASS** *(with legacy unused columns noted for future cleanup)*

### `ARC-04`: Override Lifecycle
- **Rule Name:** Controlled Overrides, Basis Drift Detection & Reset
- **Description:** Overrides stored in `overrides` JSONB with `override_val`, `calculated_basis_val`, `overridden_by`, `overridden_at`, `reason`, and `override_history` audit trail. Calculated values remain untouched. Reset deletes override key and reverts to formula.
- **Approved Formula:** `has_basis_drift = hasOverride && basisVal !== null && Math.abs(roundedCalc - basisVal) > 1.0`
- **Input Fields:** `key`, `override_val`, `calculated_basis_val`, `reason`
- **Automatically Derived Fields:** `has_override`, `has_basis_drift`, `calculated_basis_val`
- **Editable Fields:** Override modal & Reset button
- **Validation Requirements:** `override_val >= 0`; `statutory_LABOUR_WELFARE_PARKING` rejected.
- **Dependencies:** `FV-04`, `FV-05`, `FV-06`, `FV-09`.
- **Backend Implementation:** [`routes/feasibility.js`](file:///d:/Freelance/ds16-v1/server/routes/feasibility.js#L1200-L1361); [`feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L1559-L1608)
- **Database Storage:** `project_financial_viabilities.overrides`, `override_history`, `feasibility_audit_logs`
- **Frontend Display:** [`AreaFeasibilityTab.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaFeasibilityTab.jsx#L635-L731); [`FinancialViabilityForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/FinancialViabilityForm.jsx#L86-L114) *(Missing `has_basis_drift` UI warning)*
- **Export References:** Excel & PDF show `Admin Overridden` / `Override` status alongside Calculated and Final Amount
- **Test Coverage:** `statutoryOverridesAndPlotRemoval.test.js`, `tdrSplitAndOverrides.test.js`
- **Approval Status:** **PARTIAL** *(Backend/DB/Export PASS; UI does not display `has_basis_drift` warning)*

### `ARC-05`: Save and Reload
- **Rule Name:** Optimistic Locking, Transactional Save & Reload Parity
- **Description:** `PUT /area` and `PUT /financial` enforce `expected_version` (`409 Conflict` on stale version). `handleSaveAll` saves Area, Floors, Financial, and Statutory Charges, then reloads via `fetchData`.
- **Approved Formula:** `version = version + 1` on update
- **Input Fields:** `expected_version`
- **Automatically Derived Fields:** `version`
- **Editable Fields:** N/A
- **Validation Requirements:** Rejects stale `expected_version` with `409`.
- **Dependencies:** All persisted entities.
- **Backend Implementation:** [`routes/feasibility.js`](file:///d:/Freelance/ds16-v1/server/routes/feasibility.js#L369-L372), [`L1460-L1463`](file:///d:/Freelance/ds16-v1/server/routes/feasibility.js#L1460-L1463)
- **Database Storage:** `project_area_statements.version`, `project_financial_viabilities.version`
- **Frontend Display:** [`AreaFeasibilityTab.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaFeasibilityTab.jsx#L396-L533) *(Note: `nextStmtVersion` is applied at L518 after `PUT /financial`, so a `PUT /financial` failure leaves `statement.version` stale in React state)*
- **Export References:** Export triggers auto-save if `isDirty`
- **Test Coverage:** `scopeCorrectionRebuild.test.js`
- **Approval Status:** **PARTIAL** *(Backend 409 locking PASS; `handleSaveAll` version update ordering needs hardening)*

### `ARC-06`: Historical Snapshots
- **Rule Name:** Versioned Historical Calculation Snapshots
- **Description:** `project_feasibility_snapshots` stores immutable point-in-time snapshots. Per Section 10, every saved snapshot must identify calculation engine version, business-rule version, configuration version, source project values, effective inputs, calculated outputs, overrides, timestamp, and project association.
- **Approved Formula:** N/A
- **Input Fields:** `snapshot_name`, `area_data_snapshot`, `financial_data_snapshot`
- **Automatically Derived Fields:** `version_number`, `created_at`
- **Editable Fields:** Immutable once created
- **Validation Requirements:** Must preserve rule/config versions so future rule changes do not rewrite historical reports.
- **Dependencies:** `resolveExportData` (`?snapshotId=`)
- **Backend Implementation:** [`routes/feasibility.js`](file:///d:/Freelance/ds16-v1/server/routes/feasibility.js#L2094-L2206)
- **Database Storage:** `project_feasibility_snapshots`
- **Frontend Display:** No UI for creating/viewing snapshots in `AreaFeasibilityTab.jsx` (API-only)
- **Export References:** `GET /export/excel?snapshotId=...`, `GET /export/pdf?snapshotId=...`
- **Test Coverage:** `remediationDefects.test.js`
- **Approval Status:** **PARTIAL / MISSING VERSIONING** *(Snapshots exist and export works, but engine version, business-rule version, and configuration version metadata are MISSING)*

### `ARC-07`: Excel Export
- **Rule Name:** Formula-Driven `.xlsx` Workbook Export
- **Description:** Exports 3 sheets (`Area (SQ M)`, `Area (SQ FT)`, `FINANCIAL VIABILITY`) using live Excel formulas linked to the authoritative backend snapshot/recalculation.
- **Approved Formula:** Live Excel formulas matching `feasibilityEngine.js`
- **Input Fields:** `resolveExportData(projectId, snapshotId)`
- **Automatically Derived Fields:** Workbook buffer
- **Editable Fields:** N/A
- **Validation Requirements:** Zero `#REF!`/`#DIV/0!`/`#VALUE!`, matches backend values, proper print setup.
- **Dependencies:** `feasibilityEngine.js`, `feasibilityExportService.js`
- **Backend Implementation:** [`feasibilityExportService.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityExportService.js#L68-L923), [`routes/feasibility.js`](file:///d:/Freelance/ds16-v1/server/routes/feasibility.js#L2209-L2225)
- **Database Storage:** N/A
- **Frontend Display:** [`AreaFeasibilityTab.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaFeasibilityTab.jsx#L734-L781)
- **Export References:** `DS16_Feasibility_<Name>.xlsx`
- **Test Coverage:** `criticalAreaCorrection.test.js`, `finalCalculationLogicVerification.test.js`, `parkingOnlyFloorPlineExclusion.test.js`, `scopeCorrectionRebuild.test.js`
- **Approval Status:** **FAIL** *(Defects: `F19` ignores Row H override; `ROI (%)` exported in violation of §4.11; `H{r}` lacks `ROUND(...,2)`; `E4` lacks cached result; missing `printArea`/`printTitlesRow`)*

### `ARC-08`: PDF Export
- **Rule Name:** Structured Vector `.pdf` Report Export
- **Description:** Exports Landscape Area Statement + Portrait Financial Viability strictly matching backend snapshot/recalculation.
- **Approved Formula:** Consumes `areaMetrics` & `financialMetrics` directly
- **Input Fields:** `resolveExportData(projectId, snapshotId)`
- **Automatically Derived Fields:** PDF buffer
- **Editable Fields:** N/A
- **Validation Requirements:** Clean pagination, preserved page orientation, no extra blank pages, exact match with backend values.
- **Dependencies:** `feasibilityEngine.js`, `feasibilityExportService.js`
- **Backend Implementation:** [`feasibilityExportService.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityExportService.js#L928-L1225), [`routes/feasibility.js`](file:///d:/Freelance/ds16-v1/server/routes/feasibility.js#L2228-L2244)
- **Database Storage:** N/A
- **Frontend Display:** [`AreaFeasibilityTab.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaFeasibilityTab.jsx#L734-L781)
- **Export References:** `DS16_Feasibility_Report_<Name>.pdf`
- **Test Coverage:** `criticalAreaCorrection.test.js`, `finalCalculationLogicVerification.test.js`, `parkingOnlyFloorPlineExclusion.test.js`, `scopeCorrectionRebuild.test.js`
- **Approval Status:** **FAIL** *(Critical defects: footer at `height - 20` spawns extra blank pages; `drawPdfTable` `addPage()` loses Portrait layout on overflow; `ROI (%)` exported in violation of §4.11)*
