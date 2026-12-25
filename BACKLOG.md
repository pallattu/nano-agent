# Nano Agent Backlog

Legal, privacy, security, and release-governance items for `pallattu/nano-agent`.

Cross-reference central standards and draft templates in `pallattu/pallattu-governance` (private repository).

## Legal, Privacy, Security, and Release Governance

- [x] **`NA-01` [P1] Document AI/LLM data-flow privacy and user responsibility** *(Added privacy, API key, and output disclaimer section to `README.md`.)*
  - Clarify in `README.md` that users supply their own model API keys, explain what context packets are sent to third-party LLM providers, warn against sending secrets or regulated data in prompts, and disclaim AI-output accuracy and liability (personal noncommercial MIT project).
- [x] **`NA-02` [P1] Add `SECURITY.md` vulnerability disclosure policy** *(Added root `SECURITY.md`.)*
  - Add root `SECURITY.md` based on `pallattu/pallattu-governance/templates/SECURITY-DISCLOSURE-TEMPLATE.md` covering API key handling, prompt/tool execution boundaries, `action.yml`, and `extensions/vscode`.
- [x] **`NA-03` [P1] Verify VS Code extension privacy/telemetry disclosure and packaged license** *(Updated `extensions/vscode/README.md` and verified MIT `LICENSE`.)*
  - Confirm `extensions/vscode` makes no undeclared network calls, accurately describes telemetry/privacy in Marketplace and Open VSX metadata, and bundles `LICENSE` inside the packaged `.vsix`.
- [x] **`NA-04` [P2] Complete governance release checklist** *(Verified MIT `LICENSE`, `SECURITY.md`, and privacy disclosures.)*
  - Run `pallattu/pallattu-governance/RELEASE-CHECKLIST.md` before npm, GitHub Action, and VSIX releases.
