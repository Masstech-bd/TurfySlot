CREATE TABLE IF NOT EXISTS report_expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID REFERENCES users(id) ON DELETE CASCADE,
  turf_id UUID REFERENCES turfs(id) ON DELETE SET NULL,
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  expense_date DATE NOT NULL,
  category VARCHAR(30) NOT NULL CHECK (category IN ('utilities','maintenance','staff','supplies','rent','marketing','other')),
  description VARCHAR(500) NOT NULL,
  created_by UUID NOT NULL REFERENCES users(id),
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
  CHECK (owner_id IS NOT NULL OR turf_id IS NULL)
);

CREATE INDEX IF NOT EXISTS idx_report_expenses_owner_date ON report_expenses(owner_id, expense_date);
CREATE INDEX IF NOT EXISTS idx_report_expenses_turf_date ON report_expenses(turf_id, expense_date);
