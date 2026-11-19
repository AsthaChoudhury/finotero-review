-- Fix Users table: Add email, drop username, make email unique per organization
ALTER TABLE users ADD COLUMN IF NOT EXISTS email VARCHAR(255);

-- Populate email from username if existing data exists, then enforce NOT NULL & UNIQUE
UPDATE users SET email = username WHERE email IS NULL;
ALTER TABLE users ALTER COLUMN email SET NOT NULL;
ALTER TABLE users DROP COLUMN IF EXISTS username;
ALTER TABLE users ADD CONSTRAINT uq_users_org_email UNIQUE (organization_id, email);

-- Workspace Settings: Fix default_product reference
ALTER TABLE workspace_settings DROP COLUMN IF EXISTS default_product;
ALTER TABLE workspace_settings ADD COLUMN default_product_id UUID REFERENCES products(id);

