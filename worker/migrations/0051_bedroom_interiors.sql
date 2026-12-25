-- Only the latest mechanism positions. Readers and sleepers live on their sockets.
CREATE TABLE bedroom_interiors (
  owner INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  slot INTEGER NOT NULL CHECK (slot BETWEEN 0 AND 2),
  bits INTEGER NOT NULL CHECK (bits BETWEEN 0 AND 8191),
  version INTEGER NOT NULL CHECK (version > 0),
  PRIMARY KEY (owner, slot)
);
