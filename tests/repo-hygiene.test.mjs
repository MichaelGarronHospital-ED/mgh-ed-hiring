// Nothing generated is ever tracked: the sim's site copies (sim/site,
// sim/site-emulator, sim/site-latency) are builds, and anything tracked here is
// published by GitHub Pages under /mgh-ed-hiring/ (review).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
let tracked = null;
try { tracked = execSync("git ls-files", { cwd: root, encoding: "utf8" }).split("\n").filter(Boolean); } catch { /* not a git checkout */ }

test("no generated sim site, log or debug file is tracked", { skip: tracked === null && "not a git checkout" }, () => {
  const bad = tracked.filter((f) => /^sim\/site[^/]*\//.test(f) || /(^|\/)firestore-debug\.log$|\.log$/.test(f) || /(^|\/)node_modules\//.test(f));
  assert.deepEqual(bad, []);
});

// How the repo is published (break-it, Dec 2026):
// - GitHub Pages copies the files as they are (`.nojekyll`), so no Markdown note becomes
//   a web page and no text in a note can stop a deploy.
// - The rules are published with the Firebase tool pinned by tests/package-lock.json,
//   never with whatever `npx` downloads that day.
// - The docs warn against renaming the org or the old personal account, not only the repo.
// - No personal mail address in the docs of this public repo.

const read = (name) => readFileSync(root + name, "utf8");
const DOCS = ["CLAUDE.md", "README.md", "DESIGN.md", "tests/README.md", "scripts/README.md", "sim/README.md"];

test(".nojekyll is committed and documented", () => {
  assert.ok(existsSync(root + ".nojekyll"), ".nojekyll is missing");
  if (tracked !== null) assert.ok(tracked.includes(".nojekyll"), ".nojekyll is not committed");
  assert.match(read("CLAUDE.md"), /\.nojekyll/);
  assert.match(read("README.md"), /\.nojekyll/);
});

test("the docs publish rules with the pinned Firebase tool, never npx", () => {
  for (const name of DOCS) {
    assert.doesNotMatch(read(name), /npx\s+firebase/, name);
  }
  for (const name of ["CLAUDE.md", "README.md"]) {
    assert.ok(read(name).includes("./tests/node_modules/.bin/firebase deploy --only firestore:rules"), name);
  }
  assert.ok(read("README.md").includes("./tests/node_modules/.bin/firebase login"));
  const lock = JSON.parse(read("tests/package-lock.json"));
  assert.match(lock.packages["node_modules/firebase-tools"].version, /^\d+\.\d+\.\d+$/);
});

test("the docs warn against renaming the org or DrAlvinYang", () => {
  for (const name of ["CLAUDE.md", "README.md"]) {
    const text = read(name).split(/\s+/).join(" ");
    assert.match(text, /[Nn]ever rename[^.]*\bthe org\b/, name);
    assert.match(text, /[Nn]ever rename[^.]*DrAlvinYang/, name);
    assert.match(text, /placeholder/, name);
  }
});

test("no personal mail address in tracked docs", { skip: tracked === null && "not a git checkout" }, () => {
  const bad = tracked
    .filter((f) => /\.(md|html|txt)$/i.test(f) && !f.startsWith("sim/fixtures/"))
    .filter((f) => /@(gmail|hotmail|yahoo|outlook|icloud|me)\.com\b/i.test(read(f)));
  assert.deepEqual(bad, []);
});

// Alvin applies the change to .claude/settings.json himself (it changes Claude's own
// permissions). Until then this is a todo, which does not fail the run; once he has,
// remove the `todo` option so it guards the file.
test("the committed Claude settings do not let every command run unasked",
  { todo: "Alvin applies the proposed .claude/settings.json" }, () => {
  const perms = JSON.parse(read(".claude/settings.json")).permissions;
  const allow = perms.allow || [];
  assert.ok(!allow.includes("Bash") && !allow.includes("Bash(*)"), "allow has every command");
  const guarded = [...(perms.ask || []), ...(perms.deny || [])];
  assert.ok(guarded.some((r) => r.includes("git push")), "git push is not guarded");
  assert.ok(guarded.some((r) => r.includes("firebase") && r.includes("deploy")), "firebase deploy is not guarded");
});
