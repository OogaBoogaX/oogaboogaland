// Staging has the v7 pilot namespace. Keep its stored data dormant while rock serves the island.
import { DurableObject } from "cloudflare:workers";
export { default } from "./index.js";
export * from "./index.js";
export class SiteRoster extends DurableObject {}
