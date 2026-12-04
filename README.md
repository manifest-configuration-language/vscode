# MCL for Visual Studio Code

MCL language support for `.mcl` files, including syntax highlighting, diagnostics, completion, navigation, rename, and formatting.

[Install from the Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=walnuts1018.mcl-vscode) · [Source and releases](https://github.com/manifest-configuration-language/vscode)

Install the [MCL CLI](https://github.com/manifest-configuration-language/mcl/releases/latest) and make `mcl` available on `PATH` to use language features.

## Settings and commands

See the [MCL integration guide](https://mcl.walnuts.dev/integrations/) for CLI configuration, workspace behavior, and platform-specific settings.

The extension starts `mcl lsp` by default. Set `mcl.server.args` to change its arguments, or set `mcl.trace.server` to `messages` or `verbose` to log LSP traffic.

- `MCL: Restart Language Server` restarts the language server.
- `MCL: Show Language Server Output` opens the `MCL Language Server` output channel.

## Development and packaging

Install the tools from `mise.toml`, including the MCL CLI required by the integration test, then run the checks and package the VSIX:

```sh
mise install
pnpm install
pnpm run test
pnpm run test:integration
pnpm run lint
pnpm run format:check
pnpm run package
```

The package command creates `dist/mcl-<version>.vsix`. In VS Code, choose **Install from VSIX...** from the Extensions view menu and select that file.
