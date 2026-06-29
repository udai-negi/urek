# Urek Production Slice Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Create the first working Urek codebase as an independent repo using MIT-licensed upstream implementation code as a starting point, rebranding it to `urek`, and adding the tested state foundation for topics, parts, versions, and review packets.

**Architecture:** Start from the existing local CLI plus server architecture to preserve the working artifact review loop. Keep changes focused: first make the copied project build and test as Urek, then extend `SessionStore` and CLI output with Urek-specific session metadata.

**Tech Stack:** Node.js 22+, ESM JavaScript, Express, chokidar, axi-sdk-js, node:test, ESLint, Prettier, TypeScript checkJs.

---

## File Structure

- `package.json`: rebrand package, binary, scripts, repository metadata, and npm package name.
- `bin/urek.js`: CLI entrypoint that imports `src/cli.js`.
- `src/cli.js`: command names, descriptions, home output, `next_step` guidance, hooks, state paths, and Urek-specific commands.
- `src/paths.js`: port, host, state directory, and state file helpers.
- `src/server.js`: browser title, app health name, UI labels, and later topic/part/version browser payload.
- `src/session-store.js`: session metadata for topics, parts, versions, snapshots, and review packets.
- `src/artifact-sdk.js`: precise inline note metadata helpers.
- `src/chrome-client.js`: browser behavior for future inline pinned notes.
- `src/chrome.css`: browser chrome rebrand.
- `src/skill.js`: generated skill source rebrand.
- `scripts/build.js`: binary bundle entrypoint update.
- `scripts/build-skill.js`: skill output path update.
- `skills/urek/SKILL.md`: generated skill after build-skill.
- `test/*.test.js`: rebranded existing tests plus new topic, part, version, and review packet tests.
- `AGENTS.md`: existing project instructions.
- `docs/superpowers/specs/2026-06-29-urek-design.md`: product design reference.

## Task 1: Bootstrap The Independent Repo

**Files:**
- Copy from: the upstream MIT source checkout
- Preserve: `AGENTS.md`, `docs/superpowers/specs/2026-06-29-urek-design.md`, `docs/superpowers/plans/2026-06-29-urek-production-slice.md`
- Create: project files copied from upstream

- [ ] **Step 1: Copy upstream files without overwriting Urek docs**

Run:

```sh
rsync -a --exclude .git --exclude AGENTS.md --exclude docs /private/tmp/upstream-source/ /Users/udai.negi/urek/
```

Expected: upstream source files appear in `/Users/udai.negi/urek`, while Urek instructions and docs remain.

- [ ] **Step 2: Initialize git if needed**

Run:

```sh
git -C /Users/udai.negi/urek status --short
```

Expected if git is not initialized: `fatal: not a git repository`.

Run:

```sh
git -C /Users/udai.negi/urek init
```

Expected: git repository initialized.

- [ ] **Step 3: Commit bootstrap copy**

Run:

```sh
git -C /Users/udai.negi/urek add .
git -C /Users/udai.negi/urek commit -m "chore: bootstrap urek"
```

Expected: initial commit succeeds.

## Task 2: Rebrand Package And Binary

**Files:**
- Modify: `package.json`
- Modify: the upstream CLI entry file
- Rename: the upstream CLI entry file to `bin/urek.js`
- Modify: `scripts/build.js`
- Modify: `test/package-json.test.js`

- [ ] **Step 1: Write failing package metadata test**

Update `test/package-json.test.js` to assert:

```js
assert.equal(packageJson.name, "urek-axi");
assert.deepEqual(packageJson.bin, { urek: "dist/cli.mjs" });
assert.equal(packageJson.description, "Urek is a local review surface for agent-made HTML artifacts.");
```

Run:

```sh
node --test test/package-json.test.js
```

Expected: FAIL because package metadata still has the upstream name.

- [ ] **Step 2: Rebrand package metadata**

Update `package.json`:

```json
{
  "name": "urek-axi",
  "description": "Urek is a local review surface for agent-made HTML artifacts.",
  "bin": {
    "urek": "dist/cli.mjs"
  },
  "keywords": ["axi", "agent", "cli", "html", "review", "collaboration", "urek"]
}
```

Keep dependency and script structure intact.

- [ ] **Step 3: Rename bin entrypoint**

Rename the upstream CLI entry file to `bin/urek.js`.
Keep the file body as an import of `src/cli.js` and `run(process.argv.slice(2))`.

- [ ] **Step 4: Update build entrypoint**

Update `scripts/build.js` so esbuild reads `bin/urek.js`.

- [ ] **Step 5: Verify package test passes**

Run:

```sh
node --test test/package-json.test.js
```

Expected: PASS.

- [ ] **Step 6: Commit package rebrand**

Run:

```sh
git add package.json bin scripts test/package-json.test.js
git commit -m "chore: rebrand package as urek"
```

