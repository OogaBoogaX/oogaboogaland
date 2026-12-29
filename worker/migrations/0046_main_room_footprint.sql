-- The old Worker can still receive a reservation or publication while D1
-- migrates. Never drop an owner, a hold or its waiting publication.
CREATE TABLE retired_main_rooms (room_key TEXT PRIMARY KEY NOT NULL);
CREATE TRIGGER check_retiring_room BEFORE INSERT ON retired_main_rooms
WHEN EXISTS (SELECT 1 FROM main_room_claims WHERE room_key = NEW.room_key)
  OR EXISTS (SELECT 1 FROM main_room_holds WHERE room_key = NEW.room_key)
  OR EXISTS (SELECT 1 FROM main_room_backups WHERE room_key = NEW.room_key)
BEGIN
  SELECT RAISE(ABORT, 'Mainland door still in use. Preserve the selection before retiring this room.');
END;

INSERT INTO retired_main_rooms VALUES
  ('-5.624684,-7,22.559376'), ('HQ-16'), ('HQ-17'), ('HQ-26'), ('HQ-27'), ('HQ-35'), ('B1-14'), ('B1-15');

CREATE TRIGGER retired_room_claim BEFORE INSERT ON main_room_claims
WHEN EXISTS (SELECT 1 FROM retired_main_rooms WHERE room_key = NEW.room_key)
BEGIN
  SELECT RAISE(ABORT, 'Retired mainland room');
END;
CREATE TRIGGER retired_room_move BEFORE UPDATE OF room_key ON main_room_claims
WHEN EXISTS (SELECT 1 FROM retired_main_rooms WHERE room_key = NEW.room_key)
BEGIN
  SELECT RAISE(ABORT, 'Retired mainland room');
END;
CREATE TRIGGER retired_room_hold BEFORE INSERT ON main_room_holds
WHEN EXISTS (SELECT 1 FROM retired_main_rooms WHERE room_key = NEW.room_key)
BEGIN
  SELECT RAISE(ABORT, 'Retired mainland room');
END;
