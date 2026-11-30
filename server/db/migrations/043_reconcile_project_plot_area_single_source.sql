-- Migration: 043_reconcile_project_plot_area_single_source.sql
-- Description: Reconciles legacy project plot area and feasibility plot area into a single authoritative source of truth.
--   1. Creates an audit table to preserve pre-migration values for full traceability and reversible rollback.
--   2. Backfills projects.area_sq_ft for projects where project area is NULL/empty but an Area Statement has plot_area_sqm.
--   3. Synchronizes project_area_statements.plot_area_sqm to match canonical projects.area_sq_ft (using conversion factor 10.7639104167).
--   4. Preserves projects with no area records as NULL without artificial values.

CREATE TABLE IF NOT EXISTS project_plot_area_reconciliation_audit (
  id SERIAL PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  old_project_area_sq_ft VARCHAR(100),
  new_project_area_sq_ft VARCHAR(100),
  old_statement_plot_area_sqm NUMERIC(14,4),
  new_statement_plot_area_sqm NUMERIC(14,4),
  reconciliation_reason VARCHAR(255),
  reconciled_at TIMESTAMPTZ DEFAULT NOW()
);

-- Audit record for projects needing area_sq_ft backfill from feasibility statement
INSERT INTO project_plot_area_reconciliation_audit 
  (project_id, old_project_area_sq_ft, new_project_area_sq_ft, old_statement_plot_area_sqm, new_statement_plot_area_sqm, reconciliation_reason)
SELECT 
  p.id, 
  p.area_sq_ft, 
  ROUND(pas.plot_area_sqm * 10.7639104167, 2)::text,
  pas.plot_area_sqm,
  pas.plot_area_sqm,
  'Backfill project area_sq_ft from feasibility statement plot_area_sqm'
FROM projects p
JOIN project_area_statements pas ON pas.project_id = p.id
WHERE (p.area_sq_ft IS NULL OR TRIM(p.area_sq_ft) = '')
  AND pas.plot_area_sqm IS NOT NULL;

-- Backfill projects.area_sq_ft from feasibility statement
UPDATE projects p
SET area_sq_ft = ROUND(pas.plot_area_sqm * 10.7639104167, 2)::text
FROM project_area_statements pas
WHERE pas.project_id = p.id
  AND (p.area_sq_ft IS NULL OR TRIM(p.area_sq_ft) = '')
  AND pas.plot_area_sqm IS NOT NULL;

-- Audit record for feasibility statements whose plot_area_sqm differs from canonical projects.area_sq_ft
INSERT INTO project_plot_area_reconciliation_audit 
  (project_id, old_project_area_sq_ft, new_project_area_sq_ft, old_statement_plot_area_sqm, new_statement_plot_area_sqm, reconciliation_reason)
SELECT 
  p.id, 
  p.area_sq_ft, 
  p.area_sq_ft,
  pas.plot_area_sqm,
  ROUND(p.area_sq_ft::numeric / 10.7639104167, 4),
  'Synchronize feasibility statement plot_area_sqm from canonical project area_sq_ft'
FROM projects p
JOIN project_area_statements pas ON pas.project_id = p.id
WHERE p.area_sq_ft IS NOT NULL 
  AND TRIM(p.area_sq_ft) ~ '^[0-9]+(\.[0-9]+)?$'
  AND (pas.plot_area_sqm IS NULL OR pas.plot_area_sqm != ROUND(p.area_sq_ft::numeric / 10.7639104167, 4));

-- Synchronize feasibility statement plot_area_sqm from canonical projects.area_sq_ft
UPDATE project_area_statements pas
SET plot_area_sqm = ROUND(p.area_sq_ft::numeric / 10.7639104167, 4)
FROM projects p
WHERE pas.project_id = p.id
  AND p.area_sq_ft IS NOT NULL
  AND TRIM(p.area_sq_ft) ~ '^[0-9]+(\.[0-9]+)?$'
  AND (pas.plot_area_sqm IS NULL OR pas.plot_area_sqm != ROUND(p.area_sq_ft::numeric / 10.7639104167, 4));
