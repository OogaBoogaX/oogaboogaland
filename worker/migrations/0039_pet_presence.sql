-- Zero before first use. Positive saves send the pet away, negative saves recall it.
-- Its magnitude is the winning equipment revision. No location or second pet record.
ALTER TABLE player_equipment ADD COLUMN pet_trip INTEGER NOT NULL DEFAULT 0
  CHECK (pet_trip BETWEEN -revision AND revision);
