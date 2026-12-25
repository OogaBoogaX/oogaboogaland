// Hosted bedrooms ship together. A partial set of local preview switches
// must never expose guest controls without island admission and privacy.
// The one Room named island holds both, so a split island offers neither.
import { splitIsland } from "./socket-home.js";

const hosted = env => env?.ENVIRONMENT === "staging" || env?.ENVIRONMENT === "production";
const live = env => env.PERSONAL_BEDROOMS === "1" && env.CHARACTER_REPOS === "1" && !splitIsland(env);
const loopback = env => /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(env.SITE_ORIGIN);

export const access = env => hosted(env) ? live(env) : env?.BEDROOM_ACCESS === "1";
export const privacy = env => hosted(env) ? live(env) :
  env?.ENVIRONMENT === "local" && env.BEDROOM_PRIVACY === "1";
export const editing = env => hosted(env) ? live(env) : env?.BEDROOM_EDITOR === "1" && loopback(env);
export const lighting = env => hosted(env) ? live(env) :
  env?.BEDROOM_LIGHTING === "1" && privacy(env) && access(env) && editing(env);
export const interiors = env => hosted(env) ? live(env) :
  env?.BEDROOM_INTERIORS === "1" && access(env) && loopback(env);
// Separate rollout. A standalone editor or a partial set of switches
// cannot publish assets to visitors.
export const personalArt = env => env?.PERSONAL_ROOM_ART === "1" && editing(env) && privacy(env) && interiors(env);
