-- One complete snapshot. No player or team membership is created by this grant.
CREATE TABLE revision_moderators (
  singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
  checked_at INTEGER NOT NULL,
  github_ids TEXT NOT NULL CHECK (json_type(github_ids) = 'array')
);

-- Evaluate freshness in the statement that uses the grant, including writes.
CREATE VIEW active_revision_moderators AS
  SELECT member.value AS github_id
  FROM revision_moderators, json_each(github_ids) AS member
  WHERE member.type = 'integer' AND checked_at <= unixepoch() AND checked_at > unixepoch() - 1800;
