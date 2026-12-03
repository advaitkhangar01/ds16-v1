-- Migration 047: Multi-Plot Financial Statement of Redevelopment
-- Additive, backward-compatible table for plot-level redevelopment entries under a parent project.

CREATE TABLE IF NOT EXISTS project_redevelopment_plots (
  id SERIAL PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  plot_identifier VARCHAR(80) NOT NULL,
  source_mode VARCHAR(30) NOT NULL DEFAULT 'unattributed'
    CHECK (source_mode IN ('parent_project', 'linked_project', 'unattributed')),
  linked_project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
  expected_profit_salable NUMERIC(16, 2) DEFAULT NULL
    CHECK (expected_profit_salable IS NULL OR expected_profit_salable >= 0),
  order_index INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  engine_version VARCHAR(40) DEFAULT NULL,
  business_rule_version VARCHAR(40) DEFAULT NULL,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Unique active plot identifier (case-insensitive, trimmed) per parent project
CREATE UNIQUE INDEX IF NOT EXISTS uq_redev_plots_active_identifier
  ON project_redevelopment_plots (project_id, LOWER(TRIM(plot_identifier)))
  WHERE is_active = TRUE;

-- At most one active plot can be attributed to the parent project itself (prevents duplicating parent costs)
CREATE UNIQUE INDEX IF NOT EXISTS uq_redev_plots_single_parent_source
  ON project_redevelopment_plots (project_id)
  WHERE is_active = TRUE AND source_mode = 'parent_project';

CREATE INDEX IF NOT EXISTS idx_redev_plots_project_active
  ON project_redevelopment_plots (project_id, is_active, order_index, id);
