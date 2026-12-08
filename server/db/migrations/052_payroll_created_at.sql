-- The finance transactions endpoint exposes payroll records with their creation time.
ALTER TABLE payroll
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
