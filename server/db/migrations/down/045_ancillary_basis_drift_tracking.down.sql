-- Down Migration 045: Remove ancillary basis-drift tracking columns

ALTER TABLE project_area_statements
  DROP COLUMN IF EXISTS proposed_comm_ancillary_basis_sqm,
  DROP COLUMN IF EXISTS proposed_res_ancillary_basis_sqm;
