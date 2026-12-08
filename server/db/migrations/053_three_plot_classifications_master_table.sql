-- DS16 three-classification FSI/TDR master table rollout.
-- Additive/backward-compatible: retain legacy factor columns and boolean flag.

ALTER TABLE project_area_statements
  ADD COLUMN IF NOT EXISTS plot_classification VARCHAR(20),
  ADD COLUMN IF NOT EXISTS road_width_category VARCHAR(20);

-- Backfill only the new classification field. Existing inputs, factors, financials,
-- and snapshot JSON remain untouched. Never infer NMRDA for legacy records.
UPDATE project_area_statements
SET plot_classification = CASE WHEN is_gunthewari IS TRUE THEN 'gunthewari' ELSE 'nmc' END
WHERE plot_classification IS NULL;

-- Exact boundaries enter the next category: 12 -> 12–15, 15 -> 15–24, etc.
-- A null legacy road width is represented by the conservative below-9 category.
UPDATE project_area_statements
SET road_width_category = CASE
  WHEN road_width_m IS NULL OR road_width_m < 9 THEN 'below_9'
  WHEN road_width_m < 12 THEN '9_12'
  WHEN road_width_m < 15 THEN '12_15'
  WHEN road_width_m < 24 THEN '15_24'
  WHEN road_width_m < 30 THEN '24_30'
  ELSE '30_plus'
END
WHERE road_width_category IS NULL;

ALTER TABLE project_area_statements
  ALTER COLUMN plot_classification SET DEFAULT 'nmc',
  ALTER COLUMN plot_classification SET NOT NULL,
  ALTER COLUMN road_width_category SET DEFAULT 'below_9',
  ALTER COLUMN road_width_category SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'project_area_statements_plot_classification_check'
  ) THEN
    ALTER TABLE project_area_statements
      ADD CONSTRAINT project_area_statements_plot_classification_check
      CHECK (plot_classification IN ('nmc', 'nmrda', 'gunthewari'));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'project_area_statements_road_width_category_check'
  ) THEN
    ALTER TABLE project_area_statements
      ADD CONSTRAINT project_area_statements_road_width_category_check
      CHECK (road_width_category IN ('below_9', '9_12', '12_15', '15_24', '24_30', '30_plus'));
  END IF;
END $$;
