# Changelog

## 0.2.0

- Updated runtime dependency to `@pallattu/nano-agent` 0.3.0.
- Added `nanoAgent.contextRanking` (`semantic` or `length`) and `nanoAgent.promptLayout` (`priority` or `cache-aware`) settings.
- Wired `nanoAgent.maxRecentMessages`, `nanoAgent.contextRanking`, and `nanoAgent.promptLayout` across commands, chat participant, diagnostics, and reports.
- Fixed the generated GitHub Action workflow reference to use `jacob-git/nano-agent@v0`.

## 0.1.0

- Prepared Nano Agent for Visual Studio Marketplace publishing.
- Added Marketplace icon and polished package metadata.
- Kept the integration MCP-free for locked-down organization environments.
- Included the runtime `@pallattu/nano-agent` dependency in the packaged VSIX.
- Added diagnostics and output-channel logging for extension activation and Copilot Chat troubleshooting.
- Added commands for analyzing, compacting, fixture generation, CI workflow creation, diagnostics, and output logs.
