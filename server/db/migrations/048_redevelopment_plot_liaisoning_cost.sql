-- Migration 048: Dedicated Per-Plot Liaisoning Cost in Financial Statement of Redevelopment
-- Additive, backward-compatible column on project_redevelopment_plots.
-- NULL = Not Entered, 0 = Explicit Zero, > 0 = Manual INR amount.

ALTER TABLE project_redevelopment_plots
  ADD COLUMN IF NOT EXISTS liaisoning_cost NUMERIC(16, 2) DEFAULT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'chk_redev_plots_liaisoning_cost_nonneg'
  ) THEN
    ALTER TABLE project_redevelopment_plots
      ADD CONSTRAINT chk_redev_plots_liaisoning_cost_nonneg
      CHECK (liaisoning_cost IS NULL OR liaisoning_cost >= 0);
  END IF;
END $$;
