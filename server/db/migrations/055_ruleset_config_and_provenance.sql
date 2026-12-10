-- Migration 055: Versioned Calc Rulesets, Audit Log, and Engine Provenance Columns
-- Forward-only, idempotent migration.

CREATE TABLE IF NOT EXISTS calc_rulesets (
  version VARCHAR(64) PRIMARY KEY,
  description TEXT,
  rules JSONB NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS calc_ruleset_audit (
  id SERIAL PRIMARY KEY,
  ruleset_version VARCHAR(64) NOT NULL REFERENCES calc_rulesets(version) ON DELETE CASCADE,
  action VARCHAR(32) NOT NULL,
  changed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  diff JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed default ruleset ds16-rules-2026.5 if not already present
INSERT INTO calc_rulesets (version, description, rules, is_active)
VALUES (
  'ds16-rules-2026.5',
  'DS16 default ruleset derived from Sample_Financial_Viability_Asolkar_Sir.xlsx with Section 8 defect corrections and Section 9 safe defaults',
  '{
    "area.m2_to_ft2": { "value": "10.764", "unit": "dimensionless" },
    "fsi.basic_factor": { "value": "1.1", "unit": "dimensionless" },
    "fsi.premium_factor": { "value": "0.5", "unit": "dimensionless" },
    "fsi.tdr_permissible_factor": { "value": "0.65", "unit": "dimensionless" },
    "fsi.tdr_proposed_factor": { "value": "0.545", "unit": "dimensionless" },
    "ancillary.residential_factor": { "value": "0.6", "unit": "dimensionless" },
    "ancillary.commercial_factor": { "value": "0.8", "unit": "dimensionless" },
    "ancillary.default_residential_pct": { "value": "100", "unit": "percent" },
    "ancillary.default_commercial_pct": { "value": "0", "unit": "percent" },
    "recon.dividing_factor": { "value": "1.6", "unit": "dimensionless" },
    "recon.tdr_factor": { "value": "0.3", "unit": "dimensionless" },
    "margin.divisor": { "value": "5", "unit": "dimensionless" },
    "floor.lobby_default_pct": { "value": "15", "unit": "percent" },
    "cost.a_rate": { "value": "15000", "unit": "per_m2" },
    "cost.b_rate": { "value": "26620", "unit": "per_m2" },
    "rr_rate": { "value": "24340", "unit": "per_m2" },
    "charge.plan_registration_rate": { "value": "5.9", "unit": "per_m2" },
    "charge.security_deposit_pct": { "value": "0.01", "unit": "percent_of_cost" },
    "charge.security_deposit_cap": { "value": "75000", "unit": "flat" },
    "charge.stacking_pct": { "value": "0.005", "unit": "percent_of_cost" },
    "charge.stacking_cap": { "value": "50000", "unit": "flat" },
    "charge.ancillary_pct_of_rr": { "value": "0.10", "unit": "percent_of_rr" },
    "charge.sewer_rate": { "value": "2.5", "unit": "per_m2" },
    "charge.development_pct_of_rr": { "value": "0.02", "unit": "percent_of_rr" },
    "charge.premium_fsi_pct_of_rr": { "value": "0.40", "unit": "percent_of_rr" },
    "charge.tree_rate": { "value": "500", "unit": "flat" },
    "charge.tree_per_sqm": { "value": "74.32", "unit": "dimensionless" },
    "charge.tree_cap": { "value": "25000", "unit": "flat" },
    "charge.heritage_pct": { "value": "0.02", "unit": "percent_of_cost" },
    "charge.labour_cess_pct": { "value": "0.01", "unit": "percent_of_cost" },
    "charge.tdr_loading_pct_of_rr": { "value": "0.03", "unit": "percent_of_rr" },
    "charge.amalgamation_per_m2": { "value": "200", "unit": "per_m2" },
    "charge.parking_labour_pct": { "value": "0.01", "unit": "percent_of_cost" },
    "tdr.purchase_pct_of_rr": { "value": "0.55", "unit": "percent_of_rr" },
    "cost.construction_rate": { "value": "20000", "unit": "per_m2" },
    "cost.plot_rate": { "value": "50000", "unit": "per_m2" },
    "cost.basement_rate": { "value": "5500", "unit": "per_m2" },
    "cost.stack_unit": { "value": "200000", "unit": "flat" },
    "rounding.money_dp": { "value": "2", "unit": "dimensionless" },
    "rounding.area_internal_dp": { "value": "6", "unit": "dimensionless" },
    "rounding.area_display_dp": { "value": "3", "unit": "dimensionless" },
    "tolerance.fsi_diff": { "value": "0.001", "unit": "dimensionless" },
    "tolerance.area_diff": { "value": "0.001", "unit": "dimensionless" }
  }'::jsonb,
  TRUE
)
ON CONFLICT (version) DO NOTHING;

-- Provenance, trace, and version pinning columns on project_area_statements
ALTER TABLE project_area_statements
  ADD COLUMN IF NOT EXISTS ruleset_version VARCHAR(64) DEFAULT 'ds16-rules-2026.5',
  ADD COLUMN IF NOT EXISTS engine_version VARCHAR(64) DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS calc_trace JSONB DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS calc_warnings JSONB DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS calc_errors JSONB DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS is_stale BOOLEAN NOT NULL DEFAULT FALSE;

-- Provenance, trace, and version pinning columns on project_financial_viabilities
ALTER TABLE project_financial_viabilities
  ADD COLUMN IF NOT EXISTS ruleset_version VARCHAR(64) DEFAULT 'ds16-rules-2026.5',
  ADD COLUMN IF NOT EXISTS engine_version VARCHAR(64) DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS calc_trace JSONB DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS calc_warnings JSONB DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS calc_errors JSONB DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS is_stale BOOLEAN NOT NULL DEFAULT FALSE;
