-- Replace the whole verified roster in one write. Manual decisions stay in chat_host_access.
CREATE TABLE IF NOT EXISTS chat_host_roster (
  singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
  checked_at INTEGER NOT NULL,
  github_ids TEXT NOT NULL CHECK (json_type(github_ids) = 'array')
);
