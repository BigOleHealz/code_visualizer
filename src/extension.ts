import * as vscode from "vscode";
import { ExplorerPanel } from "./panel/ExplorerPanel";
import { buildFlowGraphs } from "./parsing/parser";
import { FileSystemProvider } from "./providers/FileSystemProvider";

const VISUALIZE_COMMAND_ID = "visualCodeExplorer.visualizeCodebaseOrFile";

export function activate(context: vscode.ExtensionContext): void {
  const output = vscode.window.createOutputChannel("Visual Code Explorer");
  output.appendLine("Extension activated.");

  const disposable = vscode.commands.registerCommand(
    VISUALIZE_COMMAND_ID,
    async (resource?: vscode.Uri) => {
      try {
        const target = resource ?? vscode.window.activeTextEditor?.document.uri;
        output.appendLine(
          `Command invoked. target=${target ? target.toString() : "none"}`
        );

        const sourceProvider = new FileSystemProvider(target);
        const sourceUnits = await sourceProvider.collect();
        output.appendLine(
          `FileSystemProvider collected ${sourceUnits.length} source unit(s).`
        );

        const grammarDir = vscode.Uri.joinPath(
          context.extensionUri,
          "media",
          "grammars"
        );

        const flowGraphs = await buildFlowGraphs(sourceUnits, {
          runtimeWasmPath: vscode.Uri.joinPath(grammarDir, "tree-sitter.wasm").fsPath,
          pythonGrammarWasmPath: vscode.Uri.joinPath(
            grammarDir,
            "tree-sitter-python.wasm"
          ).fsPath
        });

        output.appendLine(`Generated ${flowGraphs.length} flow graph(s).`);
        if (flowGraphs.length > 0) {
          output.appendLine("First graph JSON:");
          output.appendLine(JSON.stringify(flowGraphs[0], null, 2));
        }

        ExplorerPanel.createOrShow(context.extensionUri, output, target, flowGraphs);
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Unknown parse error.";
        output.appendLine(`Command failed: ${message}`);
        void vscode.window.showErrorMessage(
          `Visual Code Explorer failed: ${message}`
        );
      }
    }
  );

  context.subscriptions.push(disposable, output);
}

export function deactivate(): void {}
