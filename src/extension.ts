import * as vscode from "vscode";
import { LanguageClient, RevealOutputChannelOn, State } from "vscode-languageclient/node";
import {
  createMCLDocumentSelector,
  resolveMiseServerPath,
  resolveServerPath,
  shouldResolveWithMise,
  shouldRestartForWorkspaceFolderChange,
} from "./extensionUtilities.mjs";

const CONFIGURATION_SECTION = "mcl";
const OUTPUT_CHANNEL_NAME = "MCL Language Server";
const MCL_CLI_INSTALL_URL =
  "https://github.com/manifest-configuration-language/mcl/releases/latest";

let client: LanguageClient | undefined;
let clientServerPath: string | undefined;
let outputChannel: vscode.LogOutputChannel | undefined;
let languageClientQueue: Promise<void> = Promise.resolve();
let deactivating = false;

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  deactivating = false;
  outputChannel = vscode.window.createOutputChannel(OUTPUT_CHANNEL_NAME, { log: true });
  context.subscriptions.push(outputChannel);

  context.subscriptions.push(
    vscode.commands.registerCommand("mcl.restartLanguageServer", async () => {
      const restarted = await enqueueLanguageClientOperation(restartLanguageClient);
      if (restarted) {
        outputChannel?.appendLine("MCL Language Serverを再起動しました。");
      }
    }),
    vscode.commands.registerCommand("mcl.showLanguageServerOutput", () => {
      outputChannel?.show(true);
    }),
    vscode.workspace.onDidChangeConfiguration(async (event) => {
      if (
        event.affectsConfiguration("mcl.server.path") ||
        event.affectsConfiguration("mcl.server.args")
      ) {
        await enqueueLanguageClientOperation(restartLanguageClient);
      }
    }),
    vscode.workspace.onDidChangeWorkspaceFolders(() => {
      return enqueueLanguageClientOperation(async () => {
        let serverPath: string | undefined;
        try {
          serverPath = getConfiguredServerPath();
        } catch {
          serverPath = undefined;
        }
        if (!shouldRestartForWorkspaceFolderChange(clientServerPath, serverPath)) {
          return false;
        }
        return restartLanguageClient();
      });
    }),
  );

  await enqueueLanguageClientOperation(startLanguageClient);
}

export async function deactivate(): Promise<void> {
  deactivating = true;
  await enqueueLanguageClientOperation(async () => {
    const activeClient = client;
    client = undefined;
    clientServerPath = undefined;
    if (activeClient) {
      await activeClient.stop();
    }
    return true;
  });
}

async function startLanguageClient(): Promise<boolean> {
  if (deactivating) {
    return false;
  }

  if (client && client.state !== State.Stopped) {
    return true;
  }

  let configuredCommand: string;
  try {
    configuredCommand = getConfiguredServerPath();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    outputChannel?.appendLine(`MCL Language Serverのpathを解決できませんでした: ${message}`);
    void notifyWithoutBlocking(
      () => vscode.window.showErrorMessage(message),
      "MCL Language Serverのpath解決エラーを通知できませんでした",
    );
    return false;
  }
  const workspaceFolderPath = getSingleWorkspaceFolderPath();
  // VSCodeは起動時にホームやルートディレクトリでシェル環境を取り込むため、
  // miseがグローバルのmclディレクトリをshimsより前のPATHへ設定することがある。
  // デフォルト設定のmclをそのまま起動するとワークスペースのmise.tomlのバージョンが
  // 選ばれず構文エラーになるため、ワークスペースをcwdにしてmise whichで解決する。
  const command = shouldResolveWithMise(configuredCommand, workspaceFolderPath)
    ? ((await resolveMiseServerPath(workspaceFolderPath)) ?? configuredCommand)
    : configuredCommand;
  const args = vscode.workspace
    .getConfiguration(CONFIGURATION_SECTION)
    .get<string[]>("server.args", ["lsp"]);
  const serverOptions = {
    command,
    args,
    ...(workspaceFolderPath ? { options: { cwd: workspaceFolderPath } } : {}),
  };
  const clientOptions = {
    documentSelector: createMCLDocumentSelector(),
    synchronize: { configurationSection: CONFIGURATION_SECTION },
    outputChannel,
    revealOutputChannelOn: RevealOutputChannelOn.Error,
    initializationOptions: {},
  };

  client = new LanguageClient("mcl", "MCL Language Server", serverOptions, clientOptions);

  try {
    await client.start();
    clientServerPath = configuredCommand;
    const version = client.initializeResult?.serverInfo?.version;
    outputChannel?.appendLine(
      `MCL Language Serverを起動しました${version ? ` (version ${version})` : ""}: ${command} ${args.join(" ")}`,
    );
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    outputChannel?.appendLine(`MCL Language Serverを起動できませんでした: ${message}`);
    const commandNotFound =
      (error instanceof Error && "code" in error && error.code === "ENOENT") ||
      /\bspawn .+ ENOENT\b/.test(message);
    client = undefined;
    clientServerPath = undefined;
    if (commandNotFound) {
      void notifyWithoutBlocking(async () => {
        const selection = await vscode.window.showErrorMessage(
          "MCL CLIが見つかりません。CLIをインストールしてPATHを確認してください。",
          "CLIをインストール",
        );
        if (selection === "CLIをインストール") {
          await vscode.env.openExternal(vscode.Uri.parse(MCL_CLI_INSTALL_URL));
        }
      }, "MCL CLIの起動エラーを通知できませんでした");
    } else {
      void notifyWithoutBlocking(
        () =>
          vscode.window.showErrorMessage(
            "MCL Language Serverを起動できませんでした。設定 mcl.server.path と実行環境を確認してください。",
          ),
        "MCL Language Serverの起動エラーを通知できませんでした",
      );
    }
    return false;
  }
}

async function notifyWithoutBlocking(
  notify: () => Thenable<unknown>,
  failureMessage: string,
): Promise<void> {
  try {
    await notify();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    outputChannel?.appendLine(`${failureMessage}: ${message}`);
  }
}

async function restartLanguageClient(): Promise<boolean> {
  if (deactivating) {
    return false;
  }

  const activeClient = client;
  client = undefined;
  clientServerPath = undefined;
  if (activeClient) {
    await activeClient.stop();
  }
  return startLanguageClient();
}

function getSingleWorkspaceFolderPath(): string | undefined {
  const workspaceFolders = vscode.workspace.workspaceFolders ?? [];
  return workspaceFolders.length === 1 ? workspaceFolders[0].uri.fsPath : undefined;
}

function getConfiguredServerPath(): string {
  const configuration = vscode.workspace.getConfiguration(CONFIGURATION_SECTION);
  return resolveServerPath(
    configuration.get<string>("server.path", "mcl").trim() || "mcl",
    getSingleWorkspaceFolderPath(),
  );
}

function enqueueLanguageClientOperation(operation: () => Promise<boolean>): Promise<boolean> {
  const result = languageClientQueue.then(operation);
  languageClientQueue = result
    .catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      outputChannel?.appendLine(
        `MCL Language Serverのライフサイクル操作に失敗しました: ${message}`,
      );
      return false;
    })
    .then(() => undefined);
  return result.catch(() => false);
}
