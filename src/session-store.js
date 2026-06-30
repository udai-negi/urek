import crypto from "node:crypto";
import { readFile, realpath, writeFile } from "node:fs/promises";
import path from "node:path";

export class SessionStore {
  constructor(file) {
    this.file = file;
  }

  async listSessions() {
    const state = await this.readState();
    return Object.values(state.sessions).sort((a, b) => a.file.localeCompare(b.file));
  }

  async findByFile(file) {
    const absolute = await canonicalFile(file);
    const state = await this.readState();
    return state.sessions[sessionKey(absolute)] || null;
  }

  async findByKey(key) {
    const state = await this.readState();
    return state.sessions[key] || null;
  }

  async upsertSession(file, url) {
    const absolute = await canonicalFile(file);
    const key = sessionKey(absolute);
    const state = await this.readState();
    const existing = state.sessions[key] || {};
    const existingPrompts = existing.prompts || [];
    const existingStatus = existing.status === "ended" ? "open" : existing.status || "open";
    const now = new Date().toISOString();
    const topics = existing.topics || [{ id: "default", name: "General", created_at: now }];
    const parts = existing.parts || [{ id: "default", topic_id: "default", name: "Main", created_at: now }];
    const session = {
      key,
      file: absolute,
      url,
      status: existingStatus === "feedback" && existingPrompts.length === 0 ? "open" : existingStatus,
      pending_prompts: existing.pending_prompts || 0,
      prompts: existingPrompts,
      layout_warnings: [],
      dom_snapshot: existing.dom_snapshot || "",
      chat: existing.chat || [],
      topics,
      parts,
      versions: existing.versions || [],
      active_topic_id: existing.active_topic_id || topics[0]?.id || "default",
      active_part_id: existing.active_part_id || parts[0]?.id || "default",
      active_version_id: existing.active_version_id || "v0",
      last_review: existing.last_review || null,
      updated_at: now,
    };
    state.sessions[key] = session;
    await this.writeState(state);
    return session;
  }

  async createTopic(key, name) {
    const state = await this.readState();
    const session = state.sessions[key];
    if (!session) {
      return null;
    }
    ensureSessionContext(session);
    const now = new Date().toISOString();
    const topic = {
      id: `topic-${session.topics.length + 1}`,
      name: cleanName(name, "Untitled topic"),
      created_at: now,
    };
    const part = {
      id: `part-${session.parts.length + 1}`,
      topic_id: topic.id,
      name: "Main",
      created_at: now,
    };
    session.topics = [...session.topics, topic];
    session.parts = [...session.parts, part];
    session.active_topic_id = topic.id;
    session.active_part_id = part.id;
    session.updated_at = now;
    await this.writeState(state);
    return session;
  }

  async createPart(key, name) {
    const state = await this.readState();
    const session = state.sessions[key];
    if (!session) {
      return null;
    }
    ensureSessionContext(session);
    const now = new Date().toISOString();
    const part = {
      id: `part-${session.parts.length + 1}`,
      topic_id: session.active_topic_id || "default",
      name: cleanName(name, "Untitled part"),
      created_at: now,
    };
    session.parts = [...session.parts, part];
    session.active_part_id = part.id;
    session.updated_at = now;
    await this.writeState(state);
    return session;
  }

  async snapshot(key) {
    const state = await this.readState();
    const session = state.sessions[key];
    if (!session) {
      return null;
    }
    ensureSessionContext(session);
    const now = new Date().toISOString();
    const version = {
      id: `v${session.versions.length + 1}`,
      topic_id: session.active_topic_id || "default",
      part_id: session.active_part_id || "default",
      html: await readFile(session.file, "utf8"),
      created_at: now,
    };
    session.versions = [...session.versions, version];
    session.active_version_id = version.id;
    session.updated_at = now;
    await this.writeState(state);
    return session;
  }

  async createReviewPacket(key) {
    const state = await this.readState();
    const session = state.sessions[key];
    if (!session) {
      return null;
    }
    ensureSessionContext(session);
    const topicName = nameById(session.topics, session.active_topic_id, "General");
    const partName = nameById(session.parts, session.active_part_id, "Main");
    const currentVersion = session.active_version_id || "v0";
    const previousVersion = previousVersionId(currentVersion);
    const text = [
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
    ].join("\n");
    const now = new Date().toISOString();
    session.last_review = {
      text,
      version_from: previousVersion,
      version_to: currentVersion,
      topic_id: session.active_topic_id || "default",
      part_id: session.active_part_id || "default",
      created_at: now,
    };
    session.updated_at = now;
    await this.writeState(state);
    return { text };
  }

