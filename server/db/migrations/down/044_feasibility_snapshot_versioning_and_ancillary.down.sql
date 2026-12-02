-- Down Migration 044: Revert Independent Proposed Ancillary & Snapshot Versioning columns

ALTER TABLE project_feasibility_snapshots
  DROP COLUMN IF EXISTS config_version,
  DROP COLUMN IF EXISTS business_rule_version,
  DROP COLUMN IF EXISTS engine_version;

ALTER TABLE project_area_statements
  DROP COLUMN IF EXISTS proposed_commercial_ancillary_sqm,
  DROP COLUMN IF EXISTS proposed_residential_ancillary_sqm;
