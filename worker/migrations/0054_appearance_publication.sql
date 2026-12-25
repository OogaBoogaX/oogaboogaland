-- The existing opaque decision stamp already covers holds and withdrawals.
-- A missed publication (including a companion or loop alone) needs the same recovery.
CREATE TRIGGER appearance_published AFTER INSERT ON character_published BEGIN
  UPDATE appearance_decisions SET stamp = lower(hex(randomblob(16)));
END;
CREATE TRIGGER appearance_changed AFTER UPDATE OF handle, digest, movements, pets ON character_published
WHEN OLD.handle IS NOT NEW.handle OR OLD.digest IS NOT NEW.digest OR OLD.movements IS NOT NEW.movements OR OLD.pets IS NOT NEW.pets BEGIN
  UPDATE appearance_decisions SET stamp = lower(hex(randomblob(16)));
END;
