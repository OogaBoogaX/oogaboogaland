-- Capture existing standard-room builds once. Moving, replacing or deleting
-- a claim must never assign an interior to the next holder of that door.
CREATE TABLE bedroom_builds (
  player_id INTEGER PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
  kind TEXT NOT NULL UNIQUE CHECK (kind IN ('hearth', 'stone'))
);

INSERT INTO bedroom_builds(player_id, kind)
SELECT m.player_id, CASE m.room_key WHEN 'HQ-21' THEN 'hearth' ELSE 'stone' END
FROM main_room_claims m
WHERE CASE WHEN json_valid(m.layout) THEN json_extract(m.layout, '$.palette') IS NULL ELSE 0 END
  -- HQ 21 was available to its incumbent. HQ 33 is specific to rules-without-rulers.
  AND (m.room_key = 'HQ-21' OR (m.room_key = 'HQ-33' AND m.player_id = 321615163));