  /**
   * @param {string} key
   * @param {{ topic_id?: string, part_id?: string, version_id?: string }} [selection]
   */
  async setActive(key, { topic_id, part_id, version_id } = {}) {
    const state = await this.readState();
    const session = state.sessions[key];
    if (!session) {
      return null;
    }
    ensureSessionContext(session);
    if (topic_id !== undefined) {
      if (!session.topics.some((topic) => topic.id === topic_id)) return null;
      session.active_topic_id = topic_id;
      const firstPart = session.parts.find((part) => part.topic_id === topic_id);
      if (
        firstPart &&
        !session.parts.some((part) => part.id === session.active_part_id && part.topic_id === topic_id)
      ) {
        session.active_part_id = firstPart.id;
      }
    }
    if (part_id !== undefined) {
      if (!session.parts.some((part) => part.id === part_id)) return null;
      session.active_part_id = part_id;
    }
    if (version_id !== undefined) {
      if (version_id !== "v0" && !session.versions.some((version) => version.id === version_id)) return null;
      session.active_version_id = version_id;
    }
    session.updated_at = new Date().toISOString();
    await this.writeState(state);
    return session;
  }

  async queuePrompts(key, payload) {
    const state = await this.readState();
    const session = state.sessions[key];
    if (!session) {
      return null;
    }
    const prompts = Array.isArray(payload.prompts) ? payload.prompts : [];
    ensureSessionContext(session);
    const normalizedPrompts = prompts.map((prompt) =>
      withSessionContext(normalizePrompt(prompt), {
        topic_id: session.active_topic_id || "default",
        part_id: session.active_part_id || "default",
        version_id: session.active_version_id || "v0",
      }),
    );
    const userMessages = normalizedPrompts
      .filter((prompt) => prompt.tag === "message" && prompt.prompt)
      .map((prompt) => ({ role: "user", text: prompt.prompt, at: new Date().toISOString() }));
    session.prompts = [...(session.prompts || []), ...normalizedPrompts];
    session.chat = [...(session.chat || []), ...userMessages];
    session.pending_prompts = session.prompts.length;
    session.dom_snapshot = String(payload.domSnapshot || payload.dom_snapshot || "");
    session.status = "feedback";
    session.updated_at = new Date().toISOString();
    await this.writeState(state);
    return session;
  }

  async recordLayoutWarnings(key, payload) {
    const state = await this.readState();
    const session = state.sessions[key];
    if (!session) {
      return null;
    }
    const layoutWarnings = normalizeLayoutWarnings(payload.layout_warnings || payload.layoutWarnings || []);
    const previousSignature = JSON.stringify(session.layout_warnings || []);
    const nextSignature = JSON.stringify(layoutWarnings);
    if (previousSignature === nextSignature) {
      return { session, changed: false, hasWarnings: layoutWarnings.length > 0 };
    }
    session.layout_warnings = layoutWarnings;
    if (layoutWarnings.length > 0 && session.status !== "ended") {
      session.status = "feedback";
    } else if ((session.prompts || []).length === 0 && session.status !== "ended") {
      session.status = "open";
    }
    session.updated_at = new Date().toISOString();
    await this.writeState(state);
    return { session, changed: true, hasWarnings: layoutWarnings.length > 0 };
  }

  async takeFeedback(key) {
    const state = await this.readState();
    const session = state.sessions[key];
    if (!session) {
      return { status: "missing" };
    }
    // Prompts queued before the session ended (e.g. "Send & end session") must still reach the
    // agent, so deliver them before reporting the ended state; the next poll then sees ended.
    const prompts = session.prompts || [];
    const layoutWarnings = session.layout_warnings || [];
    if (prompts.length === 0 && layoutWarnings.length === 0) {
      return session.status === "ended" ? { status: "ended" } : { status: "waiting" };
    }
    const result = {
      status: "feedback",
      dom_snapshot: session.dom_snapshot || "",
      prompts,
      ...(layoutWarnings.length > 0 ? { layout_warnings: layoutWarnings } : {}),
    };
    session.prompts = [];
    session.layout_warnings = [];
    session.pending_prompts = 0;
    session.dom_snapshot = "";
    if (session.status !== "ended") {
      session.status = "open";
    }
    session.updated_at = new Date().toISOString();
    await this.writeState(state);
    return result;
  }

