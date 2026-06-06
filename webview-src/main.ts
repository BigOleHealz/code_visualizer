import "./styles.css";
import cytoscape, { Core, ElementDefinition } from "cytoscape";
import cytoscapeDagre from "cytoscape-dagre";
import { nodeShapeForKind, WebviewNodeKind } from "./shapes";

interface SourceRange {
  uri: string;
  startLine: number;
  startCol: number;
  endLine: number;
  endCol: number;
}

interface FlowNode {
  id: string;
  kind: WebviewNodeKind;
  label: string;
  source: SourceRange;
}

interface FlowEdge {
  id: string;
  source: string;
  target: string;
  label?: string;
  kind?: "branch" | "loop-back" | "sequence" | "call";
}

interface FlowGraph {
  rootFunction: string;
  nodes: FlowNode[];
  edges: FlowEdge[];
}

interface VsCodeApi {
  postMessage(message: unknown): void;
}

declare function acquireVsCodeApi(): VsCodeApi;

type HostToWebviewMessage =
  | { type: "graphList"; functions: Array<{ id: string; label: string }> }
  | { type: "render"; graph: FlowGraph };

const vscode: VsCodeApi =
  typeof acquireVsCodeApi === "function"
    ? acquireVsCodeApi()
    : { postMessage: (message: unknown) => console.log("[mock-vscode]", message) };

cytoscape.use(cytoscapeDagre);

const app = document.querySelector<HTMLDivElement>("#app");
if (!app) {
  throw new Error("Missing #app container.");
}

app.innerHTML = `
  <main class="shell">
    <header class="hero">
      <div>
        <p class="eyebrow">Visual Code Explorer</p>
        <h1>Control-Flow Diagram</h1>
        <p class="subtitle">Cytoscape + dagre, top-down layout, and native editor jump on node click.</p>
      </div>
      <div class="hero-actions">
        <label class="picker-label" for="function-picker">Function</label>
        <select id="function-picker" class="picker"></select>
        <button id="fit-view" class="button" type="button">Fit to View</button>
      </div>
    </header>

    <section class="graph-panel">
      <div id="graph-canvas" class="graph-canvas"></div>
      <div id="empty-state" class="empty-state">
        <h2>No FlowGraph to render yet</h2>
        <p>Select a Python or TypeScript file from Explorer and run <strong>Visualize Codebase / File</strong>.</p>
      </div>
    </section>

    <footer class="footer">
      <span id="status-pill" class="status-pill">Waiting for graph data...</span>
      <span class="hint">Pan, zoom, drag nodes, and click a node to jump to source.</span>
    </footer>
  </main>
`;

const functionPicker = document.querySelector<HTMLSelectElement>("#function-picker")!;
const fitViewButton = document.querySelector<HTMLButtonElement>("#fit-view")!;
const graphCanvas = document.querySelector<HTMLDivElement>("#graph-canvas")!;
const emptyState = document.querySelector<HTMLDivElement>("#empty-state")!;
const statusPill = document.querySelector<HTMLSpanElement>("#status-pill")!;

let cy: Core | undefined;
let latestGraph: FlowGraph | undefined;

function setStatus(text: string): void {
  statusPill.textContent = text;
}

function setGraphState(state: "rendered" | "empty"): void {
  document.body.dataset.graphState = state;
}

function updatePicker(functions: Array<{ id: string; label: string }>): void {
  const previous = functionPicker.value;
  functionPicker.innerHTML = "";

  for (const item of functions) {
    const option = document.createElement("option");
    option.value = item.id;
    option.textContent = item.label;
    functionPicker.appendChild(option);
  }

  if (previous && functions.some((item) => item.id === previous)) {
    functionPicker.value = previous;
  } else if (functions.length > 0) {
    functionPicker.value = functions[0].id;
  }
}

function toElements(graph: FlowGraph): ElementDefinition[] {
  const nodeElements: ElementDefinition[] = graph.nodes.map((node) => ({
    data: {
      id: node.id,
      label: node.label,
      kind: node.kind,
      source: node.source
    }
  }));

  const edgeElements: ElementDefinition[] = graph.edges.map((edge) => ({
    data: {
      id: edge.id,
      source: edge.source,
      target: edge.target,
      label: edge.label ?? "",
      kind: edge.kind ?? "sequence"
    }
  }));

  return [...nodeElements, ...edgeElements];
}

