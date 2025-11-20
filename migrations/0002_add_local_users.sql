-- Create table for storing manual users
CREATE TABLE local_users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  password TEXT NOT NULL,
  name TEXT,
  created_at TEXT NOT NULL
);

-- Create an index for faster login lookups
CREATE INDEX idx_local_users_email ON local_users(email);