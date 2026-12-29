-- The breaker and physical rockers follow the owner and design, including through a transfer.
-- Keep only the latest positions. No actor, timestamps or visit log.
CREATE TABLE bedroom_lighting (
  owner INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  slot INTEGER NOT NULL CHECK (slot IN (0, 1, 2)),
  bits INTEGER NOT NULL CHECK (bits BETWEEN 0 AND 15),
  version INTEGER NOT NULL CHECK (version >= 1),
  PRIMARY KEY (owner, slot)
);
