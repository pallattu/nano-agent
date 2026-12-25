# AGENTS.md: Nano Agent

## Overview
Nano Agent (`@pallattu/nano-agent`) is a lightweight TypeScript runtime, CLI, and composite GitHub Action for building AI workflows with strict input-token budgets, compact working memory, semantic context ranking, cache-aware prompt layouts, and cheap-first model escalation.

## Commands
- `npm run build`: Compile `src/` to `dist/` with TypeScript (`tsc`).
- `npm test`: Build and run all unit tests with Node's test runner (`node --test tests/*.test.mjs`).
- `npm run test:vscode`: Build core, type-check, and run unit tests for `extensions/vscode`.
- `npm run package:vscode`: Build core and package `extensions/vscode/nano-agent-vscode-<version>.vsix`.
- `npm run demo`: Build and run the refund demo (`examples/refund-demo.mjs`).
- `npm run benchmark`: Build and run fixture benchmarks (`examples/benchmark.mjs`).
- `npm pack --dry-run`: Inspect the npm package tarball contents.

## Repository Layout
- `src/`: Core runtime (`context.ts`, `agent.ts`, `memory.ts`, `ranking.ts`, `validator.ts`, `tokenizer.ts`, `adapters.ts`, `pricing.ts`, `cli.ts`, `types.ts`, `index.ts`).
- `extensions/vscode/`: Companion VS Code extension (`Pallattu.nano-agent-vscode`), bundled with `esbuild` and packaged via `vsce package --no-dependencies`.
- `benchmarks/fixtures/`: JSON benchmark fixtures.
- `examples/`: Runnable provider and GitHub Action examples.
- `site/`: Static interactive demo hosted at `https://nano-agent.pages.dev`.
- `tests/`: Unit and CLI test suites (`*.test.mjs`).
- `action.yml`: Composite GitHub Action (`uses: pallattu/nano-agent@v0`).

## Architecture Guardrails
- Keep zero runtime dependencies (`openai` stays an optional peer dependency).
- Preserve strict TypeScript (`"module": "NodeNext"`, `"verbatimModuleSyntax": true`): use `.js` extensions on relative imports and `import type` for type-only imports.
- Keep context compaction, ranking, token estimation, and validation deterministic and offline-first (no required API keys).
- Always run `npm test`, `npm run demo`, and `npm run benchmark` before cutting a release.

## VS Code Extension & Plugin Publishing Defaults
- Visual Studio Marketplace / Open VSX publisher: `Pallattu`
- npm scope: `@pallattu`, GitHub owner: `pallattu`, license: `MIT`
- Package VSIX releases with `npx --yes @vscode/vsce package` (`--no-dependencies` when bundled) for manual upload or tag-based CI publishing.

## Legal, Privacy, Security, and Release Governance

Cross-reference central governance standards in `pallattu/pallattu-governance` (private repository).

- **Assess impact on feature changes:** Whenever introducing or modifying features that affect data collection, logs, cookies, OAuth/auth, AI or external APIs, third-party dependencies, bundled fonts/icons/assets, hosted endpoints, UI legal copy, or network/system privileges, assess the privacy, security, licensing, and legal implications before merging.
- **Brand and operator accuracy:** Keep brand separation between **Pallattu** (`pallattu.dev`, open-source software and technology projects) and **Kootayma** (`kootayma.com`, Christian community applications). Both are personal, noncommercial initiatives operated by Jacob George, not registered legal entities (never describe either as an LLC, corporation, or registered nonprofit).
- **Strict constraints:** Preserve existing licenses and copyright notices verbatim. Do not introduce monetization, advertisements, or donations. Do not introduce inaccurate privacy claims. Verify legal and privacy documentation for accuracy against runtime behavior before publishing.
- **Pre-release verification:** Before cutting a release or deploying user-facing changes, verify legal, privacy, security, and licensing documentation against `RELEASE-CHECKLIST.md` in `pallattu/pallattu-governance`.
- **Repository note:** Preserve MIT licensing across the package and `extensions/vscode`. Do not log or commit user API keys or real prompt payloads.
