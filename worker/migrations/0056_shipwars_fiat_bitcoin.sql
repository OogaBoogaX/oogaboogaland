-- ShipWars is FIAT against BITCOIN (worker/src/shipwars.js), and their leaderboard starts at nothing. The first two
-- factions' rows (`bigbtc`, `pleb`, migration 0021) and their captains' wins stay as they were, shown nowhere.
INSERT OR IGNORE INTO shipwars_factions (faction) VALUES ('fiat'), ('bitcoin');
