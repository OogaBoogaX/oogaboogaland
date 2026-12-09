-- A merged pull request is a notice too (review-notices.js `mergedFrom`): the table again, its `state` taking 'merged'.
-- SQLite changes no CHECK in place, so the rows move to a new table.
CREATE TABLE review_notices_next (
  id          INTEGER PRIMARY KEY,                -- GitHub's review id, or for a merge MERGED_BASE plus the pull request's id
  player_id   INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  created_at  INTEGER NOT NULL,                   -- unix seconds, when the webhook arrived
  seen        INTEGER NOT NULL DEFAULT 0,
  repo        TEXT    NOT NULL,                   -- the repository's name in the OogaBoogaX organisation
  number      INTEGER NOT NULL,
  title       TEXT    NOT NULL,
  reviewer    TEXT    NOT NULL,                   -- the reviewer's login, or who merged it
  reviewer_id INTEGER NOT NULL,
  state       TEXT    NOT NULL CHECK (state IN ('approved', 'changes', 'commented', 'watchtower', 'merged')),
  verdict     TEXT    NOT NULL,                   -- a Watchtower review's verdict line, a merge's base branch, else empty
  url         TEXT    NOT NULL CHECK (url LIKE 'https://github.com/%')
);
INSERT INTO review_notices_next SELECT id, player_id, created_at, seen, repo, number, title, reviewer, reviewer_id, state, verdict, url FROM review_notices;
DROP TABLE review_notices;
ALTER TABLE review_notices_next RENAME TO review_notices;
CREATE INDEX review_notices_account ON review_notices(player_id, created_at);
CREATE INDEX review_notices_time ON review_notices(created_at);
