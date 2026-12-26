// Hosted bedrooms ship together. A partial set of local preview switches
// must never expose guest controls without island admission and privacy.
// Both floors share a single door authority. Numbered homes cannot
// grant access. Legacy sockets still need their doors during a drain.
import { splitIsland } from "./socket-home.js";

const hosted = env => env?.ENVIRONMENT === "staging" || env?.ENVIRONMENT === "production";
export const bedroomHost = env => !splitIsland(env) ? "island" :
  env.DESTINATION_HQ === "1" && env.DESTINATION_ADMISSION === "1" ? "island-hq" : null;
const live = (env, name) => {
  if (env.PERSONAL_BEDROOMS !== "1" || env.CHARACTER_REPOS !== "1") return false;
  if (name === "island" && env.MOVEMENT_HOST === "drain") return true;
  const host = bedroomHost(env);
  return !!host && (!name || name === host);
};
const loopback = env => /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(env.SITE_ORIGIN);

export const access = (env, name) => hosted(env) ? live(env, name) : env?.BEDROOM_ACCESS === "1";
export const privacy = (env, name) => hosted(env) ? live(env, name) :
  env?.ENVIRONMENT === "local" && env.BEDROOM_PRIVACY === "1";
export const editing = (env, name) => hosted(env) ? live(env, name) : env?.BEDROOM_EDITOR === "1" && loopback(env);
export const lighting = env => hosted(env) ? live(env) :
  env?.BEDROOM_LIGHTING === "1" && privacy(env) && access(env) && editing(env);
export const interiors = env => hosted(env) ? live(env) :
  env?.BEDROOM_INTERIORS === "1" && access(env) && loopback(env);
// Separate rollout. A standalone editor or a partial set of switches
// cannot publish assets to visitors.
export const personalArt = env => env?.PERSONAL_ROOM_ART === "1" && editing(env) && privacy(env) && interiors(env);
