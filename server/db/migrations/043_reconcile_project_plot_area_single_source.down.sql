-- Rollback: 043_reconcile_project_plot_area_single_source.down.sql
-- Description: Reverses Migration 043 using the audit table project_plot_area_reconciliation_audit.

DO $$
BEGIN
  IF EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'project_plot_area_reconciliation_audit') THEN
    -- Restore original project area_sq_ft
    UPDATE projects p
    SET area_sq_ft = a.old_project_area_sq_ft
    FROM project_plot_area_reconciliation_audit a
    WHERE a.project_id = p.id;

    -- Restore original feasibility statement plot_area_sqm
    UPDATE project_area_statements pas
    SET plot_area_sqm = a.old_statement_plot_area_sqm
    FROM project_plot_area_reconciliation_audit a
    WHERE a.project_id = pas.project_id;

    -- Drop audit table
    DROP TABLE IF EXISTS project_plot_area_reconciliation_audit;
  END IF;
END $$;
