import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { parser } from "@manifest-configuration-language/language";
import configuration from "../language-configuration.json" with { type: "json" };
import snippets from "../snippets/mcl.json" with { type: "json" };
import {
  createMCLDocumentSelector,
  resolveMiseServerPath,
  resolveServerPath,
  shouldResolveWithMise,
  shouldRestartForWorkspaceFolderChange,
} from "../src/extensionUtilities.mjs";

test("MCL document selector includes saved and untitled documents", () => {
  assert.deepEqual(createMCLDocumentSelector(), [
    { scheme: "file", language: "mcl" },
    { scheme: "untitled", language: "mcl" },
  ]);
});

test("workspace folder changes restart only when they change the resolved server path", () => {
  assert.equal(
    shouldRestartForWorkspaceFolderChange("/work/first/bin/mcl", "/work/second/bin/mcl"),
    true,
  );
  assert.equal(shouldRestartForWorkspaceFolderChange("mcl", "mcl"), false);
  assert.equal(shouldRestartForWorkspaceFolderChange(undefined, undefined), false);
  assert.equal(shouldRestartForWorkspaceFolderChange("/work/bin/mcl", undefined), true);
  assert.equal(shouldRestartForWorkspaceFolderChange(undefined, "/work/bin/mcl"), true);
});

test("server path uses the first workspace folder as its relative base", () => {
  const roots = ["/work/first", "/work/second"];
  assert.equal(
    resolveServerPath("./bin/mcl", roots[0], "/extension-host"),
    path.posix.resolve(roots[0], "./bin/mcl"),
  );
  assert.equal(
    resolveServerPath("${workspaceFolder}/bin/mcl", roots[0], "/extension-host"),
    path.posix.resolve(roots[0], "bin/mcl"),
  );
  assert.equal(resolveServerPath("mcl", roots[0]), "mcl");
  assert.equal(resolveServerPath("/opt/mcl", roots[0]), "/opt/mcl");
  assert.equal(
    resolveServerPath("./bin/mcl", undefined, "/extension-host"),
    "/extension-host/bin/mcl",
  );
  assert.equal(
    resolveServerPath("~/bin/mcl", roots[0], "/extension-host", "/home/user"),
    "/home/user/bin/mcl",
  );
  assert.throws(
    () => resolveServerPath("${workspaceFolder}/bin/mcl", undefined),
    /workspace does not have exactly one folder/,
  );
});

test("workspace folder expansion preserves replacement syntax and Unicode literally", () => {
  for (const name of ["app$&", "$$", "$`", "$'", "日本語 の作業ディレクトリ"]) {
    const root = `/work/${name}`;
    assert.equal(
      resolveServerPath("${workspaceFolder}/bin/mcl", root, undefined, undefined, "linux"),
      `${root}/bin/mcl`,
    );
  }
  assert.equal(
    resolveServerPath(
      "${workspaceFolder}/bin/mcl.exe",
      "C:/work/資料 $&$$",
      undefined,
      undefined,
      "win32",
    ),
    "C:\\work\\資料 $&$$\\bin\\mcl.exe",
  );
});

test("Windows server paths resolve against the first workspace folder", () => {
  assert.equal(
    resolveServerPath(
      ".\\bin\\mcl.exe",
      "C:\\work\\first",
      "C:\\extension-host",
      undefined,
      "win32",
    ),
    "C:\\work\\first\\bin\\mcl.exe",
  );
  assert.equal(
    resolveServerPath(
      "${workspaceFolder}\\bin\\mcl.exe",
      "C:\\work\\first",
      undefined,
      undefined,
      "win32",
    ),
    "C:\\work\\first\\bin\\mcl.exe",
  );
  assert.equal(
    resolveServerPath("mcl.exe", "C:\\work\\first", undefined, undefined, "win32"),
    "mcl.exe",
  );
});

test("mise resolution runs only for the default mcl command in a single-folder workspace", () => {
  assert.equal(shouldResolveWithMise("mcl", "/work/infra"), true);
  assert.equal(shouldResolveWithMise("mcl", undefined), false);
  assert.equal(shouldResolveWithMise("mcl", ""), false);
  assert.equal(shouldResolveWithMise("/opt/mcl", "/work/infra"), false);
  assert.equal(shouldResolveWithMise("./bin/mcl", "/work/infra"), false);
  assert.equal(shouldResolveWithMise("custom-mcl", "/work/infra"), false);
});

