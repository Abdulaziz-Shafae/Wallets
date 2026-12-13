CREATE TABLE projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created TEXT NOT NULL,
  updated TEXT NOT NULL,
  settings TEXT NOT NULL,
  base TEXT,
  mask TEXT,
  thumbnail TEXT NOT NULL
);
CREATE INDEX projects_updated ON projects (updated DESC);
CREATE TABLE assets (
  id TEXT PRIMARY KEY,
  width INTEGER NOT NULL,
  height INTEGER NOT NULL
);
CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  expires INTEGER NOT NULL
);
CREATE TABLE login_attempts (
  address TEXT PRIMARY KEY,
  window INTEGER NOT NULL,
  count INTEGER NOT NULL
);