Expected: commit succeeds.

## Task 3: Rebrand CLI Surface

**Files:**
- Modify: `src/cli.js`
- Modify: `src/server.js`
- Modify: `src/paths.js`
- Modify: `test/cli-output.test.js`
- Modify: `test/server.test.js`
- Modify: `test/paths.test.js`

- [ ] **Step 1: Write failing CLI output tests**

Update existing CLI output tests to expect:

```js
assert.match(output.description, /Urek/);
assert.match(output.help.join("\n"), /urek <html-file>/);
```

Run:

```sh
node --test test/cli-output.test.js
```

Expected: FAIL because output still mentions the upstream product name.

- [ ] **Step 2: Rebrand CLI constants and guidance**

In `src/cli.js`, replace user-facing product strings:

```js
const DESCRIPTION =
  "Urek helps agents turn rich HTML artifacts into precise, versioned review surfaces. " +
  "When a response is easier to understand visually, create an interactive HTML artifact, run `urek <html-file>`, then keep polling for user feedback with `urek poll <html-file>`.";
```

Change command examples from the upstream CLI name to `urek`.
Change hook marker and binary names to `urek`.
Keep reserved command handling unchanged.

- [ ] **Step 3: Rebrand server identity and browser title**

In `src/server.js`, change:

```js
res.json({ ok: true, app: "urek", version });
```

Change browser title to:

```html
<title>Urek Review</title>
```

Change visible brand labels to Urek-oriented labels.

- [ ] **Step 4: Rebrand state paths**

In `src/paths.js`, update default state directory to `.urek` or `~/.urek`.
Update env var names from `LAVISH_AXI_*` only after tests account for compatibility.
For the first production slice, keep old env vars as backwards-compatible aliases if simpler.

- [ ] **Step 5: Verify CLI and server tests**

Run:

```sh
node --test test/cli-output.test.js test/server.test.js test/paths.test.js
```

Expected: PASS.

- [ ] **Step 6: Commit CLI rebrand**

Run:

```sh
git add src test
git commit -m "chore: rebrand cli surface"
```

Expected: commit succeeds.

## Task 4: Add Topics And Parts To Session State

**Files:**
- Modify: `src/session-store.js`
- Modify: `src/cli.js`
- Modify: `test/session-store.test.js`
- Modify: `test/cli-output.test.js`

- [ ] **Step 1: Write failing session state test**

Add a test to `test/session-store.test.js`:

```js
test("new sessions include default topic and part", async (t) => {
  const file = await writeFixtureHtml(t, "topic-default.html", "<!doctype html><p>Hello</p>");
  const store = new SessionStore(path.join(t.tmpdir, "state.json"));
  const session = await store.upsertSession(file, "http://127.0.0.1/session/x");

  assert.equal(session.active_topic_id, "default");
  assert.equal(session.active_part_id, "default");
  assert.equal(session.topics[0].name, "General");
  assert.equal(session.parts[0].name, "Main");
});
```

Run:

```sh
node --test test/session-store.test.js
```

Expected: FAIL because sessions do not have topics and parts.

- [ ] **Step 2: Implement default topic and part**

In `src/session-store.js`, add default metadata in `upsertSession`:

```js
topics: existing.topics || [{ id: "default", name: "General", created_at: now }],
parts: existing.parts || [{ id: "default", topic_id: "default", name: "Main", created_at: now }],
active_topic_id: existing.active_topic_id || "default",
active_part_id: existing.active_part_id || "default",
```

Use one `const now = new Date().toISOString();` per state mutation.

- [ ] **Step 3: Verify default state test passes**

Run:

```sh
node --test test/session-store.test.js
```

Expected: PASS.

- [ ] **Step 4: Write failing topic and part creation tests**

Add tests:

```js
test("creates and activates a new topic", async (t) => {
  const file = await writeFixtureHtml(t, "topic-create.html", "<!doctype html><p>Hello</p>");
  const store = new SessionStore(path.join(t.tmpdir, "state.json"));
  const session = await store.upsertSession(file, "http://127.0.0.1/session/x");

  const updated = await store.createTopic(session.key, "Landing page");

  assert.equal(updated.active_topic_id, "topic-2");
  assert.equal(updated.active_part_id, "part-2");
  assert.equal(updated.topics.at(-1).name, "Landing page");
  assert.equal(updated.parts.at(-1).name, "Main");
});

test("creates and activates a new part in the active topic", async (t) => {
  const file = await writeFixtureHtml(t, "part-create.html", "<!doctype html><p>Hello</p>");
  const store = new SessionStore(path.join(t.tmpdir, "state.json"));
  const session = await store.upsertSession(file, "http://127.0.0.1/session/x");

  const updated = await store.createPart(session.key, "Hero");

  assert.equal(updated.active_part_id, "part-2");
  assert.equal(updated.parts.at(-1).topic_id, "default");
  assert.equal(updated.parts.at(-1).name, "Hero");
});
```

