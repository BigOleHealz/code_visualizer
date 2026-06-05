import * as vscode from "vscode";
import { FlowGraph, SourceRange } from "../model/flow";
import { openSourceInEditor } from "../editor/openSource";

type HostToWebviewMessage =
  | { type: "graphList"; functions: Array<{ id: string; label: string }> }
  | { type: "render"; graph: FlowGraph | null };

type WebviewToHostMessage =
  | { type: "ready" }
  | { type: "openSource"; source: SourceRange }
  | { type: "selectFunction"; id: string };

export class ExplorerPanel {
  public static readonly viewType = "visualCodeExplorer.panel";
  public static currentPanel: ExplorerPanel | undefined;

  public static createOrShow(extensionUri: vscode.Uri, resource?: vscode.Uri): void {
    const column = vscode.ViewColumn.Beside;

    if (ExplorerPanel.currentPanel) {
      ExplorerPanel.currentPanel.panel.reveal(column);
      ExplorerPanel.currentPanel.renderPlaceholder(resource);
      return;
    }

    const panel = vscode.window.createWebviewPanel(
      ExplorerPanel.viewType,
      "Visual Code Explorer",
      column,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [vscode.Uri.joinPath(extensionUri, "media")]
      }
    );

    ExplorerPanel.currentPanel = new ExplorerPanel(panel, extensionUri);
    ExplorerPanel.currentPanel.renderPlaceholder(resource);
  }

  private constructor(
    public readonly panel: vscode.WebviewPanel,
    private readonly extensionUri: vscode.Uri
  ) {
    this.panel.onDidDispose(() => {
      ExplorerPanel.currentPanel = undefined;
    });

    this.panel.webview.html = this.getHtml(this.panel.webview);
    this.setWebviewMessageListener();
  }

  private setWebviewMessageListener(): void {
    this.panel.webview.onDidReceiveMessage(async (message: WebviewToHostMessage) => {
      if (message.type === "ready") {
        this.renderPlaceholder();
        return;
      }

      if (message.type === "openSource") {
        await openSourceInEditor(message.source);
        return;
      }

      if (message.type === "selectFunction") {
        void vscode.window.showInformationMessage(
          `Function selection scaffold received: ${message.id}`
        );
      }
    });
  }

  private renderPlaceholder(resource?: vscode.Uri): void {
    const functionLabel = resource?.path ? `Selected: ${resource.path}` : "No file selected yet";

    const graphListMessage: HostToWebviewMessage = {
      type: "graphList",
      functions: [{ id: "placeholder", label: functionLabel }]
    };

    const renderMessage: HostToWebviewMessage = {
      type: "render",
      graph: null
    };

    void this.panel.webview.postMessage(graphListMessage);
    void this.panel.webview.postMessage(renderMessage);
  }

  private getHtml(webview: vscode.Webview): string {
    const scriptUri = webview.asWebviewUri(vscode.Uri.joinPath(this.extensionUri, "media", "webview.js"));
    const styleUri = webview.asWebviewUri(vscode.Uri.joinPath(this.extensionUri, "media", "webview.css"));
    const nonce = getNonce();

    return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta
      http-equiv="Content-Security-Policy"
      content="default-src 'none'; style-src ${webview.cspSource}; script-src 'nonce-${nonce}';"
    />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <link href="${styleUri}" rel="stylesheet" />
    <title>Visual Code Explorer</title>
  </head>
  <body>
    <div id="app"></div>
    <script nonce="${nonce}" src="${scriptUri}"></script>
  </body>
</html>`;
  }
}

function getNonce(): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let text = "";
  for (let i = 0; i < 32; i += 1) {
    text += chars.charAt(Math.floor(Math.random() * chars.length));
  }

  return text;
}
