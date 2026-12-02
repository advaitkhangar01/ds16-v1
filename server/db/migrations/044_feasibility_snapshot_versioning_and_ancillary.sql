-- Migration 044: Independent Proposed Ancillary Effective Values & Snapshot Versioning
-- Backward-compatible additive columns only; preserves all existing project data and historical snapshots.

ALTER TABLE project_area_statements
  ADD COLUMN IF NOT EXISTS proposed_residential_ancillary_sqm NUMERIC(14, 4) DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS proposed_commercial_ancillary_sqm NUMERIC(14, 4) DEFAULT NULL;

ALTER TABLE project_feasibility_snapshots
  ADD COLUMN IF NOT EXISTS engine_version VARCHAR(50) DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS business_rule_version VARCHAR(50) DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS config_version VARCHAR(50) DEFAULT NULL;