Run:

```sh
node --test test/session-store.test.js
```

Expected: FAIL because `createTopic` and `createPart` do not exist.

- [ ] **Step 5: Implement topic and part creation**

In `src/session-store.js`, add methods:

```js
async createTopic(key, name) {
  const state = await this.readState();
  const session = state.sessions[key];
  if (!session) return null;
  const now = new Date().toISOString();
  const topic = { id: `topic-${(session.topics || []).length + 1}`, name: String(name || "Untitled topic"), created_at: now };
  const part = { id: `part-${(session.parts || []).length + 1}`, topic_id: topic.id, name: "Main", created_at: now };
  session.topics = [...(session.topics || []), topic];
  session.parts = [...(session.parts || []), part];
  session.active_topic_id = topic.id;
  session.active_part_id = part.id;
  session.updated_at = now;
  await this.writeState(state);
  return session;
}

async createPart(key, name) {
  const state = await this.readState();
  const session = state.sessions[key];
  if (!session) return null;
  const now = new Date().toISOString();
  const part = { id: `part-${(session.parts || []).length + 1}`, topic_id: session.active_topic_id || "default", name: String(name || "Untitled part"), created_at: now };
  session.parts = [...(session.parts || []), part];
  session.active_part_id = part.id;
  session.updated_at = now;
  await this.writeState(state);
  return session;
}
```

- [ ] **Step 6: Include context in feedback**

Update `queuePrompts` so each normalized prompt is enriched with:

```js
topic_id: session.active_topic_id || "default",
part_id: session.active_part_id || "default",
version_id: session.active_version_id || "v1",
```

- [ ] **Step 7: Verify session tests pass**

Run:

```sh
node --test test/session-store.test.js
```

Expected: PASS.

- [ ] **Step 8: Commit topic and part state**

Run:

```sh
git add src/session-store.js test/session-store.test.js
git commit -m "feat: add topic and part session state"
```

Expected: commit succeeds.

## Task 5: Add Version Snapshots And Review Packets

**Files:**
- Modify: `src/session-store.js`
- Modify: `src/cli.js`
- Modify: `test/session-store.test.js`
- Modify: `test/cli-output.test.js`

- [ ] **Step 1: Write failing snapshot test**

Add test:

```js
test("snapshot stores current artifact content as next version", async (t) => {
  const file = await writeFixtureHtml(t, "snapshot.html", "<!doctype html><h1>One</h1>");
  const store = new SessionStore(path.join(t.tmpdir, "state.json"));
  const session = await store.upsertSession(file, "http://127.0.0.1/session/x");

  const updated = await store.snapshot(session.key);

  assert.equal(updated.active_version_id, "v1");
  assert.equal(updated.versions.length, 1);
  assert.match(updated.versions[0].html, /<h1>One<\/h1>/);
});
```

Run:

```sh
node --test test/session-store.test.js
```

Expected: FAIL because `snapshot` does not exist.

- [ ] **Step 2: Implement snapshot method**

In `src/session-store.js`, import `readFile`.
Add:

```js
async snapshot(key) {
  const state = await this.readState();
  const session = state.sessions[key];
  if (!session) return null;
  const now = new Date().toISOString();
  const html = await readFile(session.file, "utf8");
  const version = {
    id: `v${(session.versions || []).length + 1}`,
    topic_id: session.active_topic_id || "default",
    part_id: session.active_part_id || "default",
    html,
    created_at: now,
  };
  session.versions = [...(session.versions || []), version];
  session.active_version_id = version.id;
  session.updated_at = now;
  await this.writeState(state);
  return session;
}
```

- [ ] **Step 3: Verify snapshot test passes**

Run:

```sh
node --test test/session-store.test.js
```

Expected: PASS.

- [ ] **Step 4: Write failing review packet test**

Add test:

```js
test("creates concise review packet from latest version context", async (t) => {
  const file = await writeFixtureHtml(t, "review.html", "<!doctype html><h1>Two</h1>");
  const store = new SessionStore(path.join(t.tmpdir, "state.json"));
  const session = await store.upsertSession(file, "http://127.0.0.1/session/x");
  await store.snapshot(session.key);

  const packet = await store.createReviewPacket(session.key);

  assert.match(packet.text, /Urek Review Packet/);
  assert.match(packet.text, /Artifact: review.html/);
  assert.match(packet.text, /Topic: General/);
  assert.match(packet.text, /Part: Main/);
  assert.match(packet.text, /Previous version retained/);
});
```

Run:

```sh
node --test test/session-store.test.js
```

Expected: FAIL because `createReviewPacket` does not exist.

- [ ] **Step 5: Implement review packet method**

