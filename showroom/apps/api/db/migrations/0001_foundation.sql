CREATE FUNCTION set_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END $$;

CREATE TYPE user_role AS ENUM ('admin', 'reception', 'sales');
CREATE TYPE device_type AS ENUM ('kiosk', 'robot', 'signage', 'tablet');
CREATE TYPE screen_orientation AS ENUM ('landscape', 'portrait');

CREATE TABLE dealerships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name_ar text NOT NULL,
  name_en text NOT NULL,
  logo_url text,
  theme jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE branches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL REFERENCES dealerships (id),
  name_ar text NOT NULL,
  name_en text NOT NULL,
  phone text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (dealership_id, name_ar),
  UNIQUE (dealership_id, name_en),
  -- Target for composite foreign keys, so a row can never point at a branch
  -- that belongs to another dealership.
  UNIQUE (dealership_id, id)
);

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL REFERENCES dealerships (id),
  branch_id uuid,
  full_name text NOT NULL,
  email text NOT NULL UNIQUE CHECK (email = lower(email)),
  password_hash text NOT NULL,
  role user_role NOT NULL,
  is_available boolean NOT NULL DEFAULT true,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (dealership_id, branch_id) REFERENCES branches (dealership_id, id),
  CONSTRAINT users_branch_required CHECK (role = 'admin' OR branch_id IS NOT NULL)
);
CREATE INDEX users_dealership_idx ON users (dealership_id);

CREATE TABLE refresh_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  -- All tokens descended from one login share a family, and are revoked together.
  family_id uuid NOT NULL,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  rotated_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX refresh_tokens_user_idx ON refresh_tokens (user_id);
CREATE INDEX refresh_tokens_family_idx ON refresh_tokens (family_id);

CREATE TABLE devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL REFERENCES dealerships (id),
  branch_id uuid NOT NULL,
  name text NOT NULL,
  type device_type NOT NULL,
  orientation screen_orientation NOT NULL,
  idle_reset_sec smallint NOT NULL DEFAULT 60 CHECK (idle_reset_sec BETWEEN 45 AND 60),
  is_active boolean NOT NULL DEFAULT true,
  token_hash text UNIQUE,
  pairing_code_hash text UNIQUE,
  pairing_expires_at timestamptz,
  last_seen_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (dealership_id, branch_id) REFERENCES branches (dealership_id, id)
);
CREATE INDEX devices_dealership_idx ON devices (dealership_id);

CREATE TRIGGER dealerships_updated BEFORE UPDATE ON dealerships FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER branches_updated BEFORE UPDATE ON branches FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER users_updated BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER devices_updated BEFORE UPDATE ON devices FOR EACH ROW EXECUTE FUNCTION set_updated_at();
