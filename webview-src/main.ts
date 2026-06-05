import "./styles.css";
import { nodeShapeForKind } from "./shapes";

declare function acquireVsCodeApi(): {
  postMessage(message: unknown): void;
};

interface FlowGraph {
  rootFunction: string;
  nodes: unknown[];
  edges: unknown[];
}

type HostToWebviewMessage =
  | { type: "graphList"; functions: Array<{ id: string; label: string }> }
  | { type: "render"; graph: FlowGraph };

const vscode = acquireVsCodeApi();
const app = document.querySelector<HTMLDivElement>("#app");

if (!app) {
  throw new Error("Missing #app container.");
}

app.innerHTML = `
  <main class="shell">
    <header class="hero">
      <p class="eyebrow">Visual Code Explorer</p>
      <h1>Control-flow canvas is ready</h1>
      <p class="subtitle">Milestone M1 scaffold loaded. Parsing and graph drawing are not implemented yet.</p>
    </header>

    <section class="panel">
      <h2>Empty State</h2>
      <p class="description">Run the command on a Python or TypeScript file, then later milestones will render a flow graph here.</p>
      <button id="send-test" class="button" type="button">Send webview -> host test message</button>
      <p class="shape">Node-shape mapping stub: <code>${nodeShapeForKind("entry")}</code></p>
    </section>

    <section class="panel">
      <h2>Message Log</h2>
      <ul id="events" class="events"></ul>
      <p class="hint">Host logs appear in Output: <strong>Visual Code Explorer</strong>.</p>
    </section>
  </main>
`;

const eventsList = document.querySelector<HTMLUListElement>("#events");
const sendTestButton = document.querySelector<HTMLButtonElement>("#send-test");

function addEvent(text: string): void {
  if (!eventsList) {
    return;
  }

  const item = document.createElement("li");
  item.textContent = text;
  eventsList.appendChild(item);
}

function sendSelectFunctionMessage(id: string): void {
  console.log("[webview] sending selectFunction", id);
  vscode.postMessage({ type: "selectFunction", id });
  addEvent(`Sent webview -> host selectFunction (${id}).`);
}

sendTestButton?.addEventListener("click", () => {
  sendSelectFunctionMessage("m1-webview-test");
});

window.addEventListener("message", (event: MessageEvent<HostToWebviewMessage>) => {
  const message = event.data;
  console.log("[webview] received", message.type, message);
  if (message.type === "graphList") {
    addEvent(`Received host -> webview graphList (${message.functions.length} function(s)).`);
    return;
  }

  if (message.type === "render") {
    addEvent(`Received host -> webview render for "${message.graph.rootFunction}".`);
  }
});

sendSelectFunctionMessage("m1-webview-ready");
