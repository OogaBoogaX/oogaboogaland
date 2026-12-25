-- Last valid named outfits for this repository. NULL until the owner opts in.
-- Account deletion cascades through character_repos. Equipment stays separate.
ALTER TABLE character_repos ADD COLUMN outfits TEXT
  CHECK (outfits IS NULL OR length(CAST(outfits AS BLOB)) <= 49152);
