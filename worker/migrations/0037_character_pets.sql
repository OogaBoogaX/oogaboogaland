-- NULL leaves the choice with the account. A collection with active:null hides all companions.
ALTER TABLE character_published ADD COLUMN pets TEXT
  CHECK (pets IS NULL OR length(CAST(pets AS BLOB)) <= 512);
