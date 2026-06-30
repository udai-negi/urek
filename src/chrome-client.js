/* global EventSource, document, location, window */

const sessionDataElement = document.getElementById("urek-session");
const sessionData = JSON.parse(sessionDataElement?.textContent || "{}");
const key = String(sessionData.key || "");
const filePath = String(sessionData.file || "");
const queueStorageKey = "urek:queued:" + key;
const internalQueueKeyField = "_urekQueueKey";
const initialChat = Array.isArray(sessionData.initialChat) ? sessionData.initialChat : [];

const frame = /** @type {HTMLIFrameElement} */ (document.getElementById("artifact"));
const annotationPills = /** @type {HTMLDivElement} */ (document.getElementById("annotationPills"));
const chatLog = /** @type {HTMLDivElement} */ (document.getElementById("chatLog"));
const chatInput = /** @type {HTMLTextAreaElement} */ (document.getElementById("chatInput"));
const sendButton = /** @type {HTMLButtonElement} */ (document.getElementById("send"));
const sendCaret = /** @type {HTMLButtonElement} */ (document.getElementById("sendCaret"));
const sendActions = /** @type {HTMLDivElement} */ (document.getElementById("sendActions"));
const sendMenu = /** @type {HTMLDivElement} */ (document.getElementById("sendMenu"));
const sendFromMenuButton = /** @type {HTMLButtonElement} */ (document.getElementById("sendFromMenu"));
const sendAndEndButton = /** @type {HTMLButtonElement} */ (document.getElementById("sendAndEnd"));
const annotationSwitch = /** @type {HTMLButtonElement} */ (document.getElementById("annotation"));
const moreWrap = /** @type {HTMLDivElement} */ (document.getElementById("moreWrap"));
const moreButton = /** @type {HTMLButtonElement} */ (document.getElementById("moreButton"));
const moreMenu = /** @type {HTMLDivElement} */ (document.getElementById("moreMenu"));
const reloadArtifactButton = /** @type {HTMLButtonElement} */ (document.getElementById("reloadArtifact"));
const copySnapshotButton = /** @type {HTMLButtonElement} */ (document.getElementById("copySnapshot"));
const endButton = /** @type {HTMLButtonElement} */ (document.getElementById("end"));
const copyPathButton = /** @type {HTMLButtonElement} */ (document.getElementById("copyPath"));
const copyHint = /** @type {HTMLSpanElement} */ (document.getElementById("copyHint"));
const copyHintText = /** @type {HTMLSpanElement} */ (document.getElementById("copyHintText"));
const presenceBanner = /** @type {HTMLDivElement} */ (document.getElementById("presenceBanner"));
const endedOverlay = /** @type {HTMLDivElement} */ (document.getElementById("endedOverlay"));
const layoutGateOverlay = /** @type {HTMLDivElement} */ (document.getElementById("layoutGateOverlay"));
const layoutGateTitle = /** @type {HTMLDivElement} */ (document.getElementById("layoutGateTitle"));
const layoutGateCopy = /** @type {HTMLParagraphElement} */ (document.getElementById("layoutGateCopy"));
const layoutGateAction = /** @type {HTMLButtonElement} */ (document.getElementById("layoutGateAction"));
const layoutIssueBanner = /** @type {HTMLDivElement} */ (document.getElementById("layoutIssueBanner"));
const sendHint = /** @type {HTMLSpanElement} */ (document.getElementById("sendHint"));
const artifactSrc = frame.dataset.artifactSrc || frame.getAttribute?.("data-artifact-src") || frame.src || "";

