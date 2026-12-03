-- Rollback Migration 047: Multi-Plot Financial Statement of Redevelopment
DROP INDEX IF EXISTS idx_redev_plots_project_active;
DROP INDEX IF EXISTS uq_redev_plots_single_parent_source;
DROP INDEX IF EXISTS uq_redev_plots_active_identifier;
DROP TABLE IF EXISTS project_redevelopment_plots;
