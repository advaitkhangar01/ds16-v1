-- Rollback 049: Restore previous column defaults on project_financial_viabilities

ALTER TABLE project_financial_viabilities
  ALTER COLUMN estimated_cost_a_rate SET DEFAULT 0.00,
  ALTER COLUMN estimated_cost_b_rate SET DEFAULT 0.00;
