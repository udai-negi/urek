import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

import { publicContext, SessionStore } from "../src/session-store.js";

async function createStoreWithArtifact(prefix, filename, html = "<!doctype html><p>Hello</p>") {
  const dir = await mkdtemp(path.join(tmpdir(), prefix));
  const stateFile = path.join(dir, "state.json");
  const artifact = path.join(dir, filename);
  await writeFile(artifact, html);
  const store = new SessionStore(stateFile);
  const session = await store.upsertSession(artifact, "http://localhost:4387/session/test");
  return { dir, store, session, artifact };
}

function feedbackResult(result) {
  assert.equal(result.status, "feedback");
  return /** @type {{ status: string, dom_snapshot: string, prompts: any[], layout_warnings?: any[] }} */ (result);
}

test("new sessions include a default topic, part, and version context", async () => {
  const { dir, session } = await createStoreWithArtifact("urek-store-", "topic-default.html");
  try {
    assert.equal(session.active_topic_id, "default");
    assert.equal(session.active_part_id, "default");
    assert.equal(session.active_version_id, "v0");
    assert.deepEqual(session.topics, [{ id: "default", name: "General", created_at: session.topics[0].created_at }]);
    assert.deepEqual(session.parts, [
      { id: "default", topic_id: "default", name: "Main", created_at: session.parts[0].created_at },
    ]);
    assert.deepEqual(session.versions, []);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("creates and activates a new topic with a default part", async () => {
  const { dir, store, session } = await createStoreWithArtifact("urek-store-", "topic-create.html");
  try {
    const updated = await store.createTopic(session.key, "Landing page");

    assert.equal(updated.active_topic_id, "topic-2");
    assert.equal(updated.active_part_id, "part-2");
    assert.equal(updated.topics.at(-1).name, "Landing page");
    assert.deepEqual(updated.parts.at(-1), {
      id: "part-2",
      topic_id: "topic-2",
      name: "Main",
      created_at: updated.parts.at(-1).created_at,
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("creates and activates a new part in the active topic", async () => {
  const { dir, store, session } = await createStoreWithArtifact("urek-store-", "part-create.html");
  try {
    const updated = await store.createPart(session.key, "Hero");

    assert.equal(updated.active_topic_id, "default");
    assert.equal(updated.active_part_id, "part-2");
    assert.deepEqual(updated.parts.at(-1), {
      id: "part-2",
      topic_id: "default",
      name: "Hero",
      created_at: updated.parts.at(-1).created_at,
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("queued prompts include active topic, part, and version context", async () => {
  const { dir, store, session } = await createStoreWithArtifact("urek-store-", "feedback-context.html");
  try {
    await store.createPart(session.key, "Hero");
    await store.snapshot(session.key);
    await store.queuePrompts(session.key, {
      prompts: [{ uid: "1", prompt: "Move this up", selector: "h1", tag: "h1", text: "Hello" }],
    });

    const first = feedbackResult(await store.takeFeedback(session.key));
    assert.equal(first.prompts[0].topic_id, "default");
    assert.equal(first.prompts[0].part_id, "part-2");
    assert.equal(first.prompts[0].version_id, "v1");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("snapshot stores current artifact content as the next version", async () => {
  const { dir, store, session } = await createStoreWithArtifact(
    "urek-store-",
    "snapshot.html",
    "<!doctype html><h1>One</h1>",
  );
  try {
    const updated = await store.snapshot(session.key);

    assert.equal(updated.active_version_id, "v1");
    assert.equal(updated.versions.length, 1);
    assert.match(updated.versions[0].html, /<h1>One<\/h1>/);
    assert.equal(updated.versions[0].topic_id, "default");
    assert.equal(updated.versions[0].part_id, "default");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("creates a concise review packet from latest version context", async () => {
  const { dir, store, session } = await createStoreWithArtifact(
    "urek-store-",
    "review.html",
    "<!doctype html><h1>Two</h1>",
  );
  try {
    await store.snapshot(session.key);

    const packet = await store.createReviewPacket(session.key);

    assert.match(packet.text, /Urek Review Packet/);
    assert.match(packet.text, /Artifact: review.html/);
    assert.match(packet.text, /Topic: General/);
    assert.match(packet.text, /Part: Main/);
    assert.match(packet.text, /Version: v0 -> v1/);
    assert.match(packet.text, /Previous version retained/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("queued prompts are returned with DOM snapshot context and then cleared", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "urek-store-"));
  try {
    const stateFile = path.join(dir, "state.json");
    const artifact = path.join(dir, "artifact.html");
    await writeFile(artifact, "<h1>Hello</h1>");

    const store = new SessionStore(stateFile);
    const session = await store.upsertSession(artifact, "http://localhost:4387/session/test");
    await store.queuePrompts(session.key, {
      domSnapshot: 'uid=1 h1 "Hello"',
      prompts: [{ uid: "1", prompt: "Make this warmer", selector: "h1", tag: "h1", text: "Hello" }],
    });

    const first = feedbackResult(await store.takeFeedback(session.key));
    assert.equal(first.dom_snapshot, 'uid=1 h1 "Hello"');
    assert.deepEqual(first.prompts, [
      {
        uid: "1",
        prompt: "Make this warmer",
        selector: "h1",
        tag: "h1",
        text: "Hello",
        topic_id: "default",
        part_id: "default",
        version_id: "v0",
      },
    ]);

    const second = await store.takeFeedback(session.key);
    assert.equal(second.status, "waiting");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("queued text selection prompts preserve range anchors", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "urek-store-"));
  try {
    const stateFile = path.join(dir, "state.json");
    const artifact = path.join(dir, "artifact.html");
    await writeFile(artifact, "<p id='intro'>Hello <strong>bright</strong> world</p>");

    const store = new SessionStore(stateFile);
    const session = await store.upsertSession(artifact, "http://localhost:4387/session/test");
    const target = {
      type: "text-range",
      text: "lo bright wo",
      selector: "p#intro",
      start: { selector: "p#intro", path: [0], offset: 3 },
      end: { selector: "p#intro", path: [2], offset: 3 },
    };

    await store.queuePrompts(session.key, {
      prompts: [
        { uid: "", prompt: "Make this phrase punchier", selector: "p#intro", tag: "text", text: target.text, target },
      ],
    });

    const result = feedbackResult(await store.takeFeedback(session.key));
    assert.deepEqual(result.prompts, [
      {
        uid: "",
        prompt: "Make this phrase punchier",
        selector: "p#intro",
        tag: "text",
        text: target.text,
        target,
        topic_id: "default",
        part_id: "default",
        version_id: "v0",
      },
    ]);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("layout warnings are returned as feedback and then cleared", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "urek-store-"));
  try {
    const stateFile = path.join(dir, "state.json");
    const artifact = path.join(dir, "artifact.html");
    await writeFile(artifact, "<h1>Hello</h1>");

    const store = new SessionStore(stateFile);
    const session = await store.upsertSession(artifact, "http://localhost:4387/session/test");
    const result = await store.recordLayoutWarnings(session.key, {
      layout_warnings: [
        {
          selector: "html",
          kind: "page-horizontal-overflow",
          overflowPx: 24.5,
          viewportWidth: 720,
          severity: "error",
        },
      ],
    });

    assert.equal(result.changed, true);
    assert.equal(result.hasWarnings, true);

    const first = feedbackResult(await store.takeFeedback(session.key));
    assert.deepEqual(first.prompts, []);
    assert.deepEqual(first.layout_warnings, [
      {
        selector: "html",
        kind: "page-horizontal-overflow",
        overflowPx: 24.5,
        viewportWidth: 720,
        severity: "error",
      },
    ]);

    const second = await store.takeFeedback(session.key);
    assert.equal(second.status, "waiting");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("reopening a session clears stale layout warnings", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "urek-store-"));
  try {
    const stateFile = path.join(dir, "state.json");
    const artifact = path.join(dir, "artifact.html");
    await writeFile(artifact, "<h1>Hello</h1>");

    const store = new SessionStore(stateFile);
    const session = await store.upsertSession(artifact, "http://localhost:4387/session/test");
    await store.recordLayoutWarnings(session.key, {
      layout_warnings: [
        {
          selector: "html",
          kind: "page-horizontal-overflow",
          overflowPx: 24,
          viewportWidth: 720,
          severity: "error",
        },
      ],
    });

    const reopened = await store.upsertSession(artifact, "http://localhost:4387/session/test");

    assert.equal(reopened.status, "open");
    assert.deepEqual(reopened.layout_warnings, []);
    assert.equal((await store.takeFeedback(session.key)).status, "waiting");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("empty layout warning reports clear pending warnings without waking feedback", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "urek-store-"));
  try {
    const stateFile = path.join(dir, "state.json");
    const artifact = path.join(dir, "artifact.html");
    await writeFile(artifact, "<h1>Hello</h1>");

    const store = new SessionStore(stateFile);
    const session = await store.upsertSession(artifact, "http://localhost:4387/session/test");
    await store.recordLayoutWarnings(session.key, {
      layout_warnings: [
        {
          selector: "html",
          kind: "page-horizontal-overflow",
          overflowPx: 24,
          viewportWidth: 720,
          severity: "error",
        },
      ],
    });
    const cleared = await store.recordLayoutWarnings(session.key, { layout_warnings: [] });

    assert.equal(cleared.changed, true);
    assert.equal(cleared.hasWarnings, false);
    assert.equal((await store.takeFeedback(session.key)).status, "waiting");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("ending a session makes feedback return ended", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "urek-store-"));
  try {
    const stateFile = path.join(dir, "state.json");
    const artifact = path.join(dir, "artifact.html");
    await writeFile(artifact, "<h1>Hello</h1>");

    const store = new SessionStore(stateFile);
    const session = await store.upsertSession(artifact, "http://localhost:4387/session/test");
    await store.endSession(session.key);

    const result = await store.takeFeedback(session.key);
    assert.equal(result.status, "ended");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("late layout warnings do not reopen ended sessions", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "urek-store-"));
  try {
    const stateFile = path.join(dir, "state.json");
    const artifact = path.join(dir, "artifact.html");
    await writeFile(artifact, "<h1>Hello</h1>");

    const store = new SessionStore(stateFile);
    const session = await store.upsertSession(artifact, "http://localhost:4387/session/test");
    await store.endSession(session.key);
    await store.recordLayoutWarnings(session.key, {
      layout_warnings: [
        {
          selector: "html",
          kind: "page-horizontal-overflow",
          overflowPx: 24,
          viewportWidth: 720,
          severity: "error",
        },
      ],
    });

    const updated = await store.findByKey(session.key);
    assert.equal(updated.status, "ended");

    const first = feedbackResult(await store.takeFeedback(session.key));
    assert.equal(first.layout_warnings.length, 1);
    const second = await store.takeFeedback(session.key);
    assert.equal(second.status, "ended");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("prompts queued before ending are still delivered before the ended status", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "urek-store-"));
  try {
    const stateFile = path.join(dir, "state.json");
    const artifact = path.join(dir, "artifact.html");
    await writeFile(artifact, "<h1>Hello</h1>");

    const store = new SessionStore(stateFile);
    const session = await store.upsertSession(artifact, "http://localhost:4387/session/test");
    // "Send & end session" with no agent listening: prompts land first, then the session ends.
    await store.queuePrompts(session.key, {
      domSnapshot: 'uid=1 h1 "Hello"',
      prompts: [{ uid: "", prompt: "Parting feedback", selector: "", tag: "message", text: "Freeform message" }],
    });
    await store.endSession(session.key);

    const first = feedbackResult(await store.takeFeedback(session.key));
    assert.equal(first.prompts.length, 1);
    assert.equal(first.prompts[0].prompt, "Parting feedback");
    assert.equal(first.dom_snapshot, 'uid=1 h1 "Hello"');

    // Delivering the final batch must not resurrect the session.
    const second = await store.takeFeedback(session.key);
    assert.equal(second.status, "ended");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("agent replies are stored in session chat history", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "urek-store-"));
  try {
    const stateFile = path.join(dir, "state.json");
    const artifact = path.join(dir, "artifact.html");
    await writeFile(artifact, "<h1>Hello</h1>");

    const store = new SessionStore(stateFile);
    const session = await store.upsertSession(artifact, "http://localhost:4387/session/test");
    await store.addAgentReply(session.key, "Applied the requested changes.");

    const updated = await store.findByKey(session.key);
    assert.deepEqual(
      updated.chat.map((item) => [item.role, item.text]),
      [["agent", "Applied the requested changes."]],
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("freeform user prompts are stored in session chat history", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "urek-store-"));
  try {
    const stateFile = path.join(dir, "state.json");
    const artifact = path.join(dir, "artifact.html");
    await writeFile(artifact, "<h1>Hello</h1>");

    const store = new SessionStore(stateFile);
    const session = await store.upsertSession(artifact, "http://localhost:4387/session/test");
    await store.queuePrompts(session.key, {
      prompts: [
        { uid: "", prompt: "Please make this clearer", selector: "", tag: "message", text: "Freeform message" },
      ],
    });

    const updated = await store.findByKey(session.key);
    assert.deepEqual(
      updated.chat.map((item) => [item.role, item.text]),
      [["user", "Please make this clearer"]],
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("setActive switches the active topic and falls back to a part in that topic", async () => {
  const { dir, store, session } = await createStoreWithArtifact("urek-store-", "set-active-topic.html");
  try {
    await store.createTopic(session.key, "Landing page");
    const updated = await store.setActive(session.key, { topic_id: "default" });

    assert.equal(updated.active_topic_id, "default");
    assert.equal(updated.active_part_id, "default");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("setActive switches the active version in both directions", async () => {
  const { dir, store, session } = await createStoreWithArtifact("urek-store-", "set-active-version.html");
  try {
    await store.snapshot(session.key);

    const toV1 = await store.setActive(session.key, { version_id: "v1" });
    assert.equal(toV1.active_version_id, "v1");

    const backToV0 = await store.setActive(session.key, { version_id: "v0" });
    assert.equal(backToV0.active_version_id, "v0");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("setActive rejects unknown topic, part, or version ids without mutating state", async () => {
  const { dir, store, session } = await createStoreWithArtifact("urek-store-", "set-active-invalid.html");
  try {
    assert.equal(await store.setActive(session.key, { topic_id: "missing" }), null);
    assert.equal(await store.setActive(session.key, { part_id: "missing" }), null);
    assert.equal(await store.setActive(session.key, { version_id: "v9" }), null);

    const current = await store.findByKey(session.key);
    assert.equal(current.active_topic_id, "default");
    assert.equal(current.active_part_id, "default");
    assert.equal(current.active_version_id, "v0");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("publicContext exposes context metadata but never version html", async () => {
  const { dir, store, session } = await createStoreWithArtifact(
    "urek-store-",
    "public-context.html",
    "<!doctype html><h1>Snapshot body</h1>",
  );
  try {
    await store.snapshot(session.key);

    const context = publicContext(await store.findByKey(session.key));
    assert.equal(context.active_version_id, "v1");
    assert.equal(context.versions.length, 1);
    assert.equal(context.versions[0].id, "v1");
    assert.ok(!("html" in context.versions[0]));
    assert.equal(JSON.stringify(context).includes("Snapshot body"), false);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("createReviewPacket persists the latest review for the browser", async () => {
  const { dir, store, session } = await createStoreWithArtifact(
    "urek-store-",
    "review-persist.html",
    "<!doctype html><h1>Reviewed</h1>",
  );
  try {
    await store.snapshot(session.key);
    await store.createReviewPacket(session.key);

    const context = publicContext(await store.findByKey(session.key));
    assert.ok(context.last_review);
    assert.equal(context.last_review.version_from, "v0");
    assert.equal(context.last_review.version_to, "v1");
    assert.match(context.last_review.text, /Urek Review Packet/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
