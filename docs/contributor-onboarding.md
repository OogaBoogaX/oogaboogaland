# Contributor onboarding

Who is a contributor is written for people in [CONTRIBUTING.md](../CONTRIBUTING.md#who-is-a-contributor).
Oogatron's raw org-wide `/v2/stats` snapshot is the source for commits; what it cannot
see is in three short lists in `src/js/contributor-identities.js`: `PLAYERS` and `INVITED`,
who have an Ooga and have not contributed, and `CREDITED`, who contributed without a
commit. After each merge into `rock`, `scripts/contributor-players.mjs` asks GitHub for
the issues merged pull requests closed in the last week and for recent commits by anyone
on the first two lists, and updates them. OBL does not otherwise crawl repositories, or infer GitHub logins from commit author names,
display names, or email addresses. The raw snapshot and the baked jumbotron
payload both carry `first_seen_at`; the roster's stats strips show it as each
contributor's first contribution, but the bake is never an onboarding source.
Automatic files and temporary contributor status require an integer
`counts.commits >= 1` or a line in `CREDITED`. An issue qualifies once a merged pull
request closes it, whoever wrote the fix; comments, reviews, other issues and PRs not
merged do not.
This threshold does not remove or rewrite existing custom profiles.

## Files after an OBL merge

The Pages workflow checks pushes to `rock` against GitHub's associated PR metadata.
`scripts/sync-characters.mjs --merge` reconciles only a merged PR targeting
`rock` whose merge commit matches that push. Direct pushes, manual page builds
and merges in other repositories do not create character files.

The reconciliation first validates new/changed character identities and adds any
unambiguous missing `github` mapping. It then loads the merged character registry
and compares both `handle` and `github`, ignoring case, with Oogatron's eligible
logins. New contributors publish custom designs from their own repositories.
Only maintainers edit hosted designs [here](character-bundles.md). Existing custom looks, voices, aliases and dates are preserved.
An untouched generated profile whose handle is a confirmed contribution alias is
retired only when its canonical owner already has a character. The artifact job
revalidates its exact source before committing that removal; customized profiles
are preserved. This removes Harry's duplicate without recreating it on later merges.
Missing contributors get `src/characters/<lowercase-login>.js` with only their
handle and Oogatron's first/last contribution times. Their appearance hashes from
the same handle at build time and during a temporary session. The bundle marks
a generated default only when its entire file matches the output of
`scripts/character-default.mjs`. A custom file or published bake owns its
appearance. The catalog keeps the marker only for unchanged source.

Both sculpted builds keep the owner’s LifeHash across changes of build,
height, pose and clothing. The browser maps all 32 by 32 cells onto the
front and back of a translucent stone. Its seed uses the existing lowercase
GitHub owner login in a provider-specific namespace, independent of the
display name, activity and sign-in time. No new account data is collected.
A GitHub login rename can change the stone. It is decorative and never
used for identifying or authorizing an account.

The page build job remains read-only with checkout credentials disabled. It builds
with the new files and uploads the page separately from reconciliation data.
Only fingerprints cross the character handoff. The writer in `site-artifact.yml`
rechecks merged identity mappings and registered owners, reproduces new
defaults by handle using current Oogatron dates, and matches retirements
against exact local generator output. New activity while queued is safe. If the inputs no longer match, rebuild from the newer state.
A read-only job tests the generated commit before the writer publishes the page. Its bot commit does not recursively reconcile.
A concurrent branch change can make that push fail safely; rerun the failed
workflow after reviewing the newer branch, rather than force-pushing an artifact.

No network fetch occurs during an ordinary `npm run build`. For a manual,
reproducible reconciliation, `node scripts/sync-characters.mjs <raw-stats.json>`
uses a saved snapshot. This is a maintainer command, not the normal merge trigger.
The cast is capped at `MAX_CHARACTERS`. When space runs out, the oldest missing
contributors get the available places. Others can still play when signed in.

## Filtering

`worker/src/contributor-policy.js` is shared by the generator and Worker lookup.
After applying the confirmed attributions below, it rejects remaining unresolved
`email:…` identities, invalid login syntax, bot flags or
non-User account types when supplied, invalid/future dates, and snapshots older
than a day. It deduplicates casing and preserves the earliest first contribution
and latest last contribution. The exact exclusion list includes the AI author
aliases currently present in Oogatron (`claude` and `codex`) and known automation
names (including GitHub’s regular User account for Cursor Agent). Known automated
accounts do not get a roster entry or an Ooga through open joining. It does not guess from substrings such as `bot` in a human's name.

Oogatron currently does not supply a verified account type for every contributor.
Consequently this cannot detect every automated account using a normal GitHub
user profile. Maintain the exact exclusions when new automation identities are
found; ideally Oogatron should expose verified account IDs/types and identity
provenance. Human contributors using AI tools remain eligible.

## Confirmed contribution attribution

`src/js/contributor-identities.js` holds the explicit attribution table shared by
the page, snapshot bake, merge generator and Worker. The maintainer confirmed
`email:bdb4923572c8ac13` and `email:56537ddd43347582` as `MrHodlX`.
The maintainer also confirmed `Harry` as the same person as `hotpixelgroup`;
that account's contribution credits map to `hotpixelgroup`.
Their counts, weekly history and first/last activity roll into that login, and
their recent-event labels and leaderboard entries use it too. OBL's Oogatron user
filter shows only the attributed owner; existing alias selections resolve to that
owner. Source logins remain in `attributed_logins` for auditing.

Normalization is idempotent and leaves org/repository event totals unchanged.
It does not remove events or modify the upstream Oogatron database. Shared labels
such as `claude` and `codex` remain separate until event-level evidence identifies
their owners; a display name alone never creates an attribution. Credits do not
create OAuth aliases or grant an alias permission to drive the owner's character.
Changes to the attribution table or identity-check policy require an OBL maintainer
with Maintain/Admin permission and a pinned operator identity, enforced by the trusted-base PR check.

## Identity ownership and aliases

`handle` is the owner's GitHub login, in the file's name too, and `display` is the
name shown, which may be anything and may match another's. `github` is no longer
needed. Where a file gives it, it must be the same login regardless of case.
The only exception in `checkHandle` is a confirmed former handle for a renamed account. When an owner renames their
GitHub account, a maintainer renames the Ooga with it
([account-rename-operator-path.md](account-rename-operator-path.md)).

The **Character identity ownership** check runs on every PR targeting `rock`,
using the checker from the trusted base SHA. It fetches PR character sources as
text, parses literal declarations, and never executes PR JavaScript. The check:

- Warns when a filename or character handle is an alias for a different login.
- For a single new profile by an ordinary contributor, adds their PR-author
  GitHub login as `github` during merge reconciliation if it was omitted and the
  name differs. The PR warning explains the correction before merge.
- Rejects a new explicit owner other than the PR author, or transferring an
  existing character from another owner. Deleting another owner's character is
  also rejected. Appearance edits require the same owner or maintainer authority.
- Checks both old and new identities on renames, and rejects duplicate handles
  and owner aliases across files, ignoring case.
- Allows cross-owner administration only when GitHub reports the PR author's
  repository role as `maintain` or permission as `admin`. Write access or past
  contributions alone do not grant this exception. A maintainer creating a
  profile with no `github` keeps the declared handle as its owner.
- Rejects ambiguous multi-file submissions by ordinary contributors unless owners are explicit.
  There is no blanket bot/pipeline exception; a future non-GitHub pipeline needs
  a separately designed trusted authorization path.

Identity fields must be literal strings in one `BL.characters.add({ ... })`
object. Duplicate fields, computed identity keys, spreads and getters are refused.
This is an identity guard, not a general JavaScript security scanner: code changes
still require review, especially changes to the registry, auth or policy itself.

Keep [all three character checks](character-bundles.md#operators-and-repository-configuration)
required on `rock`. Passing the identity check alone does not grant permission
to publish a custom design in this repository.

## Signing in before the next merge

GitHub OAuth supplies the account. The Worker first looks for a cast owner,
then a verified contributor. With [open joining](open-joining.md), an eligible
newcomer can also sign in and play with an Ooga named for their lower-case
login. That alone grants no contributor credit. Another character's reserved
identity cannot be claimed. When joining is closed, the contributor or cast
check must pass.

Live lookups coalesce and cache for one minute per Worker isolate, run only on
requests, time out after four seconds, and cannot grant contributor status on failure. No
background polling, new secret or D1 migration is needed for sign-in. The
separate [character intake](character-bundles.md) uses
a repository-scoped GitHub App to check standalone submissions.

Before building the first scene, the browser waits for the bounded account lookup
(at most six seconds) and can register one temporary default character matching
the signed-in login. Existing characters and aliases win. The hub's existing
ownership flow selects it. The room accepts that default body only for its verified
owner, persists eligibility in its socket attachment, and refuses arbitrary body
names. Client-supplied identity headers are stripped before the Worker sets them.

The temporary character is excluded from shared NPC frames, so the bundled crew's
signature stays identical across visitors. Other players see the driven character
through the existing remote-player pool. When a contributor gets a generated
file, the next deployment brings it into the cast with the same deterministic
appearance. Personal designs continue to come from the player's repository.

Staging and production deployments are manual. A newly recorded contributor
may need to reload after Oogatron's next refresh. An outage does not prevent
a cast owner or an eligible player under open joining from signing in.
An accepted room socket keeps its verified contributor flag while connected.
Reconnecting checks eligibility again.

## Validation

The Worker suite includes filtering, cache/outage behavior, alias deduplication,
declarative identity parsing, author authorization, runtime roster registration
and room ownership checks. Repository testing defaults to `wait`: build and
syntax checks only until the maintainer requests the suite. Play-test a new
eligible login alongside an existing signed-in visitor, scene return trips,
sign-out, a reconnect and the first larger generated roster before rollout.
