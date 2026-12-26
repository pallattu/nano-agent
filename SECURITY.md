# Security Policy

## Scope

This policy covers:

- Core TypeScript package and CLI (`src/`)
- GitHub Action (`action.yml`)
- VS Code extension (`extensions/vscode`)

Support status: This project is maintained as a personal, noncommercial open-source initiative under the Pallattu name on a best-effort basis with no formal SLA.

## Reporting a Vulnerability

Do **not** open a public GitHub issue for suspected security vulnerabilities.

- **Preferred:** Use **Security -> Report a vulnerability** on GitHub (`https://github.com/pallattu/nano-agent/security/advisories/new`).
- **Include:** Affected package, version, or commit, minimal reproduction steps using synthetic data, expected vs. actual behavior, and potential impact.
- **Do not include:** Credentials, API keys, tokens, session cookies, or real user data.

## Safe Testing Rules

- Only test against local instances or systems you own.
- Never include real LLM API keys, repository secrets, or sensitive prompt payloads in issues or advisories.
