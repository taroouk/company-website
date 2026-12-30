-- A deleted account is kept, hidden, so that the history of cars and
-- customers still says who did what.
ALTER TABLE users ADD COLUMN deleted_at timestamptz;
