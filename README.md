# MCL for Visual Studio Code

`.mcl`ファイルのSyntax HighlightingとLanguage Server機能を提供するVisual Studio Code拡張です。診断、補完、定義への移動、Rename、ドキュメント整形を利用できます。

[Visual Studio Marketplaceからインストール](https://marketplace.visualstudio.com/items?itemName=walnuts1018.mcl-vscode) · [ソースコードとリリース](https://github.com/manifest-configuration-language/vscode)

[VS Code連携ガイド](https://mcl.walnuts.dev/integrations/#vs-code)

## 開発とパッケージ

`mise.toml`に指定されたツールをインストールしてから、検証とVSIXの作成を実行します。

```sh
mise install
pnpm install --frozen-lockfile
pnpm run compile
pnpm run test
pnpm run test:integration
pnpm run lint
pnpm run format:check
pnpm run package
```

`pnpm run package`は`dist/mcl-<version>.vsix`を作成します。

開発中は`pnpm run watch`で拡張本体とTextMate文法を継続的にビルドできます。
