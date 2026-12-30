-- When the salesperson said "I have this customer".
ALTER TABLE leads ADD COLUMN accepted_at timestamptz;
-- Customers already dealt with are not waiting for anyone.
UPDATE leads SET accepted_at = created_at
 WHERE assigned_to IS NOT NULL AND status <> 'new';

-- Handed to someone else, it has to be accepted again.
CREATE FUNCTION reset_lead_accepted() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.assigned_to IS DISTINCT FROM OLD.assigned_to
     AND NEW.accepted_at IS NOT DISTINCT FROM OLD.accepted_at THEN
    NEW.accepted_at := NULL;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER leads_accepted_reset BEFORE UPDATE OF assigned_to ON leads
  FOR EACH ROW EXECUTE FUNCTION reset_lead_accepted();
