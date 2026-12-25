-- What a signed-in player has earned and how far they are toward it (worker/src/achievements.js, whose ids are
-- src/js/achievements.js's). An achievement is kept once an account, so it can't be awarded twice; a step's `parts`
-- holds a bit for each part seen, so two devices only ever add to it. Deleting the account removes both.
CREATE TABLE player_achievements (
  player_id   INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  achievement TEXT    NOT NULL,
  earned_at   INTEGER NOT NULL,
  PRIMARY KEY (player_id, achievement)
) WITHOUT ROWID;
CREATE TABLE achievement_steps (
  player_id   INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  achievement TEXT    NOT NULL,
  step        TEXT    NOT NULL,
  parts       INTEGER NOT NULL CHECK (parts > 0),
  updated_at  INTEGER NOT NULL,
  PRIMARY KEY (player_id, achievement, step)
) WITHOUT ROWID;