const topicSwitch = /** @type {HTMLButtonElement} */ (document.getElementById("topicSwitch"));
const topicMenu = /** @type {HTMLDivElement} */ (document.getElementById("topicMenu"));
const topicValue = /** @type {HTMLSpanElement} */ (document.getElementById("topicValue"));
const topicWrap = /** @type {HTMLDivElement} */ (document.getElementById("topicWrap"));
const partSwitch = /** @type {HTMLButtonElement} */ (document.getElementById("partSwitch"));
const partMenu = /** @type {HTMLDivElement} */ (document.getElementById("partMenu"));
const partValue = /** @type {HTMLSpanElement} */ (document.getElementById("partValue"));
const partWrap = /** @type {HTMLDivElement} */ (document.getElementById("partWrap"));
const versionChip = /** @type {HTMLButtonElement} */ (document.getElementById("versionChip"));
const tabConversation = /** @type {HTMLButtonElement} */ (document.getElementById("tabConversation"));
const tabVersions = /** @type {HTMLButtonElement} */ (document.getElementById("tabVersions"));
const versionCount = /** @type {HTMLSpanElement} */ (document.getElementById("versionCount"));
const conversationPane = /** @type {HTMLDivElement} */ (document.getElementById("conversationPane"));
const versionsPane = /** @type {HTMLDivElement} */ (document.getElementById("versionsPane"));
const versionTimeline = /** @type {HTMLDivElement} */ (document.getElementById("versionTimeline"));
const reviewCard = /** @type {HTMLDivElement} */ (document.getElementById("reviewCard"));
const versionsEmpty = /** @type {HTMLDivElement} */ (document.getElementById("versionsEmpty"));
const versionViewingBanner = /** @type {HTMLDivElement} */ (document.getElementById("versionViewingBanner"));
const versionViewingLabel = /** @type {HTMLSpanElement} */ (document.getElementById("versionViewingLabel"));
const returnToCurrentButton = /** @type {HTMLButtonElement} */ (document.getElementById("returnToCurrent"));
const closeTabButton = /** @type {HTMLButtonElement} */ (document.getElementById("closeTab"));
const closeOverlay = /** @type {HTMLDivElement} */ (document.getElementById("closeOverlay"));
const closeStayButton = /** @type {HTMLButtonElement} */ (document.getElementById("closeStay"));

let context = normalizeContext(sessionData.context);
/** @type {string | null} */
let viewingVersion = null;

const queued = loadQueuedPrompts();
let annotation = true;
let ended = false;
let agentPresence = "waiting";
let pendingSnapshot = "";
const layoutGateEnabled = sessionData.layoutGateEnabled !== false;
const configuredLayoutGateMaxHoldMs = Number(sessionData.layoutGateMaxHoldMs);
const layoutGateMaxHoldMs =
  Number.isFinite(configuredLayoutGateMaxHoldMs) && configuredLayoutGateMaxHoldMs > 0
    ? Math.min(configuredLayoutGateMaxHoldMs, 60_000)
    : 12_000;
let layoutGateVisible = false;
let layoutGateArmed = false;
let layoutGateManuallyBypassed = !layoutGateEnabled;
let layoutGateCycle = 0;
/** @type {ReturnType<typeof setTimeout> | undefined} */
let layoutGateTimer;
const snapshotRequests = [];
let endAfterSubmit = false;
let workingBubble = null;
let submitQueuedPromise = null;
let submitQueuedAgain = false;
let lastScroll = { x: 0, y: 0 };
/** @type {ReturnType<typeof setTimeout> | undefined} */
let copyHintTimer;
/** @type {ReturnType<typeof setTimeout> | undefined} */
let sendHintTimer;

function escapeHtml(value) {
  return String(value).replace(
    /[&<>"']/g,
    (char) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[char],
  );
}

function loadQueuedPrompts() {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(queueStorageKey) || "[]");
    return Array.isArray(parsed) ? parsed.filter((prompt) => prompt && typeof prompt === "object") : [];
  } catch {
    return [];
  }
}

function persistQueuedPrompts() {
  try {
    if (queued.length) {
      sessionStorage.setItem(queueStorageKey, JSON.stringify(queued));
    } else {
      sessionStorage.removeItem(queueStorageKey);
    }
  } catch {
    // The in-memory queue still works if browser storage is unavailable.
  }
}

