# Release Process

Nano Agent for VS Code publishes to the Visual Studio Marketplace from GitHub Actions (`jacob-git/nano-agent`) when a `vscode-v*` tag is pushed, or manually from a packaged `.vsix` file.

## One-time setup

Add the Marketplace publishing token as a GitHub Actions secret on `jacob-git/nano-agent`:

```sh
gh secret set VSCE_PAT --repo jacob-git/nano-agent
```

Paste a Visual Studio Marketplace / Azure DevOps Personal Access Token that can publish extensions for the `Pallattu` publisher.

## Publish a new version

1. Update `version` in `extensions/vscode/package.json` and `extensions/vscode/package-lock.json`.
2. Update `extensions/vscode/CHANGELOG.md`.
3. From the repository root, run:

```sh
npm test
npm run test:vscode
npm run package:vscode
```

4. Commit and push the release prep.
5. Create and push a matching tag:

```sh
git tag vscode-v0.2.0
git push origin main
git push origin vscode-v0.2.0
```

The `Publish VS Code Extension` workflow packages and publishes `extensions/vscode/nano-agent-vscode-<version>.vsix` from that tag.
