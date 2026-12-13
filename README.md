# MCL for Visual Studio Code

`.mcl`ファイルのSyntax HighlightingとLanguage Server機能を提供するVisual Studio Code拡張です。診断、補完、定義への移動、Rename、ドキュメント整形を利用できます。

[Visual Studio Marketplaceからインストール](https://marketplace.visualstudio.com/items?itemName=walnuts1018.mcl-vscode) · [ソースコードとリリース](https://github.com/manifest-configuration-language/vscode)

[VS Code連携ガイド](https://mcl.walnuts.dev/integrations/#vs-code)

## プロジェクトの編集

MCL CLI 0.7系と同じLanguage packageからTextMate文法をビルドします。CLIは別途インストールし、PATHにない場合は `mcl.server.path` を設定してください。拡張は `mcl lsp` に診断、補完、定義への移動、整形を委譲します。CLIの差し替え後は **MCL: Restart Language Server** で再起動できます。

- `manifest` はDeployment全体、`resource` は `emit` や `let ... =` に続くResource式を補完します。
- `include` は別ファイルと引数を指定します。パスから定義へ移動できます。
- `update` は `with:` 内で単一のList要素を選択する式です。

ロック済み依存を使うプロジェクトでは、補完を使う前にプロジェクトルートで `mcl fetch --all --locked` を実行します。エディターがロックを自動更新することはありません。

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