function render() {
  annotationPills.innerHTML = queued
    .map(
      (prompt, index) =>
        '<div class="pill-wrap"><div class="pill"><span class="pill-preview">' +
        escapeHtml(prompt.prompt) +
        '</span><button class="pill-close" type="button" aria-label="Remove queued prompt" data-index="' +
        index +
        '">×</button></div><div class="pill-tooltip">' +
        (prompt.selector
          ? '<div class="tooltip-label">Target</div><div class="pill-tooltip-target">' +
            escapeHtml(prompt.selector) +
            "</div>"
          : "") +
        '<div class="tooltip-label">Prompt</div><div class="pill-tooltip-prompt">' +
        escapeHtml(prompt.prompt) +
        "</div></div></div>",
    )
    .join("");

  for (const button of annotationPills.querySelectorAll(".pill-close")) {
    const closeButton = /** @type {HTMLButtonElement} */ (button);
    closeButton.addEventListener("click", (event) => removeQueuedPrompt(Number(closeButton.dataset.index), event));
  }
  updateSendState();
}

function updateSendState() {
  sendButton.disabled = ended || agentPresence === "working";
  sendCaret.disabled = ended || agentPresence === "working";
  sendFromMenuButton.disabled = sendButton.disabled;
}

function showSendHint() {
  sendHint.hidden = false;
  clearTimeout(sendHintTimer);
  sendHintTimer = setTimeout(() => {
    sendHint.hidden = true;
  }, 2600);
  chatInput.focus();
}

function hideSendHint() {
  clearTimeout(sendHintTimer);
  sendHint.hidden = true;
}

function setMenuOpen(button, menu, open) {
  menu.hidden = !open;
  button.setAttribute("aria-expanded", String(open));
}

function closeMenus() {
  setMenuOpen(moreButton, moreMenu, false);
  setMenuOpen(sendCaret, sendMenu, false);
  setMenuOpen(topicSwitch, topicMenu, false);
  setMenuOpen(partSwitch, partMenu, false);
}

function toggleMenu(button, menu) {
  const open = menu.hidden;
  closeMenus();
  setMenuOpen(button, menu, open);
}

async function copyText(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to the textarea-based fallback below.
  }
  const helper = document.createElement("textarea");
  helper.value = text;
  helper.style.position = "fixed";
  helper.style.opacity = "0";
  document.body.appendChild(helper);
  helper.select();
  document.execCommand("copy");
  helper.remove();
  return true;
}

function addChat(role, text) {
  if (!text) return;

  const el = document.createElement("div");
  el.className = "bubble " + role;
  el.innerHTML = "<small>" + (role === "agent" ? "Agent" : "You") + "</small><div>" + escapeHtml(text) + "</div>";
  chatLog.appendChild(el);
  chatLog.scrollTop = chatLog.scrollHeight;
}

function syncChat(chat) {
  for (const el of [...chatLog.querySelectorAll(".bubble.user,.bubble.agent:not(.agent-working)")]) {
    el.remove();
  }

  for (const item of chat) addChat(item.role, item.text);
  if (workingBubble) chatLog.appendChild(workingBubble);
  chatLog.scrollTop = chatLog.scrollHeight;
}

function setAgentPresence(state) {
  agentPresence = state === "listening" || state === "working" ? state : "waiting";
  updateSendState();
  if (presenceBanner) presenceBanner.hidden = ended || agentPresence !== "waiting";

  if (agentPresence !== "working") {
    if (workingBubble) workingBubble.remove();
    workingBubble = null;
    return;
  }

  if (!workingBubble) {
    workingBubble = document.createElement("div");
    workingBubble.className = "bubble agent agent-working";
    workingBubble.innerHTML = '<span class="spinner"></span><span>Working...</span>';
    chatLog.appendChild(workingBubble);
  }
  chatLog.scrollTop = chatLog.scrollHeight;
}

function removeQueuedPrompt(index, event) {
  if (event) event.stopPropagation();
  queued.splice(index, 1);
  persistQueuedPrompts();
  render();
}

function promptQueueKey(prompt) {
  return prompt && typeof prompt[internalQueueKeyField] === "string" ? prompt[internalQueueKeyField].trim() : "";
}

