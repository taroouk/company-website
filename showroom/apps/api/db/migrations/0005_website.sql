-- Techno's own account. It manages the company website; no dealership can.
ALTER TABLE dealerships ADD COLUMN is_platform boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX dealerships_one_platform ON dealerships (is_platform) WHERE is_platform;

-- Finance plans and offer shown on a dealership's screens. Null: not set yet.
ALTER TABLE dealerships ADD COLUMN screen_offers jsonb;

-- One row: there is one website.
CREATE TABLE website (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  -- Only edited texts and images, by path; the website holds the originals.
  content jsonb NOT NULL DEFAULT '{}',
  notify_email text,
  whatsapp text
);
INSERT INTO website DEFAULT VALUES;

CREATE TABLE website_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mime text NOT NULL,
  data bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE website_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  topic text NOT NULL,
  name text NOT NULL,
  email text NOT NULL,
  phone text,
  message text NOT NULL,
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'replied')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX website_messages_created_idx ON website_messages (created_at DESC);
