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

        if (!target) {
          output.appendLine("No file or folder selected. Opening placeholder panel.");
          ExplorerPanel.createOrShow(context.extensionUri, output);
          void vscode.window.showInformationMessage(
            "Select a Python or TypeScript file (or folder) and run the command again."
          );
          return;
        }

        const sourceProvider = new FileSystemProvider(target);
        const sourceUnits = await sourceProvider.collect();
        output.appendLine(
          `FileSystemProvider collected ${sourceUnits.length} source unit(s).`
        );

        if (sourceUnits.length === 0) {
          output.appendLine("No supported source files found. Opening placeholder panel.");
          ExplorerPanel.createOrShow(context.extensionUri, output, target);
          void vscode.window.showInformationMessage(
            "No .py, .ts, or .tsx files were found for visualization."
          );
          return;
        }

        const hasPythonSources = sourceUnits.some(
          (sourceUnit) => sourceUnit.language === "python"
        );
        const grammarDir = vscode.Uri.joinPath(
          context.extensionUri,
          "media",
          "grammars"
        );
        const runtimeWasmUri = vscode.Uri.joinPath(grammarDir, "tree-sitter.wasm");
        const pythonWasmUri = vscode.Uri.joinPath(
          grammarDir,
          "tree-sitter-python.wasm"
        );

        if (hasPythonSources) {
          output.appendLine(`Using tree-sitter runtime: ${runtimeWasmUri.fsPath}`);
          output.appendLine(`Using python grammar: ${pythonWasmUri.fsPath}`);
          await vscode.workspace.fs.stat(runtimeWasmUri);
          await vscode.workspace.fs.stat(pythonWasmUri);
        }

        const flowGraphs = await buildFlowGraphs(sourceUnits, {
          runtimeWasmPath: runtimeWasmUri.fsPath,
          pythonGrammarWasmPath: pythonWasmUri.fsPath
        });

        output.appendLine(`Generated ${flowGraphs.length} flow graph(s).`);
        if (flowGraphs.length > 0) {
          output.appendLine("First graph JSON:");
          output.appendLine(JSON.stringify(flowGraphs[0], null, 2));
        }

        ExplorerPanel.createOrShow(context.extensionUri, output, target, flowGraphs);
      } catch (error) {
        const errorDetails =
          error instanceof Error
            ? `${error.message}\n${error.stack ?? ""}`
            : String(error);
        const message = error instanceof Error ? error.message : "Unknown parse error.";
        output.appendLine(`Command failed: ${message}`);
        output.appendLine(errorDetails);
        void vscode.window.showErrorMessage(
          `Visual Code Explorer failed: ${message}`
        );
      }
    }
  );

  context.subscriptions.push(disposable, output);
}

export function deactivate(): void {}
