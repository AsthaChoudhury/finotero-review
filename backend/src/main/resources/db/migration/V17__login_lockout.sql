-- Failed sign-ins in a row, and when a lockout from too many of them ends.
-- A successful sign-in or an admin password reset clears both.
ALTER TABLE users
    ADD COLUMN failed_logins INT NOT NULL DEFAULT 0,
    ADD COLUMN locked_until TIMESTAMPTZ;