function enqueuePrompt(prompt) {
  if (!prompt || typeof prompt !== "object") return;

  const queueKey = promptQueueKey(prompt);
  if (queueKey) {
    const index = queued.findIndex((item) => promptQueueKey(item) === queueKey);
    if (index !== -1) {
      queued[index] = prompt;
    } else {
      queued.push(prompt);
    }
  } else {
    queued.push(prompt);
  }

  persistQueuedPrompts();
  render();
}

function stripInternalPromptFields(prompt) {
  if (!prompt || typeof prompt !== "object") return prompt;
  const clean = { ...prompt };
  delete clean[internalQueueKeyField];
  return clean;
}

function postToFrame(message) {
  if (frame.contentWindow) frame.contentWindow.postMessage(message, "*");
}

function requestSnapshot(action) {
  snapshotRequests.push(action);
  postToFrame({ type: "urek:requestSnapshot" });
}

function sendQueued(endAfter) {
  if (ended || agentPresence === "working") return;
  closeMenus();

  const text = chatInput.value.trim();
  if (text) {
    queued.push({ uid: "", prompt: text, selector: "", tag: "message", text: "Freeform message" });
    persistQueuedPrompts();
    addChat("user", text);
    chatInput.value = "";
    render();
  }
  if (!queued.length) {
    if (endAfter) {
      endSession();
    } else {
      showSendHint();
    }
    return;
  }
  hideSendHint();

  if (endAfter) endAfterSubmit = true;
  requestSnapshot("submit");
}

async function submitQueued() {
  if (submitQueuedPromise) {
    submitQueuedAgain = true;
    return submitQueuedPromise;
  }

  let succeeded = false;
  submitQueuedPromise = submitQueuedOnce();
  try {
    const result = await submitQueuedPromise;
    succeeded = true;
    return result;
  } finally {
    submitQueuedPromise = null;
    const shouldSubmitAgain = submitQueuedAgain;
    submitQueuedAgain = false;
    if (!succeeded) {
      endAfterSubmit = false;
    } else if (shouldSubmitAgain && queued.length) {
      submitQueued();
    } else if (endAfterSubmit) {
      endAfterSubmit = false;
      await endSession();
    }
  }
}

async function submitQueuedOnce() {
  const prompts = queued.slice();
  const response = await fetch("/api/" + key + "/prompts", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ prompts: prompts.map(stripInternalPromptFields), domSnapshot: pendingSnapshot }),
  });
  if (!response.ok) throw new Error("failed to submit queued prompts");
  for (const prompt of prompts) {
    const index = queued.indexOf(prompt);
    if (index !== -1) queued.splice(index, 1);
  }
  persistQueuedPrompts();
  render();
  if (agentPresence === "listening") setAgentPresence("working");
}

function normalizeLayoutWarningsPayload(value) {
  return Array.isArray(value) ? value.filter((item) => item && typeof item === "object") : [];
}

function isErrorLayoutWarning(warning) {
  return String(warning?.severity || "").toLowerCase() === "error";
}

function setLayoutIssueBanner(visible, text = "This surface may have layout issues. Your agent has been notified.") {
  if (!layoutIssueBanner) return;
  layoutIssueBanner.textContent = text;
  layoutIssueBanner.hidden = !visible;
}

function clearLayoutGateTimer() {
  if (layoutGateTimer) clearTimeout(layoutGateTimer);
  layoutGateTimer = undefined;
}

function setLayoutGateCard(state) {
  if (!layoutGateTitle || !layoutGateCopy) return;

  if (state === "held") {
    layoutGateTitle.innerHTML = "Fixing a layout issue...";
    layoutGateCopy.textContent =
      "The real browser found overflow or overlapping content. Your agent has been notified and this will reveal after the next clean reload.";
    return;
  }

  layoutGateTitle.innerHTML = "Checking layout.<br>One moment.";
  layoutGateCopy.textContent = "Urek is waiting for fonts and final geometry before revealing this artifact.";
}

