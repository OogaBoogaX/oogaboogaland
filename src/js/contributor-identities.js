// Confirmed attribution only. Shared unchanged by the page, snapshot bake and Worker.
// Contribution aliases never grant access. The separate accountIdentities table pins verified numeric owners.
(() => {
  "use strict";
  const scope = typeof window === "undefined" ? globalThis : window;
  const BL = scope.BL = scope.BL || {};
  // These owners were explicitly confirmed by the maintainer. Display names
  // alone must never add entries to this table.
  const OWNERS = Object.freeze({
    "email:bdb4923572c8ac13": "MrHodlX",
    "email:56537ddd43347582": "MrHodlX",
    "harry": "hotpixelgroup"
  });
  const METRICS = ["commits", "prs", "reviews", "issues", "comments", "merges"];
  const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
  const ownerOf = (login) => typeof login === "string" && Object.hasOwn(OWNERS, login.toLowerCase()) ? OWNERS[login.toLowerCase()] : login;
  const number = (value) => Number.isSafeInteger(value) && value >= 0 ? value : 0;
  const addCounts = (into, from) => {
    for (const key of METRICS) into[key] = Math.min(Number.MAX_SAFE_INTEGER, (into[key] || 0) + number(from?.[key]));
  };
  const stamp = (value, at) => {
    const n = typeof value === "string" && ISO.test(value) ? Date.parse(value) : NaN;
    return n > 0 && n <= at ? n : 0;
  };
  const mapped = (row) => row && typeof row.login === "string" && ownerOf(row.login) !== row.login;

  const mergeRows = (rows, board, at) => {
    if (!Array.isArray(rows) || !rows.some(mapped)) return rows;
    const groups = new Map();
    for (const row of rows) {
      if (!row || typeof row.login !== "string") continue;
      const login = ownerOf(row.login), key = login.toLowerCase();
      let group = groups.get(key);
      if (!group) { group = []; groups.set(key, group); }
      group.push(row);
    }
    const out = [];
    for (const group of groups.values()) {
      const alias = group.find(mapped);
      if (!alias) { out.push(...group); continue; }
      const login = ownerOf(alias.login);
      if (board) {
        let count = 0;
        for (const row of group) count = Math.min(Number.MAX_SAFE_INTEGER, count + number(row.count));
        out.push({ login, count });
        continue;
      }
      // A bot source's flags/profile must not overwrite its human owner's metadata.
      const canonical = group.find((row) => !mapped(row));
      const merged = { ...canonical, login }, counts = {}, weeks = new Map(), attributed = new Set();
      let first = 0, last = 0, hasCounts = false, hasWeekly = false;
      for (const row of group) {
        const joined = stamp(row.first_seen_at, at), seen = stamp(row.last_seen_at, at);
        if (joined && (!first || joined < first)) first = joined;
        if (seen > last) last = seen;
        if (row.counts) { addCounts(counts, row.counts); hasCounts = true; }
        if (mapped(row)) attributed.add(row.login.toLowerCase());
        if (Array.isArray(row.attributed_logins)) for (const name of row.attributed_logins) if (typeof name === "string") attributed.add(name);
        if (!Array.isArray(row.weekly)) continue;
        hasWeekly = true;
        for (const rowWeek of row.weekly) {
          if (!rowWeek || typeof rowWeek.week !== "string") continue;
          let week = weeks.get(rowWeek.week);
          if (!week) { week = { week: rowWeek.week }; weeks.set(rowWeek.week, week); }
          addCounts(week, rowWeek);
        }
      }
      if (first) merged.first_seen_at = new Date(first).toISOString();
      if (last) merged.last_seen_at = new Date(last).toISOString();
      if (hasCounts) merged.counts = counts;
      if (hasWeekly) merged.weekly = [...weeks.values()].sort((a, b) => a.week.localeCompare(b.week));
      merged.attributed_logins = [...attributed].sort();
      out.push(merged);
    }
    if (board) out.sort((a, b) => number(b.count) - number(a.count) || a.login.localeCompare(b.login));
    return out;
  };

  const normalizeScope = (input, at) => {
    const contributors = mergeRows(input.contributors, false, at);
    let leaderboards = input.leaderboards;
    for (const key of METRICS) {
      const board = mergeRows(input.leaderboards?.[key], true, at);
      if (board === input.leaderboards?.[key]) continue;
      if (leaderboards === input.leaderboards) leaderboards = { ...leaderboards };
      leaderboards[key] = board;
    }
    if (contributors === input.contributors && leaderboards === input.leaderboards) return input;
    let totals = input.totals;
    if (Array.isArray(contributors) && contributors.length !== input.contributors.length && totals) {
      totals = { ...totals, contributors: Math.max(0, number(totals.contributors) - (input.contributors.length - contributors.length)) };
    }
    // Activity totals and repository weekly totals already count these events;
    // only their owners change, so adding to those totals would double-count.
    return { ...input, contributors, leaderboards, totals };
  };
  const normalizeStats = (input, at = Date.now()) => {
    if (input?.meta?.schema_version !== 3 || typeof input.meta.org !== "string" || input.meta.org.toLowerCase() !== "oogaboogax") return input;
    const result = normalizeScope(input, at);
    let repos = input.repos, recent = input.recent;
    if (Array.isArray(repos)) {
      const normalized = repos.map((repo) => normalizeScope(repo, at));
      if (normalized.some((repo, i) => repo !== repos[i])) repos = normalized;
    }
    if (Array.isArray(recent) && recent.some(mapped)) recent = recent.map((row) => mapped(row) ? { ...row, login: ownerOf(row.login) } : row);
    return repos === input.repos && recent === input.recent ? result : { ...result, repos, recent };
  };
  // Invited guests: GitHub accounts the maintainer has given a custom character without their having contributed. Their
  // character files are bundled like anyone's, so the Worker lets them sign in as the owner of that Ooga, but the page
  // keeps them off the contributor roster: their Ooga joins only as its owner's own avatar (contributors.js
  // `addInvited`), with no NPC copy, bed or work of its own. Only the maintainer adds a login here; a character file
  // cannot mark itself invited. Work of theirs takes their line out just as it does a player's (next).
  const INVITED = Object.freeze(new Set([
    "callebtc",
    "jcarlasare2186",
    "mononaut",
    "moonsettler",
    "reardencode",
    "rot13maxi"
  ]));
  // Players: owners of a bundled Ooga with nothing else of theirs landed in the organization. Drawing one or changing its
  // look is playing, not contributing, so they are kept off the roster as a guest is, and keep their Ooga and sign-in.
  // Work of theirs merged in any OogaBoogaX repository takes their line out (scripts/contributor-players.mjs, after each
  // merge into rock), as does an issue of theirs that a merged pull request closed, and a maintainer does by hand for a
  // design approved for building. Any other issue, or a pull request not merged, does not. One lower-case login a line.
  const PLAYERS = Object.freeze(new Set([
    "amlozano1",
    "dickwhitmanbtc",
    "getfoxy",
    "global-dsb",
    "hashbooga",
    "homerhodl",
    "ibrihamturay-coder",
    "kitsboy",
    "korg1970",
    "l0n0",
    "laptopsplural",
    "lirancohen",
    "max-radin",
    "miguelmedeiros",
    "mikeinspace",
    "natalievarty",
    "needcreations",
    "nickdagreek1",
    "satsmason",
    "shitnobi",
    "svrnsociety",
    "unclejim7",
    "yuri-svb"
  ]));
  // Credited: contributors with no commit of their own. The same script adds somebody whose issue a merged pull request
  // closed; a maintainer adds the rest by hand (an approved design, a co-author, a private security reporter who asked
  // for credit, never one who did not: CONTRIBUTING.md, Who is a contributor). Each with the day they were credited
  // (UTC), which dates their Ooga when Oogatron has never seen them. worker/src/contributor-policy.js counts them as it counts anyone with a commit.
  const CREDITED = Object.freeze(new Map([
    ["100megasats", "2026-12-17"],
    ["bitcoinubuntu", "2026-12-17"]
  ]));
  // In the cast as a character alone, a guest or a player, not as a contributor.
  const invited = (login) => typeof login === "string" && (INVITED.has(login.toLowerCase()) || PLAYERS.has(login.toLowerCase()));
  // An Ooga's handle is its owner's GitHub login (scripts/character-identity.mjs `checkHandle`). These had another handle
  // once, by the login that owns them now: what was hashed from it keeps its look (characters.js `seedOf`), and the
  // owner's own repository may still name it (worker/src/character-repos.js). Never an alias: somebody else on GitHub
  // may hold the old name, so it counts only together with the owner's login. `npm run character:rename` adds one.
  const FORMER = Object.freeze({
    "bitclank-bill": "Bitcoin-Bill",
    "jcarlasare2186": "joecarlasare",
    "lirancohen": "itsLiran",
    "nickdagreek1": "NickDaGreek",
    "ottoz0r": "bc1gui"
  });
  const formerOf = (login) => { const key = String(login).toLowerCase(); return Object.hasOwn(FORMER, key) ? FORMER[key] : null; };
  // The SHA-256 of a character file as it was renamed, and of the same file before (scripts/character-bake.mjs
  // `sourceOf`): only its identity lines differ, so a look baked from the one is made again from the other. A later edit
  // of the file changes its hash, and the row stops counting. `npm run character:rename` adds one.
  const SOURCES = Object.freeze({
    "5b04a8089b3a3f632782c960ce56086cd1c26e7d766aacf842d9faf930514248": Object.freeze(["cd1af50a4082acd5763cca301098975d7c5b46bf64405d8ac4dfd411639fcbd7"]),
    "6341f8335ac6f0845f0b09c7e3d2848046cca207ecdb0e2177796a6b85902b33": Object.freeze(["80c7206e30ef902714a090e11d5e434b16fc6556a8339530672f32896f73c9e1"]),
    "c10c21ff0ba9b97f7d62a4d0ac6a10b409f98f3e729af69bca03f3001077939d": Object.freeze(["0bfb272497a3359b35431394ed56bca96bda4c03446782668c30a8a2018ef734"]),
    "e0ffde30c7f470ef100072825b511450063ad5b3f913a6427a5bca47c7c85168": Object.freeze(["9c21e1729e26e8469289c544e30de73034478c39bc2a58d4971076b860dc187f"]),
    "fbbb87a6dcca0b9c78afa7a543d40deceeb8c8cd42775856a7ecf2480a1d7a87": Object.freeze(["d41902f52fcaac00d9147d216ad63f9d450087cd8f40e4811ae17bb5f9b6e15d"])
  });
  const sameSource = (now, before) => Object.hasOwn(SOURCES, now) && SOURCES[now].includes(before);
  BL.contributorIdentities = { OWNERS, ownerOf, normalizeStats, INVITED, PLAYERS, CREDITED, invited, FORMER, formerOf, SOURCES, sameSource };
  // Verified with GitHub /user/185141343 on 2026-11-04. `handle` is the account's login now; only an authenticated
  // numeric ID matches. `legacyLogin` is the one before, whose local saves are this account's and nobody else's.
  const ACCOUNTS = Object.freeze([
    Object.freeze({ id: 185141343, handle: "Bitclank-Bill", legacyLogin: "bitcoin-bill" })
  ]);
  const accountForId = id => ACCOUNTS.find(row => row.id === id) || null;
  const accountForHandle = handle => {
    const name = String(handle).toLowerCase();
    return ACCOUNTS.find(row => row.handle.toLowerCase() === name || row.legacyLogin === name) || null;
  };
  BL.accountIdentities = { accountForId, accountForHandle };

})();
