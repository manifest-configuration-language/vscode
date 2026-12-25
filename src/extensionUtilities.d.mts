export declare function createMCLDocumentSelector(): {
  scheme: string;
  language: string;
}[];

export declare function shouldRestartForWorkspaceFolderChange(
  currentServerPath: string | undefined,
  nextServerPath: string | undefined,
): boolean;

export declare function resolveServerPath(
  configuredPath: string,
  workspaceFolderPath?: string,
  workingDirectory?: string,
  homeDirectory?: string,
  platform?: NodeJS.Platform,
): string;

export declare function shouldResolveWithMise(
  configuredPath: string,
  workspaceFolderPath?: string,
): boolean;

export declare function resolveMiseServerPath(
  workspaceFolderPath?: string,
  execMiseWhich?: (workspaceFolderPath: string) => Promise<string>,
  fileExists?: (filePath: string) => boolean,
  platform?: NodeJS.Platform,
): Promise<string | undefined>;
