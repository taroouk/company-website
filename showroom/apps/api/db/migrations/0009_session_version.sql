-- An access token carries this number. It changes with the password, so tokens
-- issued before stop working at once instead of when they expire.
ALTER TABLE users ADD COLUMN session_version integer NOT NULL DEFAULT 0;

CREATE FUNCTION bump_session_version() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.session_version := OLD.session_version + 1;
  RETURN NEW;
END $$;

-- In the database, so no way of changing a password can forget it.
CREATE TRIGGER users_password_ends_sessions
  BEFORE UPDATE OF password_hash ON users
  FOR EACH ROW WHEN (OLD.password_hash IS DISTINCT FROM NEW.password_hash)
  EXECUTE FUNCTION bump_session_version();