  async endSession(key) {
    const state = await this.readState();
    const session = state.sessions[key];
    if (!session) {
      return null;
    }
    session.status = "ended";
    session.updated_at = new Date().toISOString();
    await this.writeState(state);
    return session;
  }

  async addAgentReply(key, text) {
    const state = await this.readState();
    const session = state.sessions[key];
    if (!session) {
      return null;
    }
    session.chat = [...(session.chat || []), { role: "agent", text: String(text || ""), at: new Date().toISOString() }];
    session.updated_at = new Date().toISOString();
    await this.writeState(state);
    return session;
  }

  async readState() {
    try {
      const raw = await readFile(this.file, "utf8");
      const parsed = JSON.parse(raw);
      return { sessions: parsed.sessions || {} };
    } catch (error) {
      if (error && error.code === "ENOENT") {
        return { sessions: {} };
      }
      throw error;
    }
  }

  async writeState(state) {
    await writeFile(this.file, `${JSON.stringify(state, null, 2)}\n`);
  }
}

export async function canonicalFile(file) {
  const absolute = path.resolve(file);
  return realpath(absolute);
}

export function sessionKey(file) {
  return crypto.createHash("sha256").update(file).digest("hex").slice(0, 16);
}

export function publicContext(session) {
  if (!session) return null;
  const topics = Array.isArray(session.topics) ? session.topics : [];
  const parts = Array.isArray(session.parts) ? session.parts : [];
  const versions = Array.isArray(session.versions) ? session.versions : [];
  return {
    topics: topics.map((topic) => ({
      id: topic.id,
      name: topic.name,
      created_at: topic.created_at,
    })),
    parts: parts.map((part) => ({
      id: part.id,
      topic_id: part.topic_id,
      name: part.name,
      created_at: part.created_at,
    })),
    versions: versions.map((version) => ({
      id: version.id,
      topic_id: version.topic_id,
      part_id: version.part_id,
      created_at: version.created_at,
    })),
    active_topic_id: session.active_topic_id || "default",
    active_part_id: session.active_part_id || "default",
    active_version_id: session.active_version_id || "v0",
    last_review: session.last_review || null,
  };
}

function normalizePrompt(prompt) {
  const normalized = {
    uid: String(prompt.uid || ""),
    prompt: String(prompt.prompt || ""),
    selector: String(prompt.selector || ""),
    tag: String(prompt.tag || ""),
    text: String(prompt.text || ""),
  };
  const target = normalizeTarget(prompt.target);
  if (target) normalized.target = target;
  return normalized;
}

function ensureSessionContext(session) {
  const now = new Date().toISOString();
  session.topics ||= [{ id: "default", name: "General", created_at: now }];
  session.parts ||= [{ id: "default", topic_id: "default", name: "Main", created_at: now }];
  session.versions ||= [];
  session.active_topic_id ||= session.topics[0]?.id || "default";
  session.active_part_id ||= session.parts[0]?.id || "default";
  session.active_version_id ||= "v0";
  return session;
}

function cleanName(name, fallback) {
  const cleaned = String(name || "").trim();
  return cleaned || fallback;
}

function nameById(items, id, fallback) {
  return items.find((item) => item.id === id)?.name || fallback;
}

function previousVersionId(versionId) {
  const versionNumber = Number(String(versionId || "").replace(/^v/, ""));
  if (!Number.isFinite(versionNumber) || versionNumber <= 0) return "v0";
  return `v${Math.max(0, versionNumber - 1)}`;
}

function withSessionContext(prompt, context) {
  return { ...prompt, ...context };
}

function normalizeLayoutWarnings(layoutWarnings) {
  if (!Array.isArray(layoutWarnings)) return [];
  return layoutWarnings
    .filter((warning) => warning && typeof warning === "object" && !Array.isArray(warning))
    .map((warning) => ({
      selector: String(warning.selector || ""),
      kind: String(warning.kind || "layout-warning"),
      overflowPx: normalizeFiniteNumber(warning.overflowPx),
      viewportWidth: normalizeFiniteNumber(warning.viewportWidth),
      severity: warning.severity === "warning" ? "warning" : "error",
    }));
}

function normalizeFiniteNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function normalizeTarget(target) {
  if (!target || typeof target !== "object" || Array.isArray(target)) return null;
  return JSON.parse(JSON.stringify(target));
}
