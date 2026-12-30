-- A deleted branch is kept, hidden, for the sold cars and closed customers
-- that happened there.
ALTER TABLE branches ADD COLUMN deleted_at timestamptz;

-- Nothing new can be put in one, say from a form left open meanwhile.
CREATE FUNCTION refuse_deleted_branch() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM branches
              WHERE id = NEW.branch_id AND deleted_at IS NOT NULL) THEN
    RAISE foreign_key_violation USING MESSAGE = 'Branch was deleted';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER users_branch_kept BEFORE INSERT OR UPDATE OF branch_id ON users
  FOR EACH ROW EXECUTE FUNCTION refuse_deleted_branch();
CREATE TRIGGER vehicles_branch_kept BEFORE INSERT OR UPDATE OF branch_id ON vehicles
  FOR EACH ROW EXECUTE FUNCTION refuse_deleted_branch();
CREATE TRIGGER devices_branch_kept BEFORE INSERT OR UPDATE OF branch_id ON devices
  FOR EACH ROW EXECUTE FUNCTION refuse_deleted_branch();
CREATE TRIGGER leads_branch_kept BEFORE INSERT OR UPDATE OF branch_id ON leads
  FOR EACH ROW EXECUTE FUNCTION refuse_deleted_branch();
