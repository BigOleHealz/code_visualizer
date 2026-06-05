import * as vscode from "vscode";
import { ExplorerPanel } from "./panel/ExplorerPanel";

const VISUALIZE_COMMAND_ID = "visualCodeExplorer.visualizeCodebaseOrFile";

export function activate(context: vscode.ExtensionContext): void {
  const disposable = vscode.commands.registerCommand(
    VISUALIZE_COMMAND_ID,
    async (resource?: vscode.Uri) => {
      const target = resource ?? vscode.window.activeTextEditor?.document.uri;
      ExplorerPanel.createOrShow(context.extensionUri, target);
    }
  );

  context.subscriptions.push(disposable);
}

export function deactivate(): void {}
