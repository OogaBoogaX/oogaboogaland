-- The X account a player proved is theirs by signing in with X (worker/src/x-link.js), shown on their Character Profile.
-- `x_id` is X's own account id: one X account belongs to one player, the last to sign in with it. No X token is kept.
-- Deleting the account removes it.
CREATE TABLE player_x_links (
  player_id INTEGER PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
  x_id      TEXT    NOT NULL UNIQUE,
  username  TEXT    NOT NULL,
  linked_at INTEGER NOT NULL
);
-- Handles typed into a profile before this were never checked, so they are dropped rather than shown as someone's.
UPDATE player_profiles SET body = json_remove(body, '$.x') WHERE json_extract(body, '$.x') IS NOT NULL;
