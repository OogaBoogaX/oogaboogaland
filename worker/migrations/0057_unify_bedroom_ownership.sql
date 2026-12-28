-- Transfer grandfathered bedroom assignments into the same permanent claim
-- table used by every other owner. A legacy reservation whose account has
-- never been created stays protected until that identity first signs in.
-- Retain the empty legacy table during mixed Worker versions; it must no
-- longer own a signed-in account's room.
--
-- Do not use the former retirement trigger for this migration: a transfer of
-- the storage representation is not a withdrawal of ownership.
-- Fail closed even if a historical or interrupted write somehow violated
-- the preceding legacy invariants. No hold, backup or existing claim can be
-- consumed just to finish the migration.
CREATE TABLE bedroom_import_guard (ok INTEGER CHECK(ok = 1));
INSERT INTO bedroom_import_guard
SELECT CASE WHEN EXISTS (
  SELECT 1 FROM bedroom_legacy l
  WHERE EXISTS (SELECT 1 FROM main_room_claims c WHERE c.player_id = l.player_id OR c.room_key = l.room_key)
    OR EXISTS (SELECT 1 FROM main_room_holds h WHERE h.player_id = l.player_id OR h.room_key = l.room_key)
    OR EXISTS (SELECT 1 FROM main_room_backups b WHERE b.player_id = l.player_id OR b.room_key = l.room_key)
) THEN 0 ELSE 1 END;
DROP TABLE bedroom_import_guard;

DROP TRIGGER bedroom_retire;
DROP TRIGGER legacy_claim;
DROP TRIGGER legacy_replace;
DROP TRIGGER legacy_hold;
DROP TRIGGER legacy_backup;

-- A missing player is not permission to fabricate an account, a login,
-- or a repository connection. Existing accounts without a repository row
-- may keep their permanent door just like a detached standard claim.
INSERT INTO character_repos (player_id)
SELECT l.player_id FROM bedroom_legacy l JOIN players p ON p.id = l.player_id
WHERE p.last_login_at > 0
  AND NOT EXISTS (SELECT 1 FROM character_repos r WHERE r.player_id = l.player_id)
  AND NOT EXISTS (SELECT 1 FROM character_pending_erasure e WHERE e.player_id = l.player_id)
ON CONFLICT DO NOTHING;

-- Protect a built-in original as a private named choice, separate from
-- the repository's Home. A previous private library is never overwritten.
CREATE TRIGGER bedroom_import_original AFTER INSERT ON main_room_claims
WHEN json_extract(NEW.layout, '$.builtIn') IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM bedroom_layouts WHERE player_id = NEW.player_id)
BEGIN
  INSERT INTO bedroom_layouts(player_id, version, designs)
    VALUES (NEW.player_id, lower(hex(randomblob(16))),
      json_object('source',json_object('format',1,'room',NULL),'active',1,
        'slots',json_array(
          json_object('name','Home','repository','','base',json_object('format',1,'room',NULL),'placements',json('{}')),
          json_object('name',CASE json_extract(NEW.layout,'$.builtIn')
            WHEN 'den' THEN 'The Den' WHEN 'office' THEN 'The Office' ELSE 'Original bedroom' END,
            'base',json_set(NEW.layout,'$.room',NULL),'placements',json('{}')))));
END;

-- Preserve the tenure of an imported assignment until it is actually
-- relinquished. All new claims use the ordinary inactivity rule.
CREATE TABLE bedroom_assignment_protection (
  player_id INTEGER PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE
);
CREATE TRIGGER bedroom_protection_release AFTER DELETE ON main_room_claims
WHEN NOT EXISTS (SELECT 1 FROM main_room_transfers WHERE player_id = OLD.player_id)
BEGIN DELETE FROM bedroom_assignment_protection WHERE player_id = OLD.player_id; END;

-- The legacy row itself carries the exact existing door. Its deletion and
-- insertion of the canonical claim are atomic, including on first login.
CREATE TRIGGER bedroom_adopt AFTER DELETE ON bedroom_legacy
WHEN EXISTS (SELECT 1 FROM players WHERE id = OLD.player_id AND last_login_at > 0)
  AND EXISTS (SELECT 1 FROM character_repos WHERE player_id = OLD.player_id)
  AND NOT EXISTS (SELECT 1 FROM character_pending_erasure WHERE player_id = OLD.player_id)
BEGIN
  INSERT INTO main_room_claims (room_key, player_id, repo_id, layout)
    SELECT OLD.room_key, OLD.player_id, r.repo_id, json_object('format',1,'room',OLD.room_key,'builtIn',
    CASE OLD.player_id WHEN 185141343 THEN 'den' WHEN 85768073 THEN 'office' WHEN 289396684 THEN 'bedroom' END)
    FROM character_repos r WHERE r.player_id = OLD.player_id;
  INSERT INTO bedroom_assignment_protection VALUES (OLD.player_id);
END;

