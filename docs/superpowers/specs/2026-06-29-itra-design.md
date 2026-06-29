# Itra Design

## Purpose

Itra is a local HTML artifact review tool for agent workflows.
It is an independent repo that uses MIT-licensed `lavish-axi` code as an implementation reference and starting point.
It keeps the existing artifact review loop while adding better topic organization, inline feedback, version snapshots, and concise change review packets.

The core loop is:

```txt
agent creates HTML -> user reviews visually -> user annotates or comments -> agent polls feedback -> agent snapshots current version -> agent edits -> Itra shows what changed -> repeat
```

## Baseline

Itra keeps the full existing local HTML artifact review feature set:

- Open local HTML artifacts in a browser.
- Render artifacts in an iframe through a local server.
- Let users annotate elements and selected text.
- Let users write general feedback in a side panel.
- Let agents poll for queued feedback.
- Return DOM snapshots and target metadata to the agent.
- Live reload the artifact when the file changes.
- Preserve scroll position across reloads.
- Report layout warnings for horizontal overflow, clipped text, and overlapping text.
- Provide browser controls for reload, copy path, copy DOM snapshot, send feedback, send and end session, and end session.
- Provide playbooks, design fallback guidance, optional session hooks, and local-only state.

## Naming

- Product name: Itra.
- CLI binary: `itra`.
- Package name: `itra-axi` unless a scoped package is chosen later.
- Browser title: `Itra Review`.
- Skill name: `itra`.
- Local state directory: `.itra`.
- Global state directory: `~/.itra`.

## License And Attribution

The implementation will use substantial MIT-licensed code from `lavish-axi`.
The repository must retain the MIT license notice and original copyright attribution.
Itra can rename product surfaces, documentation, commands, and UI copy, but it must not remove required license attribution.

## Architecture

Itra keeps the same high-level architecture:

- `itra` CLI starts or reuses a local background server.
- The server opens a browser review UI for a local HTML file.
- The artifact renders inside a sandboxed iframe.
- A small injected SDK enables feedback capture, annotations, DOM snapshots, layout checks, and queued prompts.
- `itra poll <file>` waits for user feedback or layout warnings and returns structured output to the agent.
- File watching live-reloads the artifact after edits.
- State is stored locally.

Itra adds four core session concepts:

- `topic`: a named discussion area, such as "Landing page", "Architecture plan", or "Visual polish".
- `part`: a focused section inside a topic, such as "Hero", "Risk table", or "Diagram".
- `version`: a saved copy of the artifact at a point in time.
- `review_packet`: a concise agent/developer summary after a revision.

Each feedback item includes the current topic, part, and version.

## Topics And Parts

Users and agents can move the review into a new topic or part without flattening everything into one long conversation.

Required behavior:

- A session always has an active topic and active part.
- Opening a new session creates a default topic and part if none exist.
- Users can create and switch topics in the browser UI.
- Users can create and switch parts in the browser UI.
- Agents can create and switch topics or parts from the CLI.
- Feedback records the active topic and part at the moment it is sent.
- Poll output tells the agent which topic and part the feedback belongs to.

## Precise Inline Feedback

Itra makes click-to-type feedback the default interaction.
The user should be able to click almost anywhere in the artifact, type a note, and have the agent receive enough context to know exactly where the user intended the change.

Each inline note should capture:

- Element selector.
- Stable element path.
- Visible text around the clicked spot.
- Click coordinates relative to the target element.
- Viewport coordinates.
- Scroll position.
- Topic.
- Part.
- Version.
- DOM snapshot around the target.
- Typed user note.
- Optional selected text range when the user highlights text first.

Browser behavior:

- The user clicks a spot in the artifact.
- Itra opens a small inline note composer near that spot.
- The user types feedback.
- Pressing Enter or clicking Send queues the note.
- The note appears as a pinned marker in the artifact and in the side panel.
- `itra poll <file>` returns the note with precise target metadata.

## Versioning

