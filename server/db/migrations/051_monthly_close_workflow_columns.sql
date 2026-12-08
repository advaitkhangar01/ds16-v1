-- Align installations bootstrapped from the legacy schema with the active
-- monthly-close workflow while retaining its verification and legacy snapshot fields.
ALTER TABLE monthly_closing_log
  ADD COLUMN IF NOT EXISTS had_pending_payroll BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS pending_payroll_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS pending_payroll_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS close_reason TEXT,
  ADD COLUMN IF NOT EXISTS snapshot JSONB NOT NULL DEFAULT '{}'::jsonb;

-- Preserve existing snapshot payloads when upgrading from the legacy schema.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'monthly_closing_log'
      AND column_name = 'financial_snapshot'
  ) THEN
    EXECUTE 'UPDATE monthly_closing_log
             SET snapshot = financial_snapshot
             WHERE snapshot = ''{}''::jsonb
               AND financial_snapshot IS NOT NULL';
  END IF;
END $$;
