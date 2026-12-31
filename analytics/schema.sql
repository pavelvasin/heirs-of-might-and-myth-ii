-- One cumulative snapshot per page visit. No event log or client timestamps.
CREATE TABLE IF NOT EXISTS visits (
  id TEXT PRIMARY KEY,
  visitor TEXT NOT NULL,
  created INTEGER NOT NULL,
  seen INTEGER NOT NULL,
  seq INTEGER NOT NULL,
  lang TEXT NOT NULL,
  active INTEGER NOT NULL,
  playing INTEGER NOT NULL,
  counts TEXT NOT NULL CHECK(json_valid(counts)),
  maps TEXT NOT NULL CHECK(json_valid(maps))
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS visit_start ON visits(created);
CREATE INDEX IF NOT EXISTS visit_profile ON visits(visitor,created);
CREATE INDEX IF NOT EXISTS visit_seen ON visits(seen);