Itra makes "copy first, then improve" the default workflow.

Required behavior:

- `itra snapshot <file>` saves the current HTML as a versioned copy.
- `itra revise <file>` can snapshot first, then mark the next reload as a new version.
- Browser UI exposes version history.
- Users can switch between versions.
- Users can view a before/after comparison for the current part.
- Poll output includes current topic, part, and version.
- Snapshots should live in local Itra state rather than modifying the artifact directory unless a future design chooses export behavior.

## Review Packets

After the agent edits an artifact, Itra should help produce a concise review packet.
This packet is for the developer or user to understand the high-level change without reading the whole HTML diff.

Example format:

```txt
Itra Review Packet
Artifact: landing-plan.html
Topic: Landing page
Part: Hero section
Version: v3 -> v4

Changed:
- Tightened hero copy.
- Reworked CTA layout.
- Fixed layout warning around mobile overflow.

Checks:
- [x] Previous version retained
- [x] Feedback target preserved
- [x] Layout warnings checked
- [x] Text overflow checked
- [x] Review summary generated

Inspect:
- Hero section CTA alignment
- Mobile heading wrap
```

The review packet is generated by `itra review <file>`.
The agent can pass a short version back into the browser with `itra poll <file> --agent-reply "<packet>"`.

## CLI

Initial commands:

```sh
itra <file.html>
itra poll <file.html>
itra end <file.html>
itra stop
itra topic new <file.html> "Topic name"
itra part new <file.html> "Part name"
itra snapshot <file.html>
itra revise <file.html>
itra review <file.html>
itra playbook [id]
itra design
itra setup hooks
itra server
```

The CLI reinforces the workflow through structured `next_step` output.
After feedback arrives, the next step should tell the agent to snapshot, edit, review, reply, and continue polling.

## Browser UI

The browser chrome includes:

- Topic selector.
- New topic control.
- Part selector.
- New part control.
- Version selector.
- Before/after view.
- Inline note pins.
- Side conversation panel.
- Send feedback.
- Send and end session.
- Copy artifact path.
- Reload artifact.
- Copy DOM snapshot.
- End session.

The UI should make inline click-to-type notes the default path while keeping existing element annotation and selected text feedback.

## Agent Automation

Itra uses the same instruction-driven automation model:

- Installable agent skill.
- Optional session-start hooks.
- CLI home output with usage guidance.
- Command output that includes explicit `next_step` instructions.
- Poll output that tells the agent what to do next.

The Itra skill tells agents:

- Use Itra when an HTML artifact needs visual review, annotation, or iterative feedback.
- Create artifacts under `.itra/artifacts/` unless the user gives another path.
- Open review with `itra <file.html>`.
- Immediately run `itra poll <file.html>` and wait for feedback.
- When feedback arrives, read the topic, part, version, target metadata, DOM snapshot, and user prompt.
- Before editing the artifact, run `itra snapshot <file.html>`.
- Apply the feedback.
- Run `itra review <file.html>` to generate the change review packet.
- Reply inside the browser with `itra poll <file.html> --agent-reply "<short review packet>"`.
- Keep polling until the user ends the session.
- If the user asks for a new topic or part, run the matching Itra command before continuing.
- If layout warnings appear, fix them before asking the user to inspect the artifact.

## Testing

The implementation should preserve the upstream test posture and add focused tests for Itra behavior.

Required coverage:

- CLI command normalization for `itra`.
- Rebranded package/bin metadata.
- Session store topic, part, version, and review packet behavior.
- Snapshot creation and version incrementing.
- Poll output includes topic, part, and version context.
- Inline note target metadata normalization.
- Browser queue behavior for pinned notes.
- Review packet output format.
- Existing server, live reload, annotation, layout warning, and hook behavior still pass.

## Out Of Scope For V1

- Cloud sync.
- Multi-user collaboration.
- Real code repository diff understanding.
- Hosted deployment.
- Authentication.
- Editing non-HTML artifacts directly.
