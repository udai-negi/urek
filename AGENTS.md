# Urek Agent Instructions

## Project

Urek is a local HTML artifact review tool for agent workflows.
It is an independent repo built from MIT-licensed local artifact review code as an implementation reference and starting point.
It keeps the existing artifact review loop while adding topic organization, inline feedback, version snapshots, and concise change review packets.

Read the full product design before implementing or changing behavior:

- [Urek Design](docs/superpowers/specs/2026-06-29-urek-design.md)

## User Intent

Udai wants Urek to feel familiar to users of local HTML artifact review tools, but more refined and more useful for iterative agent collaboration.
The product should keep the proven local HTML artifact review workflow, then add the missing structure Udai wants when reviewing agent-generated artifacts.

The core problem to solve is that when an agent changes an artifact, the user cannot always see what changed clearly.
Urek must make the review loop obvious:

```txt
agent creates artifact -> user points at exact spot -> user writes thought -> agent understands location -> agent snapshots before changing -> agent improves artifact -> user sees a concise review of what changed
```

This project is not trying to become a generic code review tool in v1.
It is focused on HTML artifact review.

## Product Baseline

- Keep the existing local HTML artifact review feature set as the baseline.
- Preserve the local-only browser review model.
- Preserve annotation, selected text feedback, side-panel messages, DOM snapshots, layout warnings, live reload, playbooks, design guidance, hooks, and long polling.
- Preserve the agent automation model where the CLI and skill tell the agent exactly what to do next.
- Add Urek-specific topics, parts, versions, precise inline click-to-type feedback, and review packets.
- Use `urek` as the CLI name.
- Use `Urek Review` as the browser title.
- Use `.urek` and `~/.urek` for local and global state.
- Preserve required MIT license attribution because this independent repo uses substantial MIT-licensed source code.

## Core Additions

### Topics

Urek must let the user or agent move to a new topic when the conversation shifts.
Examples: "Landing page", "Architecture plan", "Visual polish", "Risk section".
Feedback must be tagged with the active topic.

### Parts

Urek must let the user or agent start a new part inside a topic.
Examples: "Hero", "Pricing table", "Diagram", "Summary card".
Feedback must be tagged with the active part.

### Precise Inline Feedback

The most important interaction is click-to-type feedback.
The user should click exactly where they want a change, type their thought, and trust that the agent receives enough target context to understand the intended location.

Inline feedback should capture selector, stable path, nearby visible text, click coordinates, viewport coordinates, scroll position, topic, part, version, note text, selected text range if present, and a useful DOM snapshot.

### Version Snapshots

Urek must make "copy first, then improve" the default.
Before the agent edits an artifact in response to feedback, the workflow should snapshot the current version.
The browser should make previous versions available so the user can understand changes.

### Review Packets

After the agent changes an artifact, Urek should help generate a concise review packet.
The packet should tell the developer what happened at a high level without requiring them to inspect the whole HTML file.

The review packet should cover:

- Artifact name.
- Topic and part.
- Version transition.
- What changed.
- What checks were followed.
- What the user should inspect next.
- Any remaining risk or uncertainty.

## Agent Automation Requirements

Urek should make capable agents behave automatically by combining skill instructions, hook context, and CLI `next_step` output.

Agents should be guided to:

- Create or update HTML artifacts.
- Open them with `urek <file.html>`.
- Immediately run `urek poll <file.html>`.
- When feedback arrives, inspect topic, part, version, DOM snapshot, and precise target metadata.
- Run `urek snapshot <file.html>` before changing the artifact.
- Apply feedback to the intended location.
- Run `urek review <file.html>` after editing.
- Send a short review packet back through `urek poll <file.html> --agent-reply "<message>"`.
- Continue polling until the user ends the session.
- Create or switch topics and parts when the user asks.
- Fix layout warnings before asking the user to review again.

## UX Expectations

The user should never feel lost in a long flat review thread.
The browser UI should make the current topic, part, and version visible.
The UI should make it easy to create a new topic or part when the discussion shifts.
The UI should make exact feedback feel seamless: click, type, send.
The UI should make before and after states easy to inspect.
The side panel should remain concise and useful, not noisy.

## Browser Surface

The browser chrome surfaces the Urek-specific context that the store already tracks: topics, parts, versions, and the latest review packet.
The top bar shows a `Topic ▸ Part` breadcrumb plus an active version chip next to the `Urek Review` wordmark.
The topic and part controls are dropdowns that both switch the active selection and create a new topic or part inline, so the user never has to leave the browser to reorganize the review.
The right panel is split into a `Conversation` tab (the existing chat, composer, and annotation pills) and a `Versions` tab.
The `Versions` tab renders a snapshot timeline plus the latest review packet card; selecting a snapshot loads that version into the artifact frame read-only behind a "Return to current" banner.
Historical versions are served without the artifact SDK, so they are inert and cannot annotate or post feedback.
A close control in the top bar dismisses the review tab and returns the user to the terminal without ending the session, so reopening with `urek <file.html>` brings the same review back; this is distinct from "End session", which terminates the review.
All of this updates live: when the agent runs `urek topic new`, `urek part new`, `urek snapshot`, or `urek review` from the CLI, the breadcrumb, timeline, and review card refresh without a manual reload.

The browser talks to the server through a small set of context endpoints, all of which reuse the existing session store methods:

- `POST /api/:key/topics` with `{ name }` creates and activates a topic.
- `POST /api/:key/parts` with `{ name }` creates and activates a part in the active topic.
- `POST /api/:key/active` with `{ topic_id?, part_id?, version_id? }` switches the active selection.
- `GET /api/:key/versions/:id` returns the stored snapshot HTML for read-only viewing.
- `GET /api/:key/review` returns the persisted latest review packet.

Live context updates ride a new `context-sync` Server-Sent Event on `/events/:key`; the server also sends `context-sync` on connect and watches the shared `state.json` so CLI-driven changes reach open browsers.
The wordmark is set in Instrument Serif, self-hosted at `/chrome-fonts/wordmark.woff2` under the SIL Open Font License (see `src/chrome-fonts/OFL.txt`), and falls back to the serif stack when the font is unavailable.

## CLI Expectations

Expected initial command surface:

```sh
urek <file.html>
urek poll <file.html>
urek end <file.html>
urek stop
urek topic new <file.html> "Topic name"
urek part new <file.html> "Part name"
urek snapshot <file.html>
urek revise <file.html>
urek review <file.html>
urek playbook [id]
urek design
urek setup hooks
urek server
```

Every command that participates in the review loop should return practical next-step guidance for agents.

## Development Notes

- Do not remove license notices or original copyright attribution.
- Do not hand-edit generated files.
- Keep long Markdown files to one full sentence per physical line.
- Prefer focused tests for new topic, part, version, inline note, and review packet behavior.
- Keep the implementation pragmatic and close to the copied upstream architecture unless a change is needed for Urek's product goals.
- Preserve existing test coverage while adding Urek-specific tests.
- Avoid broad refactors that do not directly support the Urek workflow.
