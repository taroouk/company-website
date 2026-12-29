-- A Techno employee: does the daily work, without an admin's powers.
ALTER TYPE user_role ADD VALUE 'support';
-- Compared as text: a new enum value cannot be used in the transaction adding it.
ALTER TABLE users
  DROP CONSTRAINT users_branch_required,
  ADD CONSTRAINT users_branch_required
    CHECK (role::text IN ('admin', 'support') OR branch_id IS NOT NULL);
