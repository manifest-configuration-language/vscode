# MCL for Visual Studio Code

`.mcl`ファイルのSyntax HighlightingとLanguage Server機能を提供するVisual Studio Code拡張です。診断、補完、定義への移動、Rename、ドキュメント整形を利用できます。

[Visual Studio Marketplaceからインストール](https://marketplace.visualstudio.com/items?itemName=walnuts1018.mcl-vscode) · [ソースコードとリリース](https://github.com/manifest-configuration-language/vscode)

[MCL CLI](https://github.com/manifest-configuration-language/mcl/releases/latest)をインストールし、`mcl`コマンドをPATHから実行できるようにしてください。

## 設定とコマンド

[MCLの連携ガイド](https://mcl.walnuts.dev/integrations/)ではCLIの設定、Workspaceの動作、OSごとの設定を説明しています。

Language Serverは`mcl lsp`で起動します。起動引数を変更するには`mcl.server.args`を、LSP通信を記録するには`mcl.trace.server`を`messages`または`verbose`に設定してください。

- `MCL: Restart Language Server`でLanguage Serverを再起動できます。
- `MCL: Show Language Server Output`で`MCL Language Server`出力チャンネルを表示できます。

## 開発とパッケージ

統合テストで使うMCL CLIを含め、`mise.toml`に指定されたツールをインストールしてから、検証とVSIXの作成を実行します。

```sh
mise install
pnpm install
pnpm run test
pnpm run test:integration
pnpm run lint
pnpm run format:check
pnpm run package
```

`pnpm run package`は`dist/mcl-<version>.vsix`を作成します。VS CodeのExtensionsビューのメニューから「Install from VSIX...」を選び、このファイルを指定してください。
