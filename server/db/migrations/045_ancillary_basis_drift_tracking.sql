-- Migration 045: Basis-drift tracking for Proposed Residential & Commercial Ancillary overrides
-- Backward-compatible additive columns; preserves all existing projects and snapshots.

ALTER TABLE project_area_statements
  ADD COLUMN IF NOT EXISTS proposed_res_ancillary_basis_sqm NUMERIC(14, 4) DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS proposed_comm_ancillary_basis_sqm NUMERIC(14, 4) DEFAULT NULL;
