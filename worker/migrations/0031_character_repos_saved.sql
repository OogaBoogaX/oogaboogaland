-- The studio's Save has a timestamp of its own (worker/src/character-repos.js), apart from `acted_at`, which a Check
-- moves: looking for a repository just before saving to it never keeps the Save refusing.
ALTER TABLE character_repos ADD COLUMN saved_at INTEGER NOT NULL DEFAULT 0;
