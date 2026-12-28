CREATE TABLE IF NOT EXISTS report_incomes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  turf_id UUID REFERENCES turfs(id) ON DELETE SET NULL,
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  income_date DATE NOT NULL,
  category VARCHAR(30) NOT NULL CHECK (category IN ('rental','food_and_drink','equipment','other')),
  description VARCHAR(500) NOT NULL,
  created_by UUID NOT NULL REFERENCES users(id),
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_report_incomes_owner_date ON report_incomes(owner_id, income_date);
CREATE INDEX IF NOT EXISTS idx_report_incomes_turf_date ON report_incomes(turf_id, income_date);
