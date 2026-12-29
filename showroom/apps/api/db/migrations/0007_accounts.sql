-- A dealership that signed up itself waits for Techno's approval.
ALTER TABLE dealerships
  ADD COLUMN status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('pending', 'active', 'suspended')),
  ADD COLUMN contact_phone text,
  ADD CONSTRAINT dealerships_platform_active CHECK (NOT is_platform OR status = 'active');

CREATE TABLE dealership_logos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL UNIQUE REFERENCES dealerships (id),
  mime text NOT NULL,
  data bytea NOT NULL
);
