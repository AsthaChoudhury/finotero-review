-- Email is the sign-in id. It was compared exactly as typed, so
-- "Riya@x.com" couldn't sign in as "riya@x.com", and the two could be
-- created as separate accounts. UserRepository now matches lower(email);
-- store it lowercase and make it unique that way across all organisations
-- (UserServiceImpl.createUser already refused a duplicate in another org).
--
-- If two live accounts differ only in case this fails on purpose: decide
-- which one to keep before migrating.
UPDATE users SET email = lower(email) WHERE email <> lower(email);

CREATE UNIQUE INDEX uq_users_email_lower ON users (lower(email)) WHERE deleted_at IS NULL;
