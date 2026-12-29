-- Targets for the composite foreign keys below.
ALTER TABLE users ADD UNIQUE (dealership_id, id);

-- Customers who registered on a showroom screen.
CREATE TABLE leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL REFERENCES dealerships (id),
  branch_id uuid NOT NULL,
  -- Null when no salesperson was available; reception then assigns one.
  assigned_to uuid,
  trim_id uuid,
  name text NOT NULL,
  phone text NOT NULL,
  purpose text NOT NULL CHECK (purpose IN ('buy', 'finance')),
  budget text NOT NULL CHECK (budget IN ('under_1m', '1m_2m', 'over_2m')),
  timing text NOT NULL CHECK (timing IN ('this_week', 'comparing')),
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (dealership_id, branch_id) REFERENCES branches (dealership_id, id),
  FOREIGN KEY (dealership_id, assigned_to) REFERENCES users (dealership_id, id),
  FOREIGN KEY (dealership_id, trim_id) REFERENCES trims (dealership_id, id)
);
CREATE INDEX leads_branch_idx ON leads (dealership_id, branch_id, created_at DESC);
CREATE INDEX leads_assigned_idx ON leads (assigned_to, created_at DESC);
