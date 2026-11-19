ALTER TABLE workspace_settings
ADD COLUMN IF NOT EXISTS default_product VARCHAR(255);
ALTER TABLE workspace_settings
ADD COLUMN IF NOT EXISTS default_product UUID REFERENCES products(id);