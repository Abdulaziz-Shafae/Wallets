CREATE TABLE wallet_types (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  base TEXT NOT NULL REFERENCES assets(id),
  mask TEXT NOT NULL REFERENCES assets(id),
  width REAL NOT NULL CHECK (width BETWEEN 0.1 AND 50),
  height REAL NOT NULL CHECK (height BETWEEN 0.1 AND 50),
  created TEXT NOT NULL,
  updated TEXT NOT NULL
);
ALTER TABLE projects ADD COLUMN wallet_id TEXT REFERENCES wallet_types(id);
CREATE INDEX projects_wallet_id ON projects (wallet_id);
