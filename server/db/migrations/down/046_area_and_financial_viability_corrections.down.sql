-- Down Migration 046: Revert DS16 Area Statement & Financial Viability Corrections columns/defaults

ALTER TABLE project_financial_viabilities
  ALTER COLUMN minor_expenses SET DEFAULT 0.00,
  ALTER COLUMN extra_stamp_duty SET DEFAULT 0.00,
  ALTER COLUMN advocate_fees SET DEFAULT 0.00,
  ALTER COLUMN bpms_staff_charges SET DEFAULT 0.00,
  ALTER COLUMN airport_noc SET DEFAULT 0.00,
  ALTER COLUMN fire_noc SET DEFAULT 0.00,
  ALTER COLUMN entertainment_charges SET DEFAULT 0.00;

ALTER TABLE project_financial_viabilities
  DROP COLUMN IF EXISTS infrastructure_rate_per_sqm;

ALTER TABLE project_area_floors
  DROP COLUMN IF EXISTS lobby_basis_sqm;

ALTER TABLE project_area_statements
  DROP COLUMN IF EXISTS lobby_area_pct;
