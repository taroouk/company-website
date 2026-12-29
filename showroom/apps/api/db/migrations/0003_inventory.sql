CREATE TYPE car_category AS ENUM ('suv', 'sedan', 'luxury', 'ev');
CREATE TYPE car_condition AS ENUM ('new', 'used');
CREATE TYPE vehicle_status AS ENUM ('available', 'reserved', 'in_transit', 'sold');

-- One row per model, trim and year that a dealership sells.
CREATE TABLE trims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL REFERENCES dealerships (id),
  make text NOT NULL,
  model text NOT NULL,
  name text NOT NULL,
  year smallint NOT NULL,
  category car_category NOT NULL,
  engine text,
  transmission text,
  horsepower integer CHECK (horsepower > 0),
  top_speed_kmh integer CHECK (top_speed_kmh > 0),
  warranty_years smallint CHECK (warranty_years >= 0),
  warranty_km integer CHECK (warranty_km >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (dealership_id, id)
);
CREATE UNIQUE INDEX trims_unique_idx
  ON trims (dealership_id, lower(make), lower(model), lower(name), year);

-- Standard palette, shared by every dealership.
CREATE TABLE colors (
  id smallint PRIMARY KEY,
  name_ar text NOT NULL,
  name_en text NOT NULL,
  hex char(7) NOT NULL
);
INSERT INTO colors (id, name_ar, name_en, hex) VALUES
  (1, 'أبيض', 'White', '#FFFFFF'),
  (2, 'أسود', 'Black', '#111111'),
  (3, 'فضي', 'Silver', '#C0C4C8'),
  (4, 'رمادي', 'Grey', '#6B7280'),
  (5, 'أزرق', 'Blue', '#2563EB'),
  (6, 'كحلي', 'Navy', '#1E3A6E'),
  (7, 'أحمر', 'Red', '#B91C1C'),
  (8, 'أخضر', 'Green', '#166534'),
  (9, 'بني', 'Brown', '#78350F'),
  (10, 'بيج', 'Beige', '#D9C7A3'),
  (11, 'ذهبي', 'Gold', '#B8963E'),
  (12, 'برتقالي', 'Orange', '#EA580C');

CREATE TABLE vehicles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL REFERENCES dealerships (id),
  branch_id uuid NOT NULL,
  trim_id uuid NOT NULL,
  vin varchar(17) NOT NULL CHECK (vin ~ '^[A-HJ-NPR-Z0-9]{17}$'),
  exterior_color_id smallint NOT NULL REFERENCES colors (id),
  interior_color_id smallint NOT NULL REFERENCES colors (id),
  mileage_km integer NOT NULL DEFAULT 0 CHECK (mileage_km >= 0),
  condition car_condition NOT NULL,
  is_certified boolean NOT NULL DEFAULT false,
  cash_price numeric(12, 2) NOT NULL CHECK (cash_price > 0),
  installment_price numeric(12, 2) CHECK (installment_price > 0),
  status vehicle_status NOT NULL DEFAULT 'available',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (dealership_id, vin),
  FOREIGN KEY (dealership_id, branch_id) REFERENCES branches (dealership_id, id),
  FOREIGN KEY (dealership_id, trim_id) REFERENCES trims (dealership_id, id)
);
CREATE INDEX vehicles_branch_idx ON vehicles (dealership_id, branch_id, status);
CREATE INDEX vehicles_trim_idx ON vehicles (dealership_id, trim_id);

CREATE TABLE vehicle_status_history (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  vehicle_id uuid NOT NULL REFERENCES vehicles (id) ON DELETE CASCADE,
  from_status vehicle_status,
  to_status vehicle_status NOT NULL,
  changed_by uuid REFERENCES users (id),
  changed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX vehicle_status_history_idx ON vehicle_status_history (vehicle_id, id);

CREATE TRIGGER trims_updated BEFORE UPDATE ON trims FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER vehicles_updated BEFORE UPDATE ON vehicles FOR EACH ROW EXECUTE FUNCTION set_updated_at();
