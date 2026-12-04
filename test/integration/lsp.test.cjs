const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const vscode = require("vscode");

suite("MCL language server", () => {
  test("publishes diagnostics and formats an MCL document", async () => {
    const workspace = vscode.workspace.workspaceFolders?.[0];
    assert.ok(workspace, "The integration test requires a workspace folder");
    assert.equal(vscode.workspace.workspaceFolders.length, 2);
    const configuration = vscode.workspace.getConfiguration("mcl", workspace.uri);
    const invalidPath = path.join(workspace.uri.fsPath, `test/.lsp-${process.pid}.mcl`);
    const formatPath = path.join(workspace.uri.fsPath, `test/.format-${process.pid}.mcl`);
    const languageFeaturesPath = path.join(
      workspace.uri.fsPath,
      `test/.language-features-${process.pid}.mcl`,
    );
    const invalidUri = vscode.Uri.file(invalidPath);
    const formatUri = vscode.Uri.file(formatPath);
    const languageFeaturesUri = vscode.Uri.file(languageFeaturesPath);
    try {
      await verifyWorkspaceFolderRecovery(workspace, invalidPath);
      const extension = vscode.extensions.getExtension("walnuts1018.mcl-vscode");
      assert.ok(extension, "The MCL extension must be available in the test host");
      await extension.activate();

      await fs.writeFile(invalidPath, "let value = missing\nemit value\n", "utf8");
      const document = await vscode.workspace.openTextDocument(invalidUri);
      assert.equal(document.languageId, "mcl");

      await waitForDiagnostics(invalidUri, (current) =>
        current.some(
          (diagnostic) =>
            diagnostic.code === "MCL-UNDEFINED" && diagnostic.message.includes("undefined name"),
        ),
      );

      await fs.writeFile(formatPath, 'let value =\n    key: "ok"\nemit value\n', "utf8");
      const diagnosticsPublished = waitForDiagnosticPublication(formatUri);
      const formatDocument = await vscode.workspace.openTextDocument(formatUri);
      await diagnosticsPublished;

      const formatEdits = await vscode.commands.executeCommand(
        "vscode.executeFormatDocumentProvider",
        formatUri,
        { tabSize: 2, insertSpaces: true },
      );
      assert.ok(Array.isArray(formatEdits) && formatEdits.length > 0, "Expected a format edit");

      const formatEdit = new vscode.WorkspaceEdit();
      formatEdit.set(formatUri, formatEdits);
      await vscode.workspace.applyEdit(formatEdit);
      assert.equal(formatDocument.getText(), 'let value =\n  key: "ok"\nemit value\n');

      await fs.writeFile(languageFeaturesPath, 'let app = "sample"\nemit app\n', "utf8");
      const languageFeaturesDocument = await vscode.workspace.openTextDocument(languageFeaturesUri);
      const completions = await vscode.commands.executeCommand(
        "vscode.executeCompletionItemProvider",
        languageFeaturesUri,
        new vscode.Position(1, 8),
      );
      const completionItems = Array.isArray(completions) ? completions : (completions?.items ?? []);
      assert.ok(
        completionItems.some((completion) => completion.label === "app"),
        "Expected the language server to complete the current document definition",
      );

      const definitions = await vscode.commands.executeCommand(
        "vscode.executeDefinitionProvider",
        languageFeaturesUri,
        new vscode.Position(1, 6),
      );
      assert.ok(
        Array.isArray(definitions) && definitions.length > 0,
        "Expected a definition location",
      );
      assert.equal(definitions[0].uri.toString(), languageFeaturesUri.toString());
      assert.equal(definitions[0].range.start.line, 0);

      const renameEdit = await vscode.commands.executeCommand(
        "vscode.executeDocumentRenameProvider",
        languageFeaturesUri,
        new vscode.Position(1, 6),
        "service",
      );
      assert.ok(renameEdit instanceof vscode.WorkspaceEdit, "Expected a workspace edit for rename");
      const renamedReferences = renameEdit.entries().flatMap(([, edits]) => edits);
      assert.equal(renamedReferences.length, 2);
      assert.ok(renamedReferences.every((edit) => edit.newText === "service"));
      assert.equal(languageFeaturesDocument.getText(), 'let app = "sample"\nemit app\n');
    } finally {
      await fs.rm(invalidPath, { force: true });
      await fs.rm(formatPath, { force: true });
      await fs.rm(languageFeaturesPath, { force: true });
      await configuration.update("server.path", undefined, vscode.ConfigurationTarget.Global);
    }
  });
});

