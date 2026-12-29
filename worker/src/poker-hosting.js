// Who may open a game in the private poker rooms (poker-suites.js). Anyone signed in may walk into an unlocked room
// and take a chair once a game is open there.
// `TEAM_IDS` lists Team Ooga Booga's GitHub account ids, comma-separated. It is a Worker secret, never a checked-in
// list, since who belongs to the organization is private. Unset, nobody is on the team.
export const teamMember = (env, id) => Number.isSafeInteger(id) && id > 0 &&
  String(env.TEAM_IDS || "").split(",").some((part) => Number(part) === id);
// Subscriptions do not exist yet: this is the one place to ask once they do.
export const premiumMember = () => false;
export const mayHost = (env, id) => teamMember(env, id) || premiumMember(env, id);
