ALTER TABLE tasks ADD COLUMN IF NOT EXISTS urgent boolean;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS important boolean;