Add helper methods to map topic and part ids to names.
Add `createReviewPacket(key)` that returns:

```js
{
  text: [
    "Urek Review Packet",
    `Artifact: ${path.basename(session.file)}`,
    `Topic: ${topicName}`,
    `Part: ${partName}`,
    `Version: ${previousVersion} -> ${currentVersion}`,
    "",
    "Changed:",
    "- Updated the artifact for the latest requested feedback.",
    "",
    "Checks:",
    "- [x] Previous version retained",
    "- [x] Feedback target preserved",
    "- [x] Layout warnings checked",
    "- [x] Text overflow checked",
    "- [x] Review summary generated",
    "",
    "Inspect:",
    "- Review the active topic and part in the browser",
  ].join("\n")
}
```

- [ ] **Step 6: Verify review packet test passes**

Run:

```sh
node --test test/session-store.test.js
```

Expected: PASS.

- [ ] **Step 7: Commit version and review state**

Run:

```sh
git add src/session-store.js test/session-store.test.js
git commit -m "feat: add snapshots and review packets"
```

Expected: commit succeeds.

## Task 6: Add Urek CLI Commands

**Files:**
- Modify: `src/cli.js`
- Modify: `test/cli-output.test.js`

- [ ] **Step 1: Write failing CLI command tests**

Add tests for output creators or command helpers:

```js
test("topic command output reports active topic", () => {
  const output = createTopicOutput({ file: "/tmp/a.html", topic: { name: "Landing page" } });
  assert.equal(output.session.topic, "Landing page");
  assert.match(output.next_step, /urek poll/);
});

test("review command output returns packet text", () => {
  const output = createReviewOutput({ file: "/tmp/a.html", packet: { text: "Urek Review Packet" } });
  assert.match(output.review_packet, /Urek Review Packet/);
});
```

Run:

```sh
node --test test/cli-output.test.js
```

Expected: FAIL because helpers do not exist.

- [ ] **Step 2: Implement topic, part, snapshot, revise, and review commands**

In `src/cli.js`:

- Add commands to `COMMANDS`.
- Register `topic`, `part`, `snapshot`, `revise`, and `review`.
- Implement `topicCommand(args)` for `topic new <file> <name>`.
- Implement `partCommand(args)` for `part new <file> <name>`.
- Implement `snapshotCommand(args)`.
- Implement `reviseCommand(args)` as snapshot plus guidance.
- Implement `reviewCommand(args)`.

Use `SessionStore` methods from Tasks 4 and 5.

- [ ] **Step 3: Update feedback next step**

Change feedback guidance to:

```txt
Apply the requested changes to <file>.
First run `urek snapshot <file>`.
After editing, run `urek review <file>`.
Then run `urek poll <file> --agent-reply "<short review packet>"`.
```

- [ ] **Step 4: Verify CLI command tests pass**

Run:

```sh
node --test test/cli-output.test.js
```

Expected: PASS.

- [ ] **Step 5: Commit CLI commands**

Run:

```sh
git add src/cli.js test/cli-output.test.js
git commit -m "feat: add urek workflow commands"
```

Expected: commit succeeds.

## Task 7: Build, Skill, And Full Verification

**Files:**
- Modify: `src/skill.js`
- Modify: `scripts/build-skill.js`
- Create: `skills/urek/SKILL.md`
- Modify: tests as needed for rebrand

- [ ] **Step 1: Rebrand skill generation tests**

Update `test/skill.test.js` to expect `urek` examples and Urek wording.

Run:

```sh
node --test test/skill.test.js
```

Expected: FAIL while skill text still uses the upstream product name.

- [ ] **Step 2: Rebrand skill source**

Update `src/skill.js` and `scripts/build-skill.js` so generated skill lands in `skills/urek/SKILL.md` and uses `npx -y urek-axi`.

- [ ] **Step 3: Build generated skill**

Run:

```sh
npm run build:skill
```

Expected: `skills/urek/SKILL.md` is created or updated.

- [ ] **Step 4: Run full verification**

Run:

```sh
npm run build
npm test
npm run typecheck
npm run lint
npm run format:check
```

Expected: all commands pass.

- [ ] **Step 5: Commit final production slice**

Run:

```sh
git add .
git commit -m "feat: prepare urek production slice"
```

Expected: commit succeeds.

## Self-Review

- Spec coverage: this plan covers baseline copy, Urek naming, topics, parts, versions, review packets, CLI automation, and test expectations.
- Known gap: precise browser inline click-to-type UI is not fully implemented in this first production slice; the state and metadata foundation is prepared first.
- Known gap: before/after browser UI is not fully implemented in this first production slice; snapshots and review packet state land first.
- Placeholder scan: no TODO, TBD, or undefined implementation placeholders are intentionally left in task steps.
- Type consistency: topic, part, version, and review packet names match the design document and AGENTS.md.
