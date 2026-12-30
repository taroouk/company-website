-- A deleted branch keeps its name, for the sold cars and closed customers that
-- still show it. Only the branches in use need names that differ.
ALTER TABLE branches
  DROP CONSTRAINT branches_dealership_id_name_ar_key,
  DROP CONSTRAINT branches_dealership_id_name_en_key;
UPDATE branches
   SET name_ar = replace(name_ar, ' #' || id, ''),
       name_en = replace(name_en, ' #' || id, '')
 WHERE deleted_at IS NOT NULL;
CREATE UNIQUE INDEX branches_name_ar_in_use ON branches (dealership_id, name_ar)
  WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX branches_name_en_in_use ON branches (dealership_id, name_en)
  WHERE deleted_at IS NULL;

-- A sold car may be edited where it is; anything else has to move out.
CREATE OR REPLACE FUNCTION refuse_deleted_branch() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.branch_id IS NOT DISTINCT FROM OLD.branch_id THEN
    IF TG_TABLE_NAME <> 'vehicles' OR to_jsonb(NEW) ->> 'status' = 'sold' THEN
      RETURN NEW;
    END IF;
  END IF;
  IF EXISTS (SELECT 1 FROM branches
              WHERE id = NEW.branch_id AND deleted_at IS NOT NULL) THEN
    RAISE foreign_key_violation USING MESSAGE = 'Branch was deleted';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER vehicles_branch_kept ON vehicles;
CREATE TRIGGER vehicles_branch_kept
  BEFORE INSERT OR UPDATE OF branch_id, status ON vehicles
  FOR EACH ROW EXECUTE FUNCTION refuse_deleted_branch();
