-- Store each tracked call's result (what the user got back) next to its input (detail).
ALTER TABLE events ADD COLUMN output TEXT;
CREATE INDEX IF NOT EXISTS idx_events_output ON events(id) WHERE output IS NOT NULL;
