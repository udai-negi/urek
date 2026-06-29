# Itra Agent Instructions

## Project

Itra is a local HTML artifact review tool for agent workflows.
It is an independent repo that uses MIT-licensed `lavish-axi` code as an implementation reference and starting point.
It keeps the existing artifact review loop while adding topic organization, inline feedback, version snapshots, and concise change review packets.

Read the full product design before implementing or changing behavior:

- [Itra Design](docs/superpowers/specs/2026-06-29-itra-design.md)

## User Intent

Udai wants Itra to feel familiar to users of local HTML artifact review tools, but more refined and more useful for iterative agent collaboration.
The product should keep the proven local HTML artifact review workflow, then add the missing structure Udai wants when reviewing agent-generated artifacts.

The core problem to solve is that when an agent changes an artifact, the user cannot always see what changed clearly.
Itra must make the review loop obvious:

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
- Add Itra-specific topics, parts, versions, precise inline click-to-type feedback, and review packets.
- Use `itra` as the CLI name.
- Use `Itra Review` as the browser title.
- Use `.itra` and `~/.itra` for local and global state.
- Preserve required MIT license attribution from `lavish-axi` because this independent repo uses substantial MIT-licensed code from that project.

## Core Additions

### Topics

Itra must let the user or agent move to a new topic when the conversation shifts.
Examples: "Landing page", "Architecture plan", "Visual polish", "Risk section".
Feedback must be tagged with the active topic.

### Parts

Itra must let the user or agent start a new part inside a topic.
Examples: "Hero", "Pricing table", "Diagram", "Summary card".
Feedback must be tagged with the active part.

### Precise Inline Feedback

The most important interaction is click-to-type feedback.
The user should click exactly where they want a change, type their thought, and trust that the agent receives enough target context to understand the intended location.

Inline feedback should capture selector, stable path, nearby visible text, click coordinates, viewport coordinates, scroll position, topic, part, version, note text, selected text range if present, and a useful DOM snapshot.

### Version Snapshots

Itra must make "copy first, then improve" the default.
Before the agent edits an artifact in response to feedback, the workflow should snapshot the current version.
The browser should make previous versions available so the user can understand changes.

### Review Packets

After the agent changes an artifact, Itra should help generate a concise review packet.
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

Itra should make capable agents behave automatically by combining skill instructions, hook context, and CLI `next_step` output.

Agents should be guided to:

- Create or update HTML artifacts.
- Open them with `itra <file.html>`.
- Immediately run `itra poll <file.html>`.
- When feedback arrives, inspect topic, part, version, DOM snapshot, and precise target metadata.
- Run `itra snapshot <file.html>` before changing the artifact.
- Apply feedback to the intended location.
- Run `itra review <file.html>` after editing.
- Send a short review packet back through `itra poll <file.html> --agent-reply "<message>"`.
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

## CLI Expectations

Expected initial command surface:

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

Every command that participates in the review loop should return practical next-step guidance for agents.

## Development Notes

- Do not remove license notices or original copyright attribution.
- Do not hand-edit generated files.
- Keep long Markdown files to one full sentence per physical line.
- Prefer focused tests for new topic, part, version, inline note, and review packet behavior.
- Keep the implementation pragmatic and close to the copied upstream architecture unless a change is needed for Itra's product goals.
- Preserve existing test coverage while adding Itra-specific tests.
- Avoid broad refactors that do not directly support the Itra workflow.
