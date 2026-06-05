import "./styles.css";
import { nodeShapeForKind } from "./shapes";

declare function acquireVsCodeApi(): {
  postMessage(message: unknown): void;
};

type HostToWebviewMessage =
  | { type: "graphList"; functions: Array<{ id: string; label: string }> }
  | { type: "render"; graph: unknown };

const vscode = acquireVsCodeApi();
const app = document.querySelector<HTMLDivElement>("#app");

if (!app) {
  throw new Error("Missing #app container.");
}

app.innerHTML = `
  <main class="container">
    <h1>Visual Code Explorer</h1>
    <p class="subtitle">Scaffold active. Parsing and rendering are intentionally not implemented yet.</p>
    <div class="card">
      <h2>Host ↔ Webview handshake</h2>
      <ul id="events"></ul>
    </div>
    <p class="footnote">Node shape mapping stub: <code>${nodeShapeForKind("entry")}</code></p>
  </main>
`;

const eventsList = document.querySelector<HTMLUListElement>("#events");

function addEvent(text: string): void {
  if (!eventsList) {
    return;
  }

  const item = document.createElement("li");
  item.textContent = text;
  eventsList.appendChild(item);
}

window.addEventListener("message", (event: MessageEvent<HostToWebviewMessage>) => {
  const message = event.data;
  if (message.type === "graphList") {
    addEvent(`Received graph list (${message.functions.length} item(s)).`);
    return;
  }

  if (message.type === "render") {
    addEvent("Received render payload.");
  }
});

vscode.postMessage({ type: "ready" });
