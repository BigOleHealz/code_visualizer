import * as vscode from "vscode";
import { FlowGraph, SourceRange } from "../model/flow";
import { openSourceInEditor } from "../editor/openSource";

type HostToWebviewMessage =
  | { type: "graphList"; functions: Array<{ id: string; label: string }> }
  | { type: "render"; graph: FlowGraph };

type WebviewToHostMessage =
  | { type: "openSource"; source: SourceRange }
  | { type: "selectFunction"; id: string };

export class ExplorerPanel {
  public static readonly viewType = "visualCodeExplorer.panel";
  public static currentPanel: ExplorerPanel | undefined;

  public static createOrShow(
    extensionUri: vscode.Uri,
    output: vscode.OutputChannel,
    resource?: vscode.Uri,
    graphs: FlowGraph[] = []
  ): void {
    const column = vscode.ViewColumn.Beside;

    if (ExplorerPanel.currentPanel) {
      ExplorerPanel.currentPanel.panel.reveal(column);
      ExplorerPanel.currentPanel.log("Revealed existing panel.");
      ExplorerPanel.currentPanel.renderGraphs(resource, graphs);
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

    ExplorerPanel.currentPanel = new ExplorerPanel(panel, extensionUri, output);
    ExplorerPanel.currentPanel.renderGraphs(resource, graphs);
  }

  private readonly graphsById = new Map<string, FlowGraph>();

  private constructor(
    public readonly panel: vscode.WebviewPanel,
    private readonly extensionUri: vscode.Uri,
    private readonly output: vscode.OutputChannel
  ) {
    this.panel.onDidDispose(() => {
      this.log("Panel disposed.");
      ExplorerPanel.currentPanel = undefined;
    });

    this.panel.webview.html = this.getHtml(this.panel.webview);
    this.setWebviewMessageListener();
    this.log("Panel created. Waiting for webview messages.");
  }

  private setWebviewMessageListener(): void {
    this.panel.webview.onDidReceiveMessage(async (message: WebviewToHostMessage) => {
      try {
        if (message.type === "openSource") {
          this.log(`webview -> host openSource: ${message.source.uri}`);
          await openSourceInEditor(message.source);
          return;
        }

        if (message.type === "selectFunction") {
          this.log(`webview -> host selectFunction: ${message.id}`);
          const graph = this.graphsById.get(message.id);
          if (!graph) {
            this.log(`No graph found for function id: ${message.id}`);
            return;
          }

          this.postToWebview({
            type: "render",
            graph
          });
        }
      } catch (error) {
        const description =
          error instanceof Error ? `${error.message}\n${error.stack ?? ""}` : String(error);
        this.log(`Message handling failed: ${description}`);
        void vscode.window.showErrorMessage("Visual Code Explorer failed to open source location.");
      }
    });
  }

  private renderGraphs(resource?: vscode.Uri, graphs: FlowGraph[] = []): void {
    this.graphsById.clear();
    for (const graph of graphs) {
      this.graphsById.set(graph.rootFunction, graph);
    }

    const functionLabel = resource?.path ? `Selected: ${resource.path}` : "No file selected yet";

    const graphListMessage: HostToWebviewMessage = {
      type: "graphList",
      functions:
        graphs.length > 0
          ? graphs.map((graph) => ({ id: graph.rootFunction, label: graph.rootFunction }))
          : [{ id: "placeholder", label: functionLabel }]
    };

    const renderMessage: HostToWebviewMessage = {
      type: "render",
      graph:
        graphs[0] ?? {
          rootFunction: "placeholder",
          nodes: [],
          edges: []
        }
    };

    this.postToWebview(graphListMessage);
    this.postToWebview(renderMessage);
  }

  private postToWebview(message: HostToWebviewMessage): void {
    this.log(`host -> webview ${message.type}`);
    void this.panel.webview.postMessage(message);
  }

  private log(message: string): void {
    this.output.appendLine(`[ExplorerPanel] ${message}`);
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
