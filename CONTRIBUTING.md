# Contributing

Urek is a local HTML artifact review CLI for agent workflows.
Read `AGENTS.md` and the linked design document before changing behavior.

## Development

- Use Node 22+.
- Install dependencies with `pnpm install --frozen-lockfile`.
- Run `pnpm run check` before pushing.
- Do not remove upstream MIT license attribution.
- Do not hand-edit `CHANGELOG.md` or other generated release files.
- Keep generated skill output in sync with `pnpm run build:skill`.

## Review Standards

- Preserve the local-only HTML artifact review loop.
- Keep user-facing behavior centered on exact visual feedback, topic/part context, version snapshots, and concise review packets.
- Add focused tests for new behavior.
- Fix layout, lint, typecheck, and flaky test issues when they appear.

## Telemetry

Telemetry must stay anonymous and best-effort.
Users must be able to opt out with `UREK_TELEMETRY=0`.
