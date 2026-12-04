import { defineConfig } from "@vscode/test-cli";
import fs from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = fileURLToPath(new URL(".", import.meta.url));
const testRoot = fs.mkdtempSync(path.join(tmpdir(), "mcl-vscode-test-"));
const userDataDir = path.join(testRoot, "user-data");
const workspacePath = path.join(testRoot, "workspace.code-workspace");
const workspaceFixture = path.join(root, "test", "workspace.code-workspace");

process.on("exit", () => {
  fs.rmSync(testRoot, { recursive: true, force: true });
});

const mclExecutableName = process.platform === "win32" ? "mcl.exe" : "mcl";
const mclExecutables = process.env.PATH.split(path.delimiter)
  .map((directory) => path.join(directory, mclExecutableName))
  .filter((candidate) => fs.existsSync(candidate));
const mclExecutablePath =
  process.env.MCL_TEST_CLI_PATH ??
  mclExecutables.find((candidate) => !candidate.includes(`${path.sep}shims${path.sep}`)) ??
  mclExecutables[0];

if (!mclExecutablePath) {
  throw new Error("The integration test requires MCL CLI on PATH or MCL_TEST_CLI_PATH");
}

fs.mkdirSync(path.join(testRoot, "first"), { recursive: true });
fs.mkdirSync(path.join(testRoot, "second"));
fs.copyFileSync(workspaceFixture, workspacePath);
fs.mkdirSync(path.join(userDataDir, "User"), { recursive: true });
fs.writeFileSync(
  path.join(userDataDir, "User", "settings.json"),
  JSON.stringify({ "mcl.server.path": "${workspaceFolder}/.test-mcl-path/mcl" }),
);

export default defineConfig({
  files: "test/integration/**/*.test.cjs",
  extensionDevelopmentPath: root,
  workspaceFolder: workspacePath,
  env: { MCL_TEST_CLI_PATH: mclExecutablePath },
  launchArgs: [
    "--user-data-dir",
    userDataDir,
    "--disable-extensions",
    "--disable-gpu",
    "--no-sandbox",
  ],
  mocha: {
    timeout: 20_000,
  },
});
