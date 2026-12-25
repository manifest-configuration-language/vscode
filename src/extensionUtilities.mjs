import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export function createMCLDocumentSelector() {
  return [
    { scheme: "file", language: "mcl" },
    { scheme: "untitled", language: "mcl" },
  ];
}

export function shouldRestartForWorkspaceFolderChange(currentServerPath, nextServerPath) {
  return currentServerPath !== nextServerPath;
}

export function resolveServerPath(
  configuredPath,
  workspaceFolderPath,
  workingDirectory = process.cwd(),
  homeDirectory = os.homedir(),
  platform = process.platform,
) {
  const pathApi = platform === "win32" ? path.win32 : path.posix;
  const hasWorkspaceFolder = typeof workspaceFolderPath === "string" && workspaceFolderPath !== "";

  if (configuredPath.includes("${workspaceFolder}") && !hasWorkspaceFolder) {
    throw new Error(
      "mcl.server.path uses ${workspaceFolder}, but the workspace does not have exactly one folder",
    );
  }

  let expandedPath = configuredPath.replaceAll(
    "${workspaceFolder}",
    () => workspaceFolderPath ?? "",
  );
  if (expandedPath === "~" || expandedPath.startsWith("~/") || expandedPath.startsWith("~\\")) {
    expandedPath = pathApi.join(homeDirectory, expandedPath.slice(2));
  }

  if (pathApi.isAbsolute(expandedPath)) {
    return pathApi.normalize(expandedPath);
  }

  if (expandedPath.includes("/") || expandedPath.includes("\\")) {
    const baseDirectory = hasWorkspaceFolder ? workspaceFolderPath : workingDirectory;
    return pathApi.resolve(baseDirectory, expandedPath);
  }

  return expandedPath;
}

export function shouldResolveWithMise(configuredPath, workspaceFolderPath) {
  return (
    configuredPath === "mcl" &&
    typeof workspaceFolderPath === "string" &&
    workspaceFolderPath !== ""
  );
}

export async function resolveMiseServerPath(
  workspaceFolderPath,
  execMiseWhich = defaultExecMiseWhich,
  fileExists = existsSync,
  platform = process.platform,
) {
  if (typeof workspaceFolderPath !== "string" || workspaceFolderPath === "") {
    return undefined;
  }
  const pathApi = platform === "win32" ? path.win32 : path.posix;
  try {
    const resolved = (await execMiseWhich(workspaceFolderPath)).trim();
    if (!resolved || !pathApi.isAbsolute(resolved)) {
      return undefined;
    }
    const normalized = pathApi.normalize(resolved);
    return fileExists(normalized) ? normalized : undefined;
  } catch {
    return undefined;
  }
}

async function defaultExecMiseWhich(workspaceFolderPath) {
  const { stdout } = await execFileAsync("mise", ["which", "mcl"], {
    cwd: workspaceFolderPath,
    timeout: 5000,
    windowsHide: true,
    maxBuffer: 1024 * 1024,
  });
  return stdout;
}