function setLayoutGateActive(active) {
  layoutGateVisible = active;
  if (layoutGateOverlay) layoutGateOverlay.hidden = !active;
  document.body?.classList?.toggle("layout-gate-active", active);
}

function revealLayoutGate({ showBanner = false, bannerText = undefined } = {}) {
  clearLayoutGateTimer();
  layoutGateArmed = false;
  setLayoutGateActive(false);
  setLayoutIssueBanner(showBanner, bannerText);
}

function forceRevealLayoutGate(reason) {
  if (!layoutGateEnabled || ended) return;
  if (reason === "manual") layoutGateManuallyBypassed = true;
  const bannerText =
    reason === "timeout"
      ? "This surface may have layout issues. Urek revealed it after the safety timeout so review is never blocked."
      : "This surface may have layout issues. You chose to show it before the layout check passed.";
  revealLayoutGate({ showBanner: true, bannerText });
}

function startLayoutGateCycle() {
  if (!layoutGateEnabled || layoutGateManuallyBypassed || ended) return;

  layoutGateCycle += 1;
  layoutGateArmed = true;
  setLayoutIssueBanner(false);
  setLayoutGateCard("checking");
  setLayoutGateActive(true);
  clearLayoutGateTimer();

  const cycle = layoutGateCycle;
  layoutGateTimer = setTimeout(() => {
    if (cycle !== layoutGateCycle || !layoutGateVisible || ended) return;
    forceRevealLayoutGate("timeout");
  }, layoutGateMaxHoldMs);
  layoutGateTimer?.unref?.();
}

function handleLayoutWarningsForGate(layoutWarnings) {
  const warnings = normalizeLayoutWarningsPayload(layoutWarnings);
  const hasErrors = warnings.some(isErrorLayoutWarning);

  if (!layoutGateEnabled) return;

  if (layoutGateManuallyBypassed) {
    setLayoutIssueBanner(hasErrors);
    return;
  }

  if (!layoutGateArmed && !layoutGateVisible) return;

  if (!hasErrors) {
    revealLayoutGate();
    return;
  }

  setLayoutGateCard("held");
  setLayoutGateActive(true);
}

function initializeLayoutGate() {
  if (!layoutGateEnabled) {
    setLayoutGateActive(false);
    setLayoutIssueBanner(false);
    return;
  }

  if (layoutGateAction) layoutGateAction.onclick = () => forceRevealLayoutGate("manual");
  startLayoutGateCycle();
}

async function submitLayoutWarnings(layoutWarnings) {
  const response = await fetch("/api/" + key + "/layout-warnings", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ layout_warnings: normalizeLayoutWarningsPayload(layoutWarnings) }),
  });
  if (!response.ok) throw new Error("failed to submit layout warnings");
}

async function endSession() {
  if (ended) return;
  const response = await fetch("/api/" + key + "/end", { method: "POST" });
  if (!response.ok) throw new Error("failed to end session");
  ended = true;
  closeMenus();
  annotationSwitch.disabled = true;
  moreButton.disabled = true;
  chatInput.disabled = true;
  updateSendState();
  if (presenceBanner) presenceBanner.hidden = true;
  layoutGateManuallyBypassed = true;
  revealLayoutGate();
  postToFrame({ type: "urek:setAnnotationMode", enabled: false });
  endedOverlay.hidden = false;
}

function copyFilePath() {
  copyText(filePath);
  copyHint.classList.add("copied");
  copyHintText.textContent = "Copied";
  clearTimeout(copyHintTimer);
  copyHintTimer = setTimeout(() => {
    copyHint.classList.remove("copied");
    copyHintText.textContent = "Copy";
  }, 1600);
}

function copyDomSnapshot() {
  closeMenus();
  requestSnapshot("copy");
}

function resetFrame() {
  if (viewingVersion) exitVersionView();
  startLayoutGateCycle();
  // The iframe is sandboxed, so reload by resetting the iframe URL from chrome.
  frame.src = artifactSrc || frame.src;
}

