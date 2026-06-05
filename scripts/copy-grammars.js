const fs = require("node:fs/promises");
const path = require("node:path");

async function fileExists(filePath) {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function resolveRuntimeWasm(rootDir) {
  const candidates = [
    path.join(rootDir, "node_modules", "web-tree-sitter", "web-tree-sitter.wasm"),
    path.join(rootDir, "node_modules", "web-tree-sitter", "tree-sitter.wasm"),
    path.join(rootDir, "node_modules", "web-tree-sitter", "lib", "tree-sitter.wasm"),
    path.join(rootDir, "node_modules", "web-tree-sitter", "lib", "web-tree-sitter.wasm"),
    path.join(
      rootDir,
      "node_modules",
      "@vscode",
      "tree-sitter-wasm",
      "wasm",
      "tree-sitter.wasm"
    )
  ];

  for (const candidate of candidates) {
    if (await fileExists(candidate)) {
      return candidate;
    }
  }

  throw new Error("Unable to locate web-tree-sitter runtime WASM.");
}

async function copyFile(from, to) {
  await fs.mkdir(path.dirname(to), { recursive: true });
  await fs.copyFile(from, to);
}

async function main() {
  const rootDir = process.cwd();
  const grammarOutDir = path.join(rootDir, "media", "grammars");

  const runtimeWasm = await resolveRuntimeWasm(rootDir);
  const pythonGrammarWasm = path.join(
    rootDir,
    "node_modules",
    "@vscode",
    "tree-sitter-wasm",
    "wasm",
    "tree-sitter-python.wasm"
  );

  await copyFile(runtimeWasm, path.join(grammarOutDir, "tree-sitter.wasm"));
  await copyFile(
    pythonGrammarWasm,
    path.join(grammarOutDir, "tree-sitter-python.wasm")
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
