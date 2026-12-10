-- Down migration: 054_financial_default_loading_and_inheritance.down.sql
ALTER TABLE project_salable_units
  DROP COLUMN IF EXISTS loading_source;

ALTER TABLE project_financial_viabilities
  DROP COLUMN IF EXISTS default_loading_sqft,
  DROP COLUMN IF EXISTS default_loading_pct,
  DROP COLUMN IF EXISTS default_loading_mode;