function getStylesheet(): cytoscape.StylesheetJson {
  const stylesheet: unknown = [
    {
      selector: "node",
      style: {
        "background-color": "#2b3345",
        shape: "round-rectangle",
        "border-width": 1.5,
        "border-color": "#5872a1",
        label: "data(label)",
        color: "#e8eefc",
        "font-size": 11,
        "font-family": "Inter, Segoe UI, system-ui, sans-serif",
        "text-wrap": "wrap",
        "text-max-width": 170,
        "text-valign": "center",
        "text-halign": "center",
        "text-outline-width": 2,
        "text-outline-color": "#20293a",
        width: "label",
        height: "label",
        padding: "14px",
        "overlay-opacity": 0,
        "shadow-blur": 20,
        "shadow-color": "#000",
        "shadow-opacity": 0.33,
        "shadow-offset-y": 7
      }
    },
    {
      selector: "node[kind = 'conditional']",
      style: {
        shape: nodeShapeForKind("conditional"),
        "background-color": "#3f2f53",
        "border-color": "#c992ff",
        "text-outline-color": "#2f2340"
      }
    },
    {
      selector: "node[kind = 'statement']",
      style: {
        shape: nodeShapeForKind("statement"),
        "background-color": "#263446",
        "border-color": "#7399c7"
      }
    },
    {
      selector: "node[kind = 'call']",
      style: {
        shape: nodeShapeForKind("call"),
        "background-color": "#1e3542",
        "border-color": "#45d2ff",
        "border-width": 2.5
      }
    },
    {
      selector: "node[kind = 'loop']",
      style: {
        shape: nodeShapeForKind("loop"),
        "background-color": "#2f3f2a",
        "border-color": "#9bda83"
      }
    },
    {
      selector: "node[kind = 'return']",
      style: {
        shape: nodeShapeForKind("return"),
        "background-color": "#4a2d2a",
        "border-color": "#ff9b8a"
      }
    },
    {
      selector: "node[kind = 'entry'], node[kind = 'exit']",
      style: {
        shape: nodeShapeForKind("entry"),
        "background-color": "#1f4e44",
        "border-color": "#74e0c7",
        "font-weight": 700
      }
    },
    {
      selector: "edge",
      style: {
        "curve-style": "taxi",
        "taxi-direction": "vertical",
        "taxi-turn": 24,
        width: 2,
        "line-color": "#7e8fa8",
        "target-arrow-shape": "triangle",
        "target-arrow-color": "#7e8fa8",
        "arrow-scale": 0.8,
        label: "data(label)",
        color: "#dbe4f7",
        "font-size": 10,
        "text-background-color": "#1a2434",
        "text-background-opacity": 0.85,
        "text-background-padding": "3px",
        "text-border-width": 1,
        "text-border-opacity": 0.35,
        "text-border-color": "#32435f",
        "text-margin-y": -6,
        "text-rotation": "autorotate"
      }
    },
    {
      selector: "edge[kind = 'loop-back']",
      style: {
        "line-style": "dashed",
        "line-color": "#94d37f",
        "target-arrow-color": "#94d37f"
      }
    },
    {
      selector: "edge[kind = 'branch']",
      style: {
        "line-color": "#c4b4ff",
        "target-arrow-color": "#c4b4ff"
      }
    },
    {
      selector: "node:selected",
      style: {
        "border-width": 3,
        "border-color": "#ffd166"
      }
    }
  ];

  return stylesheet as cytoscape.StylesheetJson;
}

function renderGraph(graph: FlowGraph): void {
  latestGraph = graph;
  setStatus(`Rendering "${graph.rootFunction}"`);

  if (cy) {
    cy.destroy();
    cy = undefined;
  }

  if (graph.nodes.length === 0) {
    emptyState.classList.add("visible");
    setStatus("No nodes in graph payload.");
    setGraphState("empty");
    return;
  }

  emptyState.classList.remove("visible");
  setGraphState("rendered");

  cy = cytoscape({
    container: graphCanvas,
    elements: toElements(graph),
    style: getStylesheet(),
    minZoom: 0.2,
    maxZoom: 2.8,
    wheelSensitivity: 0.18,
    layout: {
      name: "dagre",
      rankDir: "TB",
      rankSep: 120,
      nodeSep: 70,
      edgeSep: 36,
      animate: true,
      animationDuration: 260
    } as unknown as cytoscape.LayoutOptions
  });

  cy.on("tap", "node", (event) => {
    const source = event.target.data("source") as SourceRange | undefined;
    if (!source?.uri) {
      return;
    }

    vscode.postMessage({ type: "openSource", source });
  });

  cy.on("layoutstop", () => {
    cy?.fit(cy?.elements(), 42);
    setStatus(
      `Rendered ${graph.nodes.length} nodes / ${graph.edges.length} edges for ${graph.rootFunction}`
    );
  });
}

fitViewButton.addEventListener("click", () => {
  cy?.fit(cy.elements(), 42);
});

functionPicker.addEventListener("change", () => {
  const id = functionPicker.value;
  if (!id || id === "placeholder") {
    return;
  }

  vscode.postMessage({ type: "selectFunction", id });
  setStatus(`Requested function "${id}" from host...`);
});

window.addEventListener("message", (event: MessageEvent<HostToWebviewMessage>) => {
  const message = event.data;
  if (message.type === "graphList") {
    updatePicker(message.functions);
    return;
  }

  if (message.type === "render") {
    if (message.graph.rootFunction) {
      functionPicker.value = message.graph.rootFunction;
    }
    renderGraph(message.graph);
  }
});

window.addEventListener("resize", () => {
  if (!cy || !latestGraph || latestGraph.nodes.length === 0) {
    return;
  }

  cy.resize();
  cy.fit(cy.elements(), 42);
});

setGraphState("empty");