-- Reinstate the blanket guard before transfers. Never permit an App-only
-- account to acquire a pending reservation through the publisher.
CREATE TRIGGER legacy_claim BEFORE INSERT ON main_room_claims
WHEN EXISTS (SELECT 1 FROM bedroom_legacy WHERE player_id = NEW.player_id OR room_key = NEW.room_key)
BEGIN SELECT RAISE(IGNORE); END;

DELETE FROM bedroom_legacy
WHERE EXISTS (SELECT 1 FROM players p JOIN character_repos r ON r.player_id = p.id
  WHERE p.id = bedroom_legacy.player_id AND p.last_login_at > 0)
  AND NOT EXISTS (SELECT 1 FROM character_pending_erasure e WHERE e.player_id = bedroom_legacy.player_id);

CREATE TRIGGER bedroom_import_after_signin AFTER INSERT ON players
WHEN NEW.last_login_at > 0
  AND EXISTS (SELECT 1 FROM bedroom_legacy WHERE player_id = NEW.id)
  AND NOT EXISTS (SELECT 1 FROM character_pending_erasure WHERE player_id = NEW.id)
BEGIN
  INSERT INTO character_repos (player_id) SELECT NEW.id
    WHERE NOT EXISTS (SELECT 1 FROM character_repos WHERE player_id = NEW.id);
  DELETE FROM bedroom_legacy WHERE player_id = NEW.id;
END;
CREATE TRIGGER bedroom_import_after_existing_signin AFTER UPDATE OF last_login_at ON players
WHEN NEW.last_login_at > 0
  AND EXISTS (SELECT 1 FROM bedroom_legacy WHERE player_id = NEW.id)
  AND NOT EXISTS (SELECT 1 FROM character_pending_erasure WHERE player_id = NEW.id)
BEGIN
  INSERT INTO character_repos (player_id) SELECT NEW.id
    WHERE NOT EXISTS (SELECT 1 FROM character_repos WHERE player_id = NEW.id);
  DELETE FROM bedroom_legacy WHERE player_id = NEW.id;
END;

-- Built-in layouts contain no repository content and survive detachment.
DROP TRIGGER main_room_relink;
CREATE TRIGGER main_room_relink AFTER UPDATE OF repo_id ON character_repos
WHEN OLD.repo_id IS NOT NEW.repo_id
BEGIN
  UPDATE main_room_claims SET repo_id = NEW.repo_id,
    layout = CASE WHEN json_extract(layout, '$.builtIn') IS NOT NULL THEN layout
      WHEN player_id IN (185141343,85768073,289396684) THEN json_object('format',1,'room',room_key,'builtIn',
        CASE player_id WHEN 185141343 THEN 'den' WHEN 85768073 THEN 'office' ELSE 'bedroom' END)
      ELSE NULL END
    WHERE player_id = NEW.player_id;
  DELETE FROM main_room_backups WHERE player_id = NEW.player_id;
END;

-- An older Worker completing an empty-manifest read must not clear the
-- protected active original during the migration/deploy handoff.
CREATE TRIGGER bedroom_preserve_original BEFORE UPDATE OF layout ON main_room_claims
WHEN OLD.player_id = NEW.player_id AND OLD.repo_id IS NEW.repo_id
  AND json_extract(OLD.layout, '$.builtIn') IS NOT NULL AND NEW.layout IS NULL
BEGIN
  DELETE FROM appearance_previous WHERE kind = 'room' AND player_id = OLD.player_id AND subject = OLD.room_key;
  SELECT RAISE(IGNORE);
END;

CREATE TRIGGER legacy_replace BEFORE UPDATE OF player_id, room_key ON main_room_claims
WHEN EXISTS (SELECT 1 FROM bedroom_legacy WHERE player_id = NEW.player_id OR room_key = NEW.room_key)
BEGIN SELECT RAISE(ABORT, 'Conflicting bedroom assignment'); END;
CREATE TRIGGER legacy_hold BEFORE INSERT ON main_room_holds
WHEN EXISTS (SELECT 1 FROM bedroom_legacy WHERE player_id = NEW.player_id OR room_key = NEW.room_key)
BEGIN SELECT RAISE(IGNORE); END;
CREATE TRIGGER legacy_backup BEFORE INSERT ON main_room_backups
WHEN EXISTS (SELECT 1 FROM bedroom_legacy WHERE player_id = NEW.player_id OR room_key = NEW.room_key)
BEGIN SELECT RAISE(IGNORE); END;

-- A pending migration reservation is never a vacant move destination.
-- Abort the complete transfer before its old claim can be deleted.
CREATE TRIGGER bedroom_pending_transfer BEFORE INSERT ON main_room_transfers
WHEN EXISTS (SELECT 1 FROM bedroom_legacy WHERE room_key IN (NEW.source, NEW.target)
  OR player_id = NEW.player_id)
BEGIN SELECT RAISE(ABORT, 'Pending bedroom reservation'); END;
