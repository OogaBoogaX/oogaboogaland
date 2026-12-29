-- A physical hold belongs to the lock state the owner saw. A refresh
-- can miss a whole unlock and re-lock during drain. Stamp the restriction
-- in the same transaction, including writes by a previous Worker version.
-- Keep only the latest marker, with no time, history or visitor identity.
ALTER TABLE bedroom_privacy ADD COLUMN hold_revision TEXT;

CREATE TRIGGER bedroom_hold_initial AFTER INSERT ON bedroom_privacy
WHEN NEW.locked = 1 OR NEW.dnd = 1 BEGIN
  UPDATE bedroom_privacy SET hold_revision = lower(hex(randomblob(16))) WHERE player_id = NEW.player_id;
END;
CREATE TRIGGER bedroom_hold_lock AFTER UPDATE OF locked ON bedroom_privacy
WHEN NEW.locked = 1 BEGIN
  UPDATE bedroom_privacy SET hold_revision = lower(hex(randomblob(16))) WHERE player_id = NEW.player_id;
END;
CREATE TRIGGER bedroom_hold_quiet AFTER UPDATE OF dnd ON bedroom_privacy
WHEN NEW.dnd = 1 BEGIN
  UPDATE bedroom_privacy SET hold_revision = lower(hex(randomblob(16))) WHERE player_id = NEW.player_id;
END;
