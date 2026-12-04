-- Migration 049: Set default Estimated Cost-A (15000.00) and Cost-B (26620.00) rates on new rows only
-- Additive, backward-compatible: does NOT overwrite any existing project_financial_viabilities rows.

ALTER TABLE project_financial_viabilities
  ALTER COLUMN estimated_cost_a_rate SET DEFAULT 15000.00,
  ALTER COLUMN estimated_cost_b_rate SET DEFAULT 26620.00;
