-- Pairing codes no longer expire: they last until used or cancelled by an admin.
-- Codes that had already expired must not come back to life.
UPDATE devices SET pairing_code_hash = NULL WHERE pairing_expires_at <= now();
ALTER TABLE devices DROP COLUMN pairing_expires_at;

-- Screens no longer reset themselves when nobody touches them.
ALTER TABLE devices DROP COLUMN idle_reset_sec;