async function verifyWorkspaceFolderRecovery(workspace, invalidPath) {
  const mclPath = process.env.MCL_TEST_CLI_PATH;
  assert.ok(mclPath, "The integration test requires MCL_TEST_CLI_PATH");
  const serverPath = path.join(
    workspace.uri.fsPath,
    ".test-mcl-path",
    process.platform === "win32" ? "mcl.exe" : "mcl",
  );
  const recoveryPath = invalidPath.replace(".lsp-", ".recovery-");
  const recoveryUri = vscode.Uri.file(recoveryPath);
  let notificationPending = false;
  const notificationMessages = [];
  const outputLines = [];
  let resolveNotificationShown;
  const notificationShown = new Promise((resolve) => {
    resolveNotificationShown = resolve;
  });
  const originalCreateOutputChannel = vscode.window.createOutputChannel;
  const originalShowErrorMessage = vscode.window.showErrorMessage;
  const originalSecondWorkspace = vscode.workspace.workspaceFolders[1].uri;
  try {
    await fs.mkdir(path.dirname(serverPath), { recursive: true });
    if (process.platform === "win32") {
      await fs.copyFile(mclPath, serverPath);
    } else {
      await fs.writeFile(serverPath, `#!/bin/sh\nexec "${mclPath}" "$@"\n`, "utf8");
      await fs.chmod(serverPath, 0o755);
    }
    vscode.window.createOutputChannel = (...args) => {
      const channel = originalCreateOutputChannel(...args);
      if (args[0] === "MCL Language Server") {
        const appendLine = channel.appendLine.bind(channel);
        channel.appendLine = (message) => {
          outputLines.push(message);
          appendLine(message);
        };
      }
      return channel;
    };
    vscode.window.showErrorMessage = (message) => {
      notificationPending = true;
      notificationMessages.push(message);
      resolveNotificationShown();
      return new Promise(() => {});
    };
    const extension = vscode.extensions.getExtension("walnuts1018.mcl-vscode");
    assert.ok(extension, "The MCL extension must be available in the test host");
    const activation = extension.activate();
    await notificationShown;

    const secondFolderRemoved = waitForWorkspaceFolderChange(originalSecondWorkspace, false);
    assert.equal(vscode.workspace.updateWorkspaceFolders(1, 1), true);
    await secondFolderRemoved;
    await fs.writeFile(recoveryPath, "let value = missing_after\nemit value\n", "utf8");
    await vscode.workspace.openTextDocument(recoveryUri);
    try {
      await waitForDiagnostics(recoveryUri, (diagnostics) =>
        diagnostics.some(
          (diagnostic) =>
            diagnostic.code === "MCL-UNDEFINED" &&
            diagnostic.message.includes("missing_after") &&
            diagnostic.message.includes("undefined name"),
        ),
      );
    } catch (error) {
      throw new Error(
        `${error.message}; notifications: ${notificationMessages.join(" | ")}; output: ${outputLines.join(" | ")}`,
      );
    }
    assert.equal(
      notificationPending,
      true,
      "The recovery must not wait for the error notification",
    );
    await activation;
  } finally {
    vscode.window.createOutputChannel = originalCreateOutputChannel;
    vscode.window.showErrorMessage = originalShowErrorMessage;
    await fs.rm(path.dirname(serverPath), { recursive: true, force: true });
    await fs.rm(recoveryPath, { force: true });
  }
}

function waitForWorkspaceFolderChange(uri, added) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      subscription.dispose();
      reject(new Error(`Timed out waiting for workspace folder change: ${uri.fsPath}`));
    }, 5_000);
    const subscription = vscode.workspace.onDidChangeWorkspaceFolders((event) => {
      const changedFolders = added ? event.added : event.removed;
      if (changedFolders.some((folder) => folder.uri.toString() === uri.toString())) {
        clearTimeout(timer);
        subscription.dispose();
        resolve();
      }
    });
  });
}

function waitForDiagnostics(uri, predicate) {
  const current = vscode.languages.getDiagnostics(uri);
  if (predicate(current)) {
    return Promise.resolve(current);
  }

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      subscription.dispose();
      reject(new Error(`Timed out waiting for MCL diagnostics for ${uri.toString()}`));
    }, 15_000);
    const subscription = vscode.languages.onDidChangeDiagnostics((event) => {
      if (!event.uris.some((changed) => changed.toString() === uri.toString())) {
        return;
      }

      const diagnostics = vscode.languages.getDiagnostics(uri);
      if (predicate(diagnostics)) {
        clearTimeout(timer);
        subscription.dispose();
        resolve(diagnostics);
      }
    });
  });
}

function waitForDiagnosticPublication(uri) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      subscription.dispose();
      reject(new Error(`Timed out waiting for MCL diagnostics for ${uri.toString()}`));
    }, 15_000);
    const subscription = vscode.languages.onDidChangeDiagnostics((event) => {
      if (!event.uris.some((changed) => changed.toString() === uri.toString())) {
        return;
      }

      clearTimeout(timer);
      subscription.dispose();
      resolve();
    });
  });
}
