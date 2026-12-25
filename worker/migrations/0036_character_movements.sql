-- One validated visual program per published handle, removed with that publication.
ALTER TABLE character_published ADD COLUMN movements TEXT
  CHECK (movements IS NULL OR length(CAST(movements AS BLOB)) <= 2048);
