import { fileURLToPath } from "node:url";
import esbuild from "esbuild";
import manifest from "./package.json" with { type: "json" };

const grammar = manifest.contributes.grammars.find((entry) => entry.scopeName === "source.mcl");
if (!grammar) throw new Error("package.json does not declare the source.mcl grammar.");
const textmate = fileURLToPath(
  import.meta.resolve("@manifest-configuration-language/language/textmate"),
);
const languageVersion = manifest.devDependencies?.["@manifest-configuration-language/language"];
if (typeof languageVersion !== "string" || languageVersion.trim() === "") {
  throw new Error("package.json does not declare @manifest-configuration-language/language.");
}

const watch = process.argv.includes("--watch");
const options = {
  entryPoints: [
    { in: "src/extension.ts", out: manifest.main.replace(/\.js$/, "") },
    { in: textmate, out: grammar.path.replace(/\.json$/, "") },
  ],
  loader: { ".tmLanguage.json": "copy" },
  bundle: true,
  format: "cjs",
  platform: "node",
  target: "node18",
  external: ["vscode"],
  define: {
    __MCL_LANGUAGE_VERSION__: JSON.stringify(languageVersion),
  },
  sourcemap: true,
  outdir: ".",
  logLevel: "info",
};

if (watch) {
  const context = await esbuild.context(options);
  await context.watch();
} else {
  await esbuild.build(options);
}
