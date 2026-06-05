import { FlowGraph } from "../model/flow";
import { SourceUnit } from "../providers/SourceProvider";
import { parsePythonSource } from "./python";
import { parseTypeScriptSource } from "./typescript";
import { Language, Parser } from "web-tree-sitter";

export interface ParserWasmConfig {
  runtimeWasmPath: string;
  pythonGrammarWasmPath: string;
}

let parserInitPromise: Promise<void> | undefined;
let pythonLanguagePromise: Promise<Language> | undefined;

export async function buildFlowGraphs(
  units: SourceUnit[],
  wasmConfig: ParserWasmConfig
): Promise<FlowGraph[]> {
  const graphs: FlowGraph[] = [];

  for (const unit of units) {
    if (unit.language === "python") {
      await ensureParserInitialized(wasmConfig.runtimeWasmPath);
      const parser = new Parser();
      const pythonLanguage = await loadPythonLanguage(
        wasmConfig.pythonGrammarWasmPath
      );
      parser.setLanguage(pythonLanguage);

      const tree = parser.parse(unit.text);
      if (!tree) {
        parser.delete();
        throw new Error(`Parser returned null tree for source: ${unit.uri}`);
      }

      graphs.push(...parsePythonSource(unit, tree.rootNode));
      tree.delete();
      parser.delete();
      continue;
    }

    if (unit.language === "typescript") {
      graphs.push(...parseTypeScriptSource(unit));
    }
  }

  return graphs;
}

async function ensureParserInitialized(runtimeWasmPath: string): Promise<void> {
  if (!parserInitPromise) {
    parserInitPromise = Parser.init({
      locateFile(): string {
        return runtimeWasmPath;
      }
    });
  }

  await parserInitPromise;
}

async function loadPythonLanguage(
  pythonGrammarWasmPath: string
): Promise<Language> {
  if (!pythonLanguagePromise) {
    pythonLanguagePromise = Language.load(pythonGrammarWasmPath);
  }

  return pythonLanguagePromise;
}