function normalizeContext(value) {
  const ctx = value && typeof value === "object" ? value : {};
  return {
    topics: Array.isArray(ctx.topics) ? ctx.topics : [],
    parts: Array.isArray(ctx.parts) ? ctx.parts : [],
    versions: Array.isArray(ctx.versions) ? ctx.versions : [],
    active_topic_id: String(ctx.active_topic_id || "default"),
    active_part_id: String(ctx.active_part_id || "default"),
    active_version_id: String(ctx.active_version_id || "v0"),
    last_review: ctx.last_review && typeof ctx.last_review === "object" ? ctx.last_review : null,
  };
}

function topicName(id) {
  return context.topics.find((topic) => topic.id === id)?.name || "General";
}

function partName(id) {
  return context.parts.find((part) => part.id === id)?.name || "Main";
}

function relativeTime(iso) {
  const then = Date.parse(iso);
  if (!Number.isFinite(then)) return "";
  const mins = Math.round((Date.now() - then) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return mins + "m ago";
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return hrs + "h ago";
  return Math.round(hrs / 24) + "d ago";
}

function setContext(raw) {
  context = normalizeContext(raw);
  renderContext();
}

function renderContext() {
  topicValue.textContent = topicName(context.active_topic_id);
  partValue.textContent = partName(context.active_part_id);
  versionChip.textContent = context.active_version_id || "v0";
  renderContextMenu(topicMenu, "topic", context.topics, context.active_topic_id);
  const visibleParts = context.parts.filter((part) => !part.topic_id || part.topic_id === context.active_topic_id);
  renderContextMenu(partMenu, "part", visibleParts, context.active_part_id);
  renderVersions();
  renderReview();
}

function renderContextMenu(menu, kind, items, activeId) {
  const rows = items
    .map(
      (item) =>
        '<button class="menu-item ctx-item' +
        (item.id === activeId ? " active" : "") +
        '" type="button" data-id="' +
        escapeHtml(item.id) +
        '"><span>' +
        escapeHtml(item.name) +
        "</span></button>",
    )
    .join("");
  const label = kind === "topic" ? "New topic" : "New part";
  menu.innerHTML =
    rows +
    '<div class="menu-rule"></div><div class="menu-create"><input class="menu-create-input" type="text" placeholder="' +
    label +
    '" maxlength="60"><button class="menu-create-add" type="button" aria-label="' +
    label +
    '">+</button></div>';
}

function renderVersions() {
  const total = context.versions.length;
  versionCount.textContent = String(total);
  versionCount.hidden = total === 0;
  versionsEmpty.hidden = total > 0;
  const currentRow =
    '<button class="version-row' +
    (viewingVersion ? "" : " active") +
    '" type="button" data-version="current"><span class="version-id">Current</span><span class="version-meta">Live draft</span></button>';
  const rows = context.versions
    .slice()
    .reverse()
    .map(
      (version) =>
        '<button class="version-row' +
        (viewingVersion === version.id ? " active" : "") +
        '" type="button" data-version="' +
        escapeHtml(version.id) +
        '"><span class="version-id">' +
        escapeHtml(version.id) +
        '</span><span class="version-meta">' +
        escapeHtml(topicName(version.topic_id)) +
        " · " +
        escapeHtml(partName(version.part_id)) +
        '</span><span class="version-time">' +
        escapeHtml(relativeTime(version.created_at)) +
        "</span></button>",
    )
    .join("");
  versionTimeline.innerHTML = currentRow + rows;
}

function renderReview() {
  const review = context.last_review;
  if (!review) {
    reviewCard.hidden = true;
    reviewCard.innerHTML = "";
    return;
  }
  reviewCard.hidden = false;
  reviewCard.innerHTML =
    '<div class="review-head"><span class="review-title">Latest review</span><span class="review-transition">' +
    escapeHtml(review.version_from || "v0") +
    " → " +
    escapeHtml(review.version_to || "") +
    '</span></div><pre class="review-text">' +
    escapeHtml(review.text || "") +
    "</pre>";
}

async function postActive(selection) {
  const response = await fetch("/api/" + key + "/active", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(selection),
  });
  if (!response.ok) return;
  const data = await response.json();
  if (data && data.context) setContext(data.context);
}

