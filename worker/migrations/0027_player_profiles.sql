-- A Character Profile (worker/src/profiles.js, src/js/profile-policy.js): what an Ooga's owner chose to show about it,
-- beside the display name already on `players`. `body` is the profile in profile-policy.js's normal form (bio, sayings,
-- links and tipping details), never the display name. `character` is the handle the owner held when they saved it.
-- Deleting the account removes it.
CREATE TABLE player_profiles (
  player_id  INTEGER PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
  character  TEXT    NOT NULL,
  body       TEXT    NOT NULL,
  revision   INTEGER NOT NULL CHECK (revision > 0),
  updated_at INTEGER NOT NULL
);
CREATE INDEX player_profiles_character ON player_profiles(lower(character));
