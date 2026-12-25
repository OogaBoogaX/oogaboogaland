-- A public, opaque name for local visibility choices, stable across renames.
-- Only accounts which publish a character or claim a room need one.
CREATE TABLE appearance_owners (
  player_id INTEGER PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE DEFAULT (lower(hex(randomblob(16))))
);
INSERT INTO appearance_owners(player_id)
  SELECT player_id FROM character_published UNION SELECT player_id FROM main_room_claims;
CREATE TRIGGER appearance_owner_body AFTER INSERT ON character_published BEGIN
  INSERT INTO appearance_owners(player_id) VALUES (NEW.player_id) ON CONFLICT DO NOTHING;
END;
CREATE TRIGGER appearance_owner_room AFTER INSERT ON main_room_claims BEGIN
  INSERT INTO appearance_owners(player_id) VALUES (NEW.player_id) ON CONFLICT DO NOTHING;
END;
CREATE TRIGGER appearance_owner_handoff AFTER UPDATE OF player_id ON main_room_claims BEGIN
  INSERT INTO appearance_owners(player_id) VALUES (NEW.player_id) ON CONFLICT DO NOTHING;
END;

-- One previous appearance per handle or door, usable for seven days.
-- Snapshot inside the successful write, including changes to the extras alone.
CREATE TABLE appearance_previous (
  kind TEXT NOT NULL, subject TEXT NOT NULL COLLATE NOCASE,
  player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  digest TEXT, body TEXT, movements TEXT, pets TEXT, layout TEXT, data BLOB,
  expires INTEGER NOT NULL,
  PRIMARY KEY (kind, subject)
);
CREATE INDEX appearance_expiry ON appearance_previous(expires);
CREATE TRIGGER appearance_replace AFTER UPDATE OF digest, movements, pets ON character_published
WHEN NEW.digest <> OLD.digest OR NEW.movements IS NOT OLD.movements OR NEW.pets IS NOT OLD.pets
BEGIN
  DELETE FROM appearance_previous WHERE kind = 'character' AND subject = OLD.handle;
  INSERT INTO appearance_previous(kind, subject, player_id, digest, body, movements, pets, data, expires)
    SELECT 'character', OLD.handle, OLD.player_id, OLD.digest, OLD.body, OLD.movements, OLD.pets, OLD.data, unixepoch() + 604800
    WHERE OLD.player_id = NEW.player_id AND OLD.handle = NEW.handle
      AND (OLD.movements IS NULL OR NEW.movements IS NOT NULL)
      AND (OLD.pets IS NULL OR NEW.pets IS NOT NULL);
END;
CREATE TRIGGER appearance_withdraw AFTER DELETE ON character_published BEGIN
  DELETE FROM appearance_previous WHERE kind = 'character' AND subject = OLD.handle;
END;
CREATE TRIGGER appearance_rename AFTER UPDATE OF handle ON character_published BEGIN
  DELETE FROM appearance_previous WHERE kind = 'character' AND subject = OLD.handle;
END;
CREATE TRIGGER appearance_redecorate AFTER UPDATE ON main_room_claims
WHEN OLD.layout IS NOT NEW.layout OR OLD.player_id <> NEW.player_id OR OLD.repo_id IS NOT NEW.repo_id
BEGIN
  DELETE FROM appearance_previous WHERE kind = 'room' AND subject = OLD.room_key;
  INSERT INTO appearance_previous(kind, subject, player_id, layout, expires)
    SELECT 'room', OLD.room_key, OLD.player_id, OLD.layout, unixepoch() + 604800
    WHERE OLD.player_id = NEW.player_id AND OLD.repo_id = NEW.repo_id AND OLD.layout IS NOT NULL AND NEW.layout IS NOT NULL;
END;
CREATE TRIGGER appearance_vacate AFTER DELETE ON main_room_claims BEGIN
  DELETE FROM appearance_previous WHERE kind = 'room' AND subject = OLD.room_key;
END;

-- Keep decisions separate from the repository's candidate. A repeated sync
-- cannot lift one. No reporter, files or free-form text are stored here.
CREATE TABLE appearance_quarantine (
  revision TEXT PRIMARY KEY, player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  kind TEXT NOT NULL, subject TEXT NOT NULL COLLATE NOCASE, replacement TEXT, created_at INTEGER NOT NULL
);
CREATE INDEX appearance_quarantine_subject ON appearance_quarantine(player_id, kind, subject);
CREATE INDEX appearance_quarantine_time ON appearance_quarantine(created_at);

-- One shared change signal. Every connected visitor can check the same
-- opaque value without sending the roster or receiving a list of subjects.
CREATE TABLE appearance_decisions (id INTEGER PRIMARY KEY CHECK(id = 1), stamp TEXT NOT NULL);
INSERT INTO appearance_decisions VALUES (1, lower(hex(randomblob(16))));
CREATE TRIGGER appearance_hold AFTER INSERT ON appearance_quarantine BEGIN
  UPDATE appearance_decisions SET stamp = lower(hex(randomblob(16)));
END;
CREATE TRIGGER appearance_revise AFTER UPDATE ON appearance_quarantine BEGIN
  UPDATE appearance_decisions SET stamp = lower(hex(randomblob(16)));
END;
CREATE TRIGGER appearance_release AFTER DELETE ON appearance_quarantine BEGIN
  UPDATE appearance_decisions SET stamp = lower(hex(randomblob(16)));
END;

CREATE TRIGGER appearance_removed AFTER DELETE ON character_published BEGIN
  UPDATE appearance_decisions SET stamp = lower(hex(randomblob(16)));
END;

-- Both Workers may serve requests during a rollout. Keep the old writer's
-- (player_id, reporter_id) conflict target intact, even across a rollback.
CREATE TABLE appearance_reports (
  player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  reporter_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  reason TEXT NOT NULL, digest TEXT, created_at INTEGER NOT NULL,
  kind TEXT NOT NULL, subject TEXT NOT NULL COLLATE NOCASE, revision TEXT,
  PRIMARY KEY (player_id, reporter_id, kind, subject)
);
CREATE INDEX appearance_reports_reporter ON appearance_reports(reporter_id, created_at);
CREATE INDEX appearance_reports_created ON appearance_reports(created_at);
CREATE VIEW appearance_report_feed AS
  SELECT player_id, reporter_id, reason, created_at, kind, subject, revision FROM appearance_reports
  UNION ALL
  SELECT player_id, reporter_id, reason, created_at, 'character', '', NULL FROM character_reports;
CREATE INDEX appearance_previous_digest ON appearance_previous(digest);