test("mise resolution returns an existing absolute executable path and falls back on errors", async () => {
  let receivedCwd;
  const resolved = await resolveMiseServerPath(
    "/work/infra",
    async (cwd) => {
      receivedCwd = cwd;
      return "/home/user/.local/share/mise/installs/mcl/0.9.1/mcl\n";
    },
    (candidate) => candidate === "/home/user/.local/share/mise/installs/mcl/0.9.1/mcl",
    "linux",
  );
  assert.equal(receivedCwd, "/work/infra");
  assert.equal(resolved, "/home/user/.local/share/mise/installs/mcl/0.9.1/mcl");

  assert.equal(
    await resolveMiseServerPath(
      "/work/infra",
      async () => "/missing/mcl\n",
      () => false,
      "linux",
    ),
    undefined,
  );
  assert.equal(
    await resolveMiseServerPath(
      "/work/infra",
      async () => "relative/mcl\n",
      () => true,
      "linux",
    ),
    undefined,
  );
  assert.equal(
    await resolveMiseServerPath(
      "/work/infra",
      async () => {
        throw new Error("mise not found");
      },
      () => true,
      "linux",
    ),
    undefined,
  );
  assert.equal(await resolveMiseServerPath(undefined), undefined);
});

const defaults = Object.fromEntries(
  Object.values(snippets).map(({ prefix, body }) => [
    prefix,
    body.join("\n").replace(/\$\{\d+:([^}]+)\}/g, "$1"),
  ]),
);

for (const [prefix, source] of Object.entries({
  module: defaults.module,
  manifest: defaults.manifest,
  resource: `emit ${defaults.resource}`,
  include: `param namespace: String\n${defaults.include}`,
  update: `let containers =
  - name: "api"
    image: "example.test/api:v1"
let result = containers with:
${defaults.update
  .split("\n")
  .map((line) => "  " + line)
  .join("\n")}
emit each result`,
  import: defaults.import,
  typed: defaults.typed,
  validate: `${defaults.typed}

rule ruleName(resource: Resource):
  require resource.name != ""

emit resource
${defaults.validate}`,
  call: `fn functionName(x: Int) -> Int:
  x
let argument = 1
let result = ${defaults.call}
emit result`,
})) {
  test(`the ${prefix} snippet parses with its default placeholders`, () => {
    parser.parse(source + "\n").iterate({
      enter(node) {
        assert.ok(!node.type.isError, `Invalid syntax at ${node.from}: ${source}`);
      },
    });
  });
}

test("word boundaries follow MCL identifiers", () => {
  const word = new RegExp(configuration.wordPattern, "g");
  for (const [source, words] of [
    ["server01", ["server01"]],
    ["_key2", ["_key2"]],
    ["foo_bar", ["foo_bar"]],
    ["foo.bar", ["foo", "bar"]],
    ["123 # - () !", []],
    ["名前", []],
  ]) {
    assert.deepEqual(source.match(word) ?? [], words, source);
  }
});

test("language configuration indents MCL declaration and block endings", () => {
  const increase = new RegExp(configuration.indentationRules.increaseIndentPattern);
  const decrease = new RegExp(configuration.indentationRules.decreaseIndentPattern);

  for (const line of [
    "let value =",
    "export let value: Resource =",
    "fn make(name: String) -> Resource =",
    "export fn labels(name: String) -> Map<String, String> = # defaults",
    "fn make(name: String) -> Resource:",
    "export fn labels(name: String) -> Map<String, String>: # defaults",
    "type Resource =",
    "export type Resource =",
    "let managedDeployment = lifecycle.attach(",
    "  call( # comment",
    "metadata: # comment",
    '"key#1":',
    '"quoted\\"#key":',
    "metadata:",
    "  value: # comment",
    'emit resource "apps/v1/Deployment":',
    'include "./workload.mcl" as workload with:',
    '  update item where item.name == "api":',
    "with:",
    "node:",
    "else:",
  ]) {
    assert.match(line, increase, `${line} should increase indentation`);
  }

  for (const line of [
    "let value = 1",
    "let value = other == true",
    "# let value =",
    "# title:",
    'name: "done" # note:',
    "name: done # call(",
    'name: "key#1:"',
  ]) {
    assert.doesNotMatch(line, increase, `${line} should not increase indentation`);
  }

  for (const line of ["else:", "  ]", "  }", "  )"]) {
    assert.match(line, decrease, `${line} should decrease indentation`);
  }
});
