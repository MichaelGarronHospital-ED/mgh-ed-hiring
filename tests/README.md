# Firestore security-rule tests

Tests for [`../firestore.rules`](../firestore.rules). They run against the local
Firestore **emulator** — no real Firebase project, no real data, no credentials,
nothing to clean up afterwards.

Several files here are not rules tests and need no emulator: `members`, `questions`,
`history`, `backup` and `versions` cover the pure modules added in Oct 2026 (member and
question ids, change-history texts and undo, the backup file format, and the `?v=` import
check), and `store.snapshot` / `store.questions` drive `FirestoreStore` against a stub (the
backup never contains an entry that exists only in this browser's echo; the questions arrive
through the meta listener the ED page already has).

`close-scope.test.mjs` pins what a close may delete (`CLEAR_COLLECTIONS`, never meta, public or the archive) and drives a whole close through the real `rounds.js` and `FirestoreStore` on `helpers/memfirestore.mjs` (a small in-memory stand-in for the Firestore functions), recording every delete.

Two older files here are not rules tests either. `panels.share.test.mjs` covers the pure
scheduler: that nobody is left off every panel when a seat exists for them
(`shareOut`), that the repair never breaks a panel, and that an applicant with no
interview is given the right one of the three reasons. It needs no emulator.
Whole-round behaviour — the applicant flow, time edits, manual panels — is
simulated through the real UI in [`../sim/`](../sim/).

`store.own-screening.test.mjs` drives
`FirestoreStore` against a stub Firestore and asserts that a signed-in reviewer
subscribes to their **own** screening documents and never requests a
colleague's. It is the client half of the `get`-yes/`list`-no split in the
rules, so it lives with them; it needs no emulator and runs in milliseconds.

**The tool itself still has no build step and no dependencies.** Everything here
is dev-only and never shipped: `node_modules/` is gitignored, and GitHub Pages
serves the static files regardless of what lives in this folder.

## Run it

Needs Node 20+ (Firebase 12 and firebase-tools 15; GitHub uses 22) and Java, which the
Firestore emulator requires.

```bash
cd tests
npm install
npm test
```

`npm test` starts the emulator, runs the suite against it, and shuts it down.

GitHub Actions runs this and `../sim` on every push and pull request
(`../.github/workflows/tests.yml`).

**Tool versions (R13, Oct 19 2026).** `@firebase/rules-unit-testing` 5 (it needs `firebase` 12),
`firebase` 12.19.0 and `firebase-tools` 15.34.0. `package.json` also has npm `overrides` for
packages those still pull in at versions with known security issues, so `npm audit` is clean:
`@grpc/grpc-js` 1.14 (Firestore's Node build asks for 1.9; this is what GitHub's automatic
security fix could not do), and inside firebase-tools `chokidar` 4 (3 needs `braces`, which has
no fixed version; the emulator only watches one rules file), `uuid` 11 for `gaxios` and
`@opentelemetry/core` 2 for `@google-cloud/pubsub` (it only uses `W3CTraceContextPropagator`).
Drop an override once `npm ls <name>` shows the parent asks for a fixed version itself.
Dependabot (`../.github/dependabot.yml`) proposes updates once a month, one pull request here.

**Last run: Dec 13 2026 (repo hygiene: .nojekyll, pinned Firebase tool, no personal mail address): 349 tests, 348 pass, 1 todo** (the Claude settings check, until Alvin applies the settings change; R15, "Leave page?" and offline backups: 344; R14, Log out: 333; R13, new tool versions: 325). On Oct 16 2026 (rules v2): 190 tests, 190 pass. The 109 from before v2 run
unchanged, which is the proof the page that was live before v2 still works;
[`rules-v2.test.mjs`](rules-v2.test.mjs) adds 81 for stages, the round close, the
applicant reply and notices, change history, the close-round archive and its lease
(including the design review's probes: how a close starts, expired and malformed stored
claims, takeover at 4 versus 6 minutes by the server clock, and the "sleeping laptop"
writes). It ends with a load-bearing check that loads a copy of the rules with
`stageOpen()` forced to `true` into its own project and shows the refused writes then
go through. The lease guards were also checked by hand on Oct 16 2026: removing the
fresh-claim check, the expiry check, the owner check or the lease call each fails 3 to
12 of the v2 tests. On a bare Debian devcontainer the
toolchain is one line:

```bash
sudo apt-get install -y --no-install-recommends nodejs npm default-jre-headless
```

## What it asserts

Each group maps to a promise the tool makes to a real person:

| Group | Guarantee |
|---|---|
| The ranking stays private to the admin | Reviewers can submit scores but cannot read anyone's — including their own collection. This is the anti-bias guarantee in DESIGN.md. |
| Screening: reviewers get their own back, the collation stays admin-only | A reviewer can `get` a screening document by id (that is what makes their own flags and ratings follow them to a new device) but cannot `list` the collection, so nobody but Admin can sweep up everyone's. Also asserts that scores are **not** loosened the same way. |
| An applicant cannot reach any committee data | No roster, no other applicants, no scores, no interviewer availability, no setup. |
| An applicant can do their own scheduling | Reads the PII-free time list, writes their own availability — and *cannot read it back*. |
| Only a real availability map can be saved (`applicant-availability.test.mjs`) | An availability document may hold only `slots`, each value in person / Zoom / either, at most 200 times. The `{}` name-check probe still passes. |
| Only the admin can change setup | Roster, chair and times drive panel building; reviewers must not rewrite them. |
| Reviewers can do their own job | Guards against over-tightening: every write a reviewer makes in the app (flag, un-flag, rate, clear a rating, score, clear a score, notes, tick and untick a time) must keep working. |
| The ED password can save but never delete | Every ED physician holds it, so it cannot delete a document anywhere and cannot add, rename or remove a candidate. Admin still can. |
| Accounts the rules do not know | Signed-out, Anonymous sign-in (no email in the token), and any other valid Firebase account all get nothing, including from collections the rules never mention. |

The role emails in the test file must match `AUTH` in [`../js/config.js`](../js/config.js)
and the constants in the rules. Renaming an account in one place and not the
other makes these fail — deliberately.

## The "KNOWN LIMITATIONS" group

That last group asserts things that are currently **true but not ideal**:

- One applicant can overwrite another's availability by typing their surname.
- Reviewers share one account, so the rules cannot tell reviewer A from B — one
  can overwrite another's score, and (since Sept 21 2026) one could `get`
  another's screening document from a console. Both are the same root cause.

Both are documented under "Honest limits" in the rules file. They are pinned
here so a change is *deliberate*: if one of these tests ever fails, someone
implemented per-person identity. That's an improvement — update `DESIGN.md` and
delete the test rather than making it pass again.

## Scope

These test **the rules only** — the server-side guarantees. They say nothing
about the UI. A rule can be perfectly locked down while the app still shows the
wrong thing (the committee roster bug in Sept 2026 was exactly that: a pure
client-side fallback, invisible to any rules test). The manual click-through
still matters for anything a person sees.

## Why `firebase.json` has no rules path

`"firestore": {}` is deliberate. `firebase-tools` rejects any path that points
outside the config file's own directory — `"rules": "../firestore.rules"` fails
with *"../firestore.rules is outside of project directory"*.

It isn't needed. [`firestore.rules.test.mjs`](firestore.rules.test.mjs) reads
`../firestore.rules` itself and passes it to `initializeTestEnvironment`, which
loads it into the running emulator, replacing whatever it started with. So the
real rules file is still exactly what's under test — `firebase.json` only has to
get a Firestore emulator listening.

**The emulator will warn that it found no rules file and defaulted to allowing
everything.** That's expected, and it is not what the tests run against. If you
want proof rather than reassurance, break something in `../firestore.rules` —
change `isAdmin()` to `true` — and watch the suite fail.

That check has been done, and re-done on Sept 21 2026: with `isAdmin()` forced
to `true`, **20 of the 39 fail**, including every anti-bias guarantee
(reviewers reading scores or listing screening, applicants reading the roster).
Narrower breaks are covered too — loosening `list` on `interviews_screening` to
the committee, or tightening its `get` back to admin, each fails exactly one
test. So the suite is testing the real file.

## Expected noise

- **"You are not currently authenticated"** — ignore it. These tests never touch
  a real project, so `firebase login` is not needed.
- **`npm audit` vulnerabilities** — they come from the `firebase-tools`
  dependency tree. This package never ships, never runs in a browser, and never
  handles untrusted input; `npm audit fix --force` is more likely to break the
  emulator than to help. Leave it.

## If the emulator won't start

- **"Cannot start the Firestore emulator without firestore config"** — you're not
  in this directory. `cd tests` first.
- **Port 8080 in use** — change it in both `firebase.json` and the `port` in
  `firestore.rules.test.mjs`; they must match.
- **Java missing** — the Firestore emulator needs it. `java -version` to check,
  `brew install --cask temurin` to install.
- **Install fails on a pinned version** — the versions in `package.json` are a
  starting point, not a requirement. `npm install @firebase/rules-unit-testing@latest
  firebase@latest firebase-tools@latest --save-dev` is fine.
