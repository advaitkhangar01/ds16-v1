-- Migration: 054_financial_default_loading_and_inheritance.sql
-- Description: Additive support for project-level default loading configuration
--              on project_financial_viabilities and loading_source inheritance
--              tracking on project_salable_units.

ALTER TABLE project_financial_viabilities
  ADD COLUMN IF NOT EXISTS default_loading_mode VARCHAR(20) DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS default_loading_pct NUMERIC(8,4) DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS default_loading_sqft NUMERIC(14,4) DEFAULT NULL;

ALTER TABLE project_salable_units
  ADD COLUMN IF NOT EXISTS loading_source VARCHAR(20) NOT NULL DEFAULT 'unit';
