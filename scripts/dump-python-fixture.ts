import { readFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { buildFlowGraphs } from "../src/parsing/parser";
import { SourceUnit } from "../src/providers/SourceProvider";

async function main(): Promise<void> {
  const rootDir = process.cwd();
  const fixturePath = path.join(
    rootDir,
    "fixtures",
    "python",
    "sample_control_flow.py"
  );

  const sourceText = await readFile(fixturePath, "utf8");
  const sourceUnit: SourceUnit = {
    uri: pathToFileURL(fixturePath).toString(),
    language: "python",
    text: sourceText
  };

  const graphs = await buildFlowGraphs([sourceUnit], {
    runtimeWasmPath: path.join(rootDir, "media", "grammars", "tree-sitter.wasm"),
    pythonGrammarWasmPath: path.join(
      rootDir,
      "media",
      "grammars",
      "tree-sitter-python.wasm"
    )
  });

  if (graphs.length === 0) {
    throw new Error("No flow graph generated for sample fixture.");
  }

  console.log(JSON.stringify(graphs[0], null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
