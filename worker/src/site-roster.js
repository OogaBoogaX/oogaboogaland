// Internal RPC only. No HTTP route and no player sockets. The only durable value is a revision range reservation.
// After a wake an old relay can therefore recognize a fresh full snapshot, even if it missed the last update.
import { multiplayerRuntime } from "./multiplayer-runtime.js";
import { DurableObject } from "cloudflare:workers";
import { Directory } from "./site-directory.js";
import { rosterEnabled, rosterSources, rosterReply } from "./room-roster.js";

const BATCH_MS = 500, RANGE = 100000000;
export class SiteRoster extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.busy = false;
    this.failures = 0;
    if (!rosterEnabled(env)) return;
    ctx.blockConcurrencyWhile(async () => {
      const base = (await ctx.storage.get("through")) || 1;
      await ctx.storage.put("through", base + RANGE);
      this.directory = new Directory(env.ROOM, base, rosterSources(env));
    });
  }

  async privateRoute(q) {
    if (!multiplayerRuntime(this.env) || this.env.SITE_PM !== "1" ||
        this.env.SITE_ROSTER_ENABLED !== "1") return null;
    // The directory may have hibernated between invite and accept. Wait for
    // the same bounded sample as any simultaneous join, never replay a frame.
    const old = this.directory.rows.get(q?.id);
    if (!this.directory.lastBatch || old && old.source === q.source && old.mailbox !== q.mailbox) {
      if (old) this.directory.invalidate(old.source);
      if (!await this.schedule(true)) return null;
    }
    if (this.failures) return null;
    return this.directory.privateRoute(q);
  }

  // The canonical island can have zero sockets. A link deletion must still reach
  // the populated Rooms. No partner IDs or link graph cross the directory.
  async invalidateVoice() {
    if (!multiplayerRuntime(this.env) || this.env.SITE_VOICE !== "1" ||
        this.env.SITE_ROSTER_ENABLED !== "1") return;
    if (!this.directory.lastBatch) await this.schedule(true);
    const names = this.directory.sources.filter(name => name !== "island" &&
      (this.failures || this.directory.views.get(name)?.active));
    await Promise.allSettled(names.map(async name =>
      rosterReply(this.env.ROOM.getByName(name).siteLinkRefresh())));
  }

  changed(name) {
    if (!this.directory || !this.directory.invalidate(name)) return;
    this.schedule();
  }

  // Called by the private Inspector only. A cold read never polls Rooms or opens a watch.
  inspectorSummary() {
    if (!this.directory) return { status: "disabled" };
    const summary = this.directory.summary();
    if (this.failures) summary.status = "degraded";
    else if (this.busy) summary.status = "updating";
    return summary;
  }

  schedule(immediate = false) {
    if (!this.directory) return false;
    if (this.busy) return this.cycle;
    this.busy = true;
    let finish;
    this.cycle = new Promise(resolve => { finish = resolve; });
    setTimeout(() => this.ctx.waitUntil(this.publish().then(() => finish(!this.failures), () => {
      this.busy = false;
      finish(false);
    })), immediate ? 0 : BATCH_MS * (1 << this.failures));
    return this.cycle;
  }

  async publish() {
    if (!this.directory) return;
    let failed;
    try {
      failed = await this.directory.flush();
    } catch {
      // A missing sample is not an empty room. Drop to local-only mode and rebuild from all sources.
      failed = this.directory.sources;
    }
    if (failed.length) {
      await this.directory.degrade(failed);
      if (++this.failures <= 3) for (const name of failed) this.directory.invalidate(name);
    } else this.failures = 0;
    this.failures = Math.min(this.failures, 4);
    this.busy = false;
    if (this.directory.dirty.size) this.schedule();
  }
}
