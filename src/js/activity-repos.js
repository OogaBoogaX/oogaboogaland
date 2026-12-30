// Repository identities shared by the activity board, contributor routing and snapshot bake.
(() => {
  "use strict";
  const scope = typeof window === "undefined" ? globalThis : window;
  const BL = scope.BL = scope.BL || {};
  const FOUNDRY = "oogaboogax/lightningfoundry";
  const foundryName = /^lightning[-_]?(?:factory|foundry)$/;
  const nameOf = (name) => {
    const key = String(name).toLowerCase();
    return foundryName.test(key) ? "lightningfoundry" : key;
  };
  const keyOf = (repo) => {
    if (typeof repo !== "string") return null;
    const key = repo.toLowerCase();
    if (key === "w-s-bitcoin/entropylab") return "oogaboogax/entropylab";
    if (/^(?:oogaboogax|drneski)\/lightning[-_]?(?:factory|foundry)$/.test(key)) return FOUNDRY;
    return /^oogaboogax\/[a-z0-9_.-]{1,100}$/.test(key) ? key : null;
  };
  const COUNTS = ["commits", "prs", "reviews", "issues", "comments", "merges"];
  const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
  const countOf = (value) => Number.isFinite(value) ? value : 0;
  const latest = (a, b) => typeof b === "string" && Number.isFinite(Date.parse(b))
    && (!a || !Number.isFinite(Date.parse(a)) || Date.parse(b) > Date.parse(a)) ? b : a;
  const addCounts = (into, from) => {
    for (const type of COUNTS) into[type] = (into[type] || 0) + countOf(from && from[type]);
  };
  const activityAt = (value, at) => {
    const stamp = typeof value === "string" && ISO_TIME.test(value) ? Date.parse(value) : NaN;
    return Number.isFinite(stamp) && stamp > 0 && stamp <= at ? stamp : 0;
  };
  // Group repository identities only. Stats omit event IDs, so aliases cannot
  // safely deduplicate historical credits here: preserve every supplied count
  // and recent row, including multiple events sharing an author and timestamp.
  const normalizeStats = (input, at = Date.now()) => {
    input = BL.contributorIdentities.normalizeStats(input, at);
    if (!input || input.meta?.schema_version !== 3 || !Array.isArray(input.repos)) return input;
    const groups = new Map(), names = new Map();
    for (const repo of input.repos) {
      const name = nameOf(repo.name);
      names.set(repo.name, name);
      let group = groups.get(name);
      if (!group) { group = []; groups.set(name, group); }
      group.push(repo);
    }
    const repos = []; let reposChanged = false;
    for (const [name, group] of groups) {
      if (group.length === 1) {
        const repo = group[0];
        if (repo.name === name) repos.push(repo);
        else { repos.push({ ...repo, name }); reposChanged = true; }
        continue;
      }
      reposChanged = true;
      const totals = {}, weeks = new Map(), contributors = new Map(), identities = new Set();
      const boards = Object.fromEntries(COUNTS.map(type => [type, new Map()]));
      let lastActivity = null, reportedContributors = 0;
      for (const repo of group) {
        addCounts(totals, repo.totals);
        reportedContributors = Math.max(reportedContributors, countOf(repo.totals?.contributors));
        lastActivity = latest(lastActivity, repo.last_activity_at);
        for (const row of Array.isArray(repo.weekly) ? repo.weekly : []) {
          const key = String(row.week);
          let week = weeks.get(key);
          if (!week) { week = { week: key }; weeks.set(key, week); }
          addCounts(week, row);
        }
        for (const type of COUNTS) for (const row of Array.isArray(repo.leaderboards?.[type]) ? repo.leaderboards[type] : []) {
          const key = String(row.login).toLowerCase(), board = boards[type];
          let entry = board.get(key);
          if (!entry) { entry = { ...row, login: String(row.login), count: 0 }; board.set(key, entry); }
          entry.count += countOf(row.count);
          identities.add(key);
        }
        for (const row of Array.isArray(repo.contributors) ? repo.contributors : []) {
          const key = String(row.login).toLowerCase(), entry = contributors.get(key);
          if (entry) {
            // Invalid or future alias rows must not hide an accepted activity
            // timestamp when the normalized snapshot later reaches the roster.
            if (activityAt(row.last_seen_at, at) > activityAt(entry.last_seen_at, at)) entry.last_seen_at = row.last_seen_at;
          } else contributors.set(key, { ...row });
          identities.add(key);
        }
      }
      // Older schema-3 rows may omit contributor membership. Leaderboard
      // identities still count, and an unknown reported population stays intact.
      totals.contributors = Math.max(identities.size, reportedContributors);
      repos.push({ ...group[0], name, totals, last_activity_at: lastActivity,
        weekly: [...weeks.values()].sort((a, b) => a.week.localeCompare(b.week)),
        leaderboards: Object.fromEntries(COUNTS.map(type => [type, [...boards[type].values()]
          .sort((a, b) => b.count - a.count || a.login.localeCompare(b.login))])),
        contributors: [...contributors.values()] });
    }
    // Preserve unchanged rows; normalization copies only identities that actually change.
    // A feed repeats a handful of repository names across hundreds of recent contributions.
    let recent = input.recent;
    if (Array.isArray(recent)) for (let i = 0; i < input.recent.length; i++) {
      if (!(i in input.recent)) continue;
      const row = input.recent[i];
      let name = names.get(row.repo);
      if (name === undefined) { name = nameOf(row.repo); names.set(row.repo, name); }
      if (name === row.repo) continue;
      if (recent === input.recent) recent = recent.slice();
      recent[i] = { ...row, repo: name };
    }
    return reposChanged || recent !== input.recent ? { ...input, repos: reposChanged ? repos : input.repos, recent } : input;
  };
  // Only the activity readers use these groups. Never add fork owners to
  // repos[].contributors (membership and counts), even in a baked snapshot.
  const forkRepos = (snapshot) => {
    const groups = [];
    if (Array.isArray(snapshot.obl_fork_activity)) groups.push({ name: "oogaboogaland", contributors: snapshot.obl_fork_activity });
    if (Array.isArray(snapshot.repo_fork_activity)) {
      const byName = new Map();
      for (const row of snapshot.repo_fork_activity) {
        if (typeof row?.repo !== "string" || !keyOf(`oogaboogax/${row.repo}`)) continue;
        const name = nameOf(row.repo);
        if (name === "oogaboogaland") continue;
        let contributors = byName.get(name);
        if (!contributors) {
          contributors = [];
          byName.set(name, contributors);
          groups.push({ name, contributors });
        }
        contributors.push(row);
      }
    }
    return groups;
  };
  BL.activityRepos = { FOUNDRY, nameOf, keyOf, normalizeStats, forkRepos };
})();