async function postCreate(kind, name) {
  const response = await fetch("/api/" + key + "/" + (kind === "topic" ? "topics" : "parts"), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name }),
  });
  if (!response.ok) return;
  const data = await response.json();
  if (data && data.context) setContext(data.context);
}

function onContextMenuClick(event, kind) {
  const target = /** @type {HTMLElement} */ (event.target);
  const item = /** @type {HTMLElement | null} */ (target.closest(".ctx-item"));
  if (item) {
    const id = item.dataset.id;
    closeMenus();
    if (id) postActive(kind === "topic" ? { topic_id: id } : { part_id: id });
    return;
  }
  if (target.closest(".menu-create-add")) {
    submitCreateFromMenu(kind);
  }
}

function onContextMenuKeydown(event, kind) {
  if (event.key === "Enter") {
    event.preventDefault();
    submitCreateFromMenu(kind);
  }
}

function submitCreateFromMenu(kind) {
  const menu = kind === "topic" ? topicMenu : partMenu;
  const input = /** @type {HTMLInputElement | null} */ (menu.querySelector(".menu-create-input"));
  const name = String(input?.value || "").trim();
  if (!name) {
    input?.focus();
    return;
  }
  closeMenus();
  postCreate(kind, name);
}

function viewVersion(id) {
  viewingVersion = id;
  versionViewingLabel.textContent = "Viewing " + id + " · read-only";
  versionViewingBanner.hidden = false;
  frame.src = "/api/" + key + "/versions/" + encodeURIComponent(id);
  renderVersions();
}

function exitVersionView() {
  viewingVersion = null;
  versionViewingBanner.hidden = true;
  renderVersions();
}

function returnToCurrent() {
  exitVersionView();
  frame.src = artifactSrc || frame.src;
}

function switchTab(name) {
  const versions = name === "versions";
  conversationPane.hidden = versions;
  versionsPane.hidden = !versions;
  tabConversation.classList.toggle("active", !versions);
  tabVersions.classList.toggle("active", versions);
  tabConversation.setAttribute("aria-selected", String(!versions));
  tabVersions.setAttribute("aria-selected", String(versions));
}

function closeTab() {
  // Closing keeps the session: it is deliberately NOT an end. Show the safe-to-close screen, then
  // ask the browser to close its own tab. Browsers often refuse window.close() for tabs they opened
  // themselves, so the overlay stays as a clear "return to your terminal" state and the user can
  // reopen the review anytime by running `urek <file>`.
  closeMenus();
  if (closeOverlay) closeOverlay.hidden = false;
  window.close();
}

function loadFrame() {
  if (artifactSrc) frame.src = artifactSrc;
}

function reloadArtifact() {
  closeMenus();
  resetFrame();
}

