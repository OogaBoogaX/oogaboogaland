-- Hosting decisions are append-only. See docs/ooga-chat-hosts.md for verification and revocation.
-- One decision per account per change. Reapplying this seed can never supersede a later revocation.
CREATE TABLE IF NOT EXISTS chat_host_access (
  decision INTEGER PRIMARY KEY,
  github_id INTEGER NOT NULL CHECK (github_id > 0),
  allowed INTEGER NOT NULL CHECK (allowed IN (0, 1)),
  change_ref TEXT NOT NULL CHECK (length(change_ref) BETWEEN 1 AND 100),
  decided_at INTEGER NOT NULL DEFAULT (unixepoch()),
  UNIQUE (github_id, change_ref)
);
CREATE INDEX IF NOT EXISTS chat_host_latest ON chat_host_access (github_id, decision DESC);

-- Only cards labelled “org member” at https://oogabooga.rocks/#tribe, matched to public GitHub user IDs.
INSERT INTO chat_host_access (github_id, allowed, change_ref) VALUES
  (3104223, 1, 'public-team-2026-12-20'),
  (6456095, 1, 'public-team-2026-12-20'),
  (72945059, 1, 'public-team-2026-12-20'),
  (82842780, 1, 'public-team-2026-12-20'),
  (83414300, 1, 'public-team-2026-12-20'),
  (95375789, 1, 'public-team-2026-12-20'),
  (106615835, 1, 'public-team-2026-12-20'),
  (140608503, 1, 'public-team-2026-12-20'),
  (289396684, 1, 'public-team-2026-12-20'),
  (321615163, 1, 'public-team-2026-12-20')
ON CONFLICT (github_id, change_ref) DO NOTHING;
