import * as vscode from "vscode";
import { ExplorerPanel } from "./panel/ExplorerPanel";

const VISUALIZE_COMMAND_ID = "visualCodeExplorer.visualizeCodebaseOrFile";

export function activate(context: vscode.ExtensionContext): void {
  const output = vscode.window.createOutputChannel("Visual Code Explorer");
  output.appendLine("Extension activated.");

  const disposable = vscode.commands.registerCommand(
    VISUALIZE_COMMAND_ID,
    async (resource?: vscode.Uri) => {
      const target = resource ?? vscode.window.activeTextEditor?.document.uri;
      output.appendLine(
        `Command invoked. target=${target ? target.toString() : "none"}`
      );
      ExplorerPanel.createOrShow(context.extensionUri, output, target);
    }
  );

  context.subscriptions.push(disposable, output);
}

export function deactivate(): void {}
