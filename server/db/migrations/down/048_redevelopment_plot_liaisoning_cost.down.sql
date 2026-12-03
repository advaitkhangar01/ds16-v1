-- Rollback Migration 048: Remove per-plot liaisoning_cost column from project_redevelopment_plots

ALTER TABLE project_redevelopment_plots
  DROP CONSTRAINT IF EXISTS chk_redev_plots_liaisoning_cost_nonneg;

ALTER TABLE project_redevelopment_plots
  DROP COLUMN IF EXISTS liaisoning_cost;
