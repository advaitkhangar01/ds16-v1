-- Migration 046: DS16 Area Statement & Financial Viability Business-Rule Corrections
-- 1. Editable Lobby Area Percentage + floor lobby basis-drift tracking
-- 2. Infrastructure Construction rate per sq m
-- 3. Additional Expenses Excel-based defaults (new records only; preserves existing project data)
-- 4. Backfill cost_of_plot_rate_per_sqm for historical rows that only had lump-sum cost_of_plot

ALTER TABLE project_area_statements
  ADD COLUMN IF NOT EXISTS lobby_area_pct NUMERIC(6, 2) NOT NULL DEFAULT 15.00;

ALTER TABLE project_area_floors
  ADD COLUMN IF NOT EXISTS lobby_basis_sqm NUMERIC(14, 4) DEFAULT NULL;

ALTER TABLE project_financial_viabilities
  ADD COLUMN IF NOT EXISTS infrastructure_rate_per_sqm NUMERIC(14, 2) DEFAULT 0.00;

-- Update column defaults for NEW financial viability records (does not alter existing rows)
ALTER TABLE project_financial_viabilities
  ALTER COLUMN minor_expenses SET DEFAULT NULL,
  ALTER COLUMN extra_stamp_duty SET DEFAULT NULL,
  ALTER COLUMN advocate_fees SET DEFAULT NULL,
  ALTER COLUMN bpms_staff_charges SET DEFAULT 10000.00,
  ALTER COLUMN airport_noc SET DEFAULT 15000.00,
  ALTER COLUMN fire_noc SET DEFAULT 300000.00,
  ALTER COLUMN entertainment_charges SET DEFAULT 350000.00;

-- Backward-compatible backfill of cost_of_plot_rate_per_sqm for historical projects with lump-sum cost_of_plot
UPDATE project_financial_viabilities f
SET cost_of_plot_rate_per_sqm = ROUND(f.cost_of_plot / s.plot_area_sqm, 2)
FROM project_area_statements s
WHERE s.project_id = f.project_id
  AND s.plot_area_sqm > 0
  AND f.cost_of_plot > 0
  AND (f.cost_of_plot_rate_per_sqm IS NULL OR f.cost_of_plot_rate_per_sqm = 0);
