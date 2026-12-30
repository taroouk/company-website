ALTER TABLE leads
  -- What kind of car they want, when they have not picked one.
  ADD COLUMN category car_category,
  ADD COLUMN down_payment integer CHECK (down_payment >= 0),
  -- Null for customers who registered themselves on a screen.
  ADD COLUMN created_by uuid,
  ADD FOREIGN KEY (dealership_id, created_by) REFERENCES users (dealership_id, id);

CREATE TABLE vehicle_photos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_id uuid NOT NULL REFERENCES vehicles (id) ON DELETE CASCADE,
  mime text NOT NULL,
  data bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX vehicle_photos_vehicle_idx ON vehicle_photos (vehicle_id, created_at);
