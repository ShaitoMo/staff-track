-- The Arabic name is unique the way the English one is (20260816112111): per branch, and among the chain-wide periods.
-- Periods with no Arabic name yet don't clash: NULLs are distinct.
CREATE UNIQUE INDEX shift_period_branch_name_ar_uniq
  ON shift_periods (branch_id, name_ar) WHERE branch_id IS NOT NULL;

CREATE UNIQUE INDEX shift_period_global_name_ar_uniq
  ON shift_periods (name_ar) WHERE branch_id IS NULL;