async function reloadAfterServerRestart() {
  let sawOutage = false;
  const deadline = Date.now() + 5000;

  while (Date.now() < deadline) {
    try {
      const res = await fetch("/health", { cache: "no-store" });
      if (sawOutage && res.ok) {
        location.reload();
        return;
      }
    } catch {
      sawOutage = true;
    }

    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  location.reload();
}

window.addEventListener("message", (event) => {
  if (event.source !== frame.contentWindow) return;

  const msg = event.data || {};
  if (msg.type === "urek:queuePrompt") {
    enqueuePrompt(msg.prompt);
  }
  if (msg.type === "urek:snapshot") {
    const snapshotAction = snapshotRequests.shift() || "submit";
    if (snapshotAction === "copy") {
      copyText(msg.snapshot || "");
    } else {
      pendingSnapshot = msg.snapshot || "";
      submitQueued();
    }
  }
  if (msg.type === "urek:scroll") {
    lastScroll = { x: Number(msg.x) || 0, y: Number(msg.y) || 0 };
  }
  if (msg.type === "urek:layoutWarnings") {
    handleLayoutWarningsForGate(msg.layout_warnings);
    submitLayoutWarnings(msg.layout_warnings).catch(() => {});
  }
  if (msg.type === "urek:sendQueuedPrompts") sendQueued();
  if (msg.type === "urek:endSession") endSession();
});

loadFrame();

annotationSwitch.onclick = () => {
  annotation = !annotation;
  annotationSwitch.setAttribute("aria-pressed", String(annotation));
  postToFrame({ type: "urek:setAnnotationMode", enabled: annotation });
};

sendButton.onclick = () => sendQueued(false);
sendFromMenuButton.onclick = () => sendQueued(false);
sendAndEndButton.onclick = () => sendQueued(true);
sendCaret.onclick = () => toggleMenu(sendCaret, sendMenu);
moreButton.onclick = () => toggleMenu(moreButton, moreMenu);
chatInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    sendQueued(false);
  }
});
chatInput.addEventListener("input", hideSendHint);
copyPathButton.onclick = copyFilePath;
reloadArtifactButton.onclick = reloadArtifact;
copySnapshotButton.onclick = copyDomSnapshot;
endButton.onclick = () => {
  closeMenus();
  endSession();
};
topicSwitch.onclick = () => toggleMenu(topicSwitch, topicMenu);
partSwitch.onclick = () => toggleMenu(partSwitch, partMenu);
topicMenu.addEventListener("click", (event) => onContextMenuClick(event, "topic"));
partMenu.addEventListener("click", (event) => onContextMenuClick(event, "part"));
topicMenu.addEventListener("keydown", (event) => onContextMenuKeydown(event, "topic"));
partMenu.addEventListener("keydown", (event) => onContextMenuKeydown(event, "part"));
tabConversation.onclick = () => switchTab("conversation");
tabVersions.onclick = () => switchTab("versions");
versionChip.onclick = () => switchTab("versions");
returnToCurrentButton.onclick = returnToCurrent;
closeTabButton.onclick = closeTab;
closeStayButton.onclick = () => {
  if (closeOverlay) closeOverlay.hidden = true;
};
versionTimeline.addEventListener("click", (event) => {
  const target = /** @type {HTMLElement} */ (event.target);
  const row = /** @type {HTMLElement | null} */ (target.closest(".version-row"));
  if (!row) return;
  const id = row.dataset.version;
  if (!id || id === "current") returnToCurrent();
  else viewVersion(id);
});
document.addEventListener("mousedown", (event) => {
  const target = /** @type {Node} */ (event.target);
  if (!moreMenu.hidden && !moreWrap.contains(target)) setMenuOpen(moreButton, moreMenu, false);
  if (!sendMenu.hidden && !sendActions.contains(target)) setMenuOpen(sendCaret, sendMenu, false);
  if (!topicMenu.hidden && !topicWrap.contains(target)) setMenuOpen(topicSwitch, topicMenu, false);
  if (!partMenu.hidden && !partWrap.contains(target)) setMenuOpen(partSwitch, partMenu, false);
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeMenus();
});
frame.addEventListener("load", () => {
  postToFrame({ type: "urek:setAnnotationMode", enabled: annotation && !ended });
  // Replay the pre-reload scroll position so hot reloads don't jump the artifact to the top.
  postToFrame({ type: "urek:restoreScroll", x: lastScroll.x, y: lastScroll.y });
});

initializeLayoutGate();

const events = new EventSource("/events/" + key);
events.addEventListener("reload", () => resetFrame());
events.addEventListener("chrome-reload", () => reloadAfterServerRestart());
events.addEventListener("agent-reply", (event) => addChat("agent", JSON.parse(event.data).text));
events.addEventListener("chat-sync", (event) => syncChat(JSON.parse(event.data).chat || []));
events.addEventListener("agent-presence", (event) => setAgentPresence(JSON.parse(event.data).state));
events.addEventListener("context-sync", (event) => setContext(JSON.parse(event.data)));

render();
renderContext();
initialChat.forEach((item) => addChat(item.role, item.text));
setAgentPresence("waiting");
