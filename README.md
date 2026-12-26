# OddSmith

Expected-value calculator for chained d6 rolls (hit → wound → save → damage → FNP), built for Warhammer 40k. Domain logic in pure TypeScript, React UI with state-derived results, developed with TDD.

**Live:** https://oddsmith-seven.vercel.app/

## Development workflow

This project is built with coding agents (OpenCode) under a workflow designed so that generated code is never trusted until it is verified. The agent definitions are versioned in [`.opencode/agents/`](.opencode/agents/):

| Agent | Role | Permissions |
| --- | --- | --- |
| `tester` | Writes and runs tests. Reports bugs **without fixing them**. | Read-only everywhere; edit only `test/**` |
| `implementer` | Executes confirmed changes. No exploring, no reviewing. | Read + edit + shell |
| `reviewer` | Reviews correctness, edge cases and conventions. | Read-only |

Why the split:

- **The tester cannot touch `src/`.** A test that can be edited to make itself pass is not a test. When a test fails, the tester reports the bug and the implementer fixes the code — never the other way around.
- **The reviewer cannot edit.** Findings are reported by severity; a human decides what to act on.
- **The implementer only executes confirmed changes.** Domain design and the decision of *what* to change stay with me.

Every change is gated by independent checks, run separately:

```bash
npm run test:run   # vitest
npm run lint       # oxlint
npm run build      # tsc -b && vite build (typecheck)
```

Passing tests and valid types are different things: a typo in a property name once passed the whole test suite and was only caught by the typechecker. The three gates are not redundant.

The full story is written up in [How I work with coding agents](https://luismontoto.dev/blog/how-i-work-with-coding-agents) and the [OddSmith devlog series](https://luismontoto.dev/blog?tag=oddsmith).

## Getting started

```bash
npm install
npm run dev        # development server
npm run test       # vitest watch mode
npm run test:run   # single test run
npm run lint
npm run build
```

## Project structure

- `src/domain/` — pure TypeScript: probability model and attack sequence resolution. No React.
- `src/components/` — controlled React components; results are derived from state on every render.
- `test/domain/` — Vitest suite for the domain layer.
