import { defineConfig } from "@vscode/test-cli";
import fs from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = fileURLToPath(new URL(".", import.meta.url));
const userDataDir = path.join(tmpdir(), `mcl-vscode-test-${process.pid}`);
const workspaceFixture = path.join(root, "test", "workspace.code-workspace");
const workspaceDefinition = JSON.parse(
  fs.readFileSync(workspaceFixture, "utf8").replace(/,\s*([}\]])/g, "$1"),
);
const workspacePath = path.join(tmpdir(), `mcl-vscode-test-${process.pid}.code-workspace`);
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

fs.mkdirSync(path.join(userDataDir, "User"), { recursive: true });
fs.writeFileSync(
  path.join(userDataDir, "User", "settings.json"),
  JSON.stringify({ "mcl.server.path": "${workspaceFolder}/.test-mcl-path/mcl" }),
);
fs.writeFileSync(
  workspacePath,
  JSON.stringify(
    {
      ...workspaceDefinition,
      folders: workspaceDefinition.folders.map((folder) => ({
        ...folder,
        path: path.resolve(path.dirname(workspaceFixture), folder.path),
      })),
    },
    null,
    2,
  ),
);

export default defineConfig({
  files: "test/integration/**/*.test.cjs",
  extensionDevelopmentPath: root,
  env: { MCL_TEST_CLI_PATH: mclExecutablePath },
  launchArgs: [
    "--new-window",
    workspacePath,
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
