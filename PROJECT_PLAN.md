# Project Plan: Visual Code & Architecture Explorer (VS Code Extension)

> **For:** Codex implementation agent
> **Goal:** Build a VS Code extension that parses Python and TypeScript codebases and renders them as interactive, modern-looking flowchart/logic diagrams in a webview. Clicking a node opens the source in the native VS Code editor.

---

## 1. Overview

A VS Code extension that statically analyzes a local Python and/or TypeScript codebase and visualizes **execution logic** — `if/then` branches, loops, and function calls — as an interactive flowchart inside a webview panel. This is a logic/control-flow diagram, **not** a file-dependency graph. The UI must look modern and polished (Linear/Figma quality), not like a generic node-graph or textbook flowchart.

**Out of scope for v1 (Day 2):** AWS account crawling and architecture visualization. Architect the parsing/render pipeline so a new "source provider" (AWS) can be added later without rewriting the core.

---

## 2. Tech Stack

| Layer | Choice | Notes |
|---|---|---|
| Extension host | TypeScript + VS Code Extension API | `F5` Extension Development Host for local testing — **no Marketplace submission** |
| Parsing | `web-tree-sitter` (WASM) | Grammars: `tree-sitter-python`, `tree-sitter-typescript` |
| Webview UI | TypeScript + bundled web app | Vite or esbuild for the webview bundle |
| Graph rendering | Cytoscape.js | + `cytoscape-dagre` (or `elkjs`) for hierarchical flowchart layout |
| Styling | Custom CSS using VS Code theme variables | Dark-first, custom polish on top |
| Editor integration | Native VS Code editor | Use `vscode.window.showTextDocument` + `Selection` — **do not embed a custom Monaco** |

> **Why tree-sitter (WASM):** one parsing engine for both languages, fast incremental parsing, full AST including control-flow nodes. Bundle `.wasm` grammars with the extension; do not require a local Python/Node toolchain.

---

## 3. Architecture

```
┌─────────────────────────────────────────────────────────┐
│ Extension Host (Node / TypeScript)                       │
│                                                          │
│  ┌──────────────┐   ┌──────────────┐   ┌─────────────┐   │
│  │ Command +    │   │ Source       │   │ Parser      │   │
│  │ Activation   │──▶│ Provider     │──▶│ (tree-      │   │
│  │              │   │ (FS / AWS*)  │   │  sitter)    │   │
│  └──────────────┘   └──────────────┘   └─────────────┘   │
│                                              │           │
│                                       ┌──────▼───────┐   │
│                                       │ AST → CFG    │   │
│                                       │ Transformer  │   │
│                                       └──────┬───────┘   │
│                                              │ graph JSON │
│                          postMessage ◀───────┘           │
│                              │                            │
│                              ▼                            │
└──────────────────────── Webview ────────────────────────┘
   ┌──────────────────────────────────────────────────┐
   │ Cytoscape render · layout · interactions · theme  │
   │  node click ──▶ postMessage ──▶ host opens file   │
   └──────────────────────────────────────────────────┘

* AWS provider = Day 2; interface stubbed in v1
```

### Key abstraction: `SourceProvider`
```ts
interface SourceProvider {
  id: string;                       // 'filesystem' | 'aws' (day 2)
  collect(): Promise<SourceUnit[]>; // files or resources to analyze
}
interface SourceUnit {
  uri: string;
  language: 'python' | 'typescript';
  text: string;
}
```
v1 ships `FileSystemProvider`. Day 2 adds `AwsProvider` implementing the same interface.

---

## 4. Control-Flow Model (the core data structure)

Define a language-agnostic graph the renderer consumes. The AST→CFG transformer is the only language-specific layer.

```ts
type NodeKind =
  | 'entry' | 'exit'
  | 'statement'        // assignment, call, expression
  | 'conditional'      // if / elif / else / ternary / switch
  | 'loop'             // for / while / forEach / map / comprehension
  | 'call'             // function/method invocation (linkable)
  | 'return';

interface FlowNode {
  id: string;
  kind: NodeKind;
  label: string;           // human-readable, truncated source
  source: {                // for click-to-open
    uri: string;
    startLine: number; startCol: number;
    endLine: number;   endCol: number;
  };
  meta?: Record<string, unknown>;
}

interface FlowEdge {
  id: string;
  source: string;          // node id
  target: string;          // node id
  label?: string;          // 'true' | 'false' | 'loop' | 'next' | case value
  kind?: 'branch' | 'loop-back' | 'sequence' | 'call';
}

interface FlowGraph {
  rootFunction: string;
  nodes: FlowNode[];
  edges: FlowEdge[];
}
```

### Node-shape mapping (renderer)
| Logic construct | Shape | Notes |
|---|---|---|
| `if` / `elif` / `else` / ternary / `switch` | Diamond | branch edges labeled `true` / `false` / case value |
| Statement / assignment / expression | Rounded rectangle | |
| Function / method call | Rectangle (accent border) | clickable → jump to definition if in-codebase |
| Loop (`for`/`while`/`forEach`/`map`/comprehension) | Hexagon or stadium | `loop-back` edge labeled `loop`; exit edge labeled `done` |
| `return` | Pill / terminator | |
| Entry / Exit | Stadium (start/end) | |

---

## 5. Parsing Requirements

### Python (`tree-sitter-python`)
Handle and map to CFG nodes:
- `if_statement`, `elif_clause`, `else_clause`, conditional expressions (ternary)
- `for_statement`, `while_statement`, list/dict/set comprehensions (treat as loop)
- `function_definition`, `call`, `return_statement`
- `try/except/finally` → conditional-like branches (`except` = branch)
- `match_statement` (3.10+) → conditional with case labels

### TypeScript (`tree-sitter-typescript`)
Handle and map to CFG nodes:
- `if_statement`, `else_clause`, ternary (`ternary_expression`)
- `for_statement`, `for_in_statement`, `while_statement`, `do_statement`
- Array iteration callbacks: `.forEach`, `.map`, `.filter`, `.reduce` → loop nodes
- `function_declaration`, `arrow_function`, `method_definition`, `call_expression`, `return_statement`
- `switch_statement` → conditional with case branches
- `try/catch/finally` → branch nodes

> **Granularity for v1:** Build the CFG **per function**. The initial view shows a function picker / call-graph overview; selecting a function renders its internal control-flow diagram. Avoid trying to render an entire repo's statements in one canvas (unreadable). Cross-function `call` nodes link to the target function's diagram.

---

## 6. UI / UX Requirements

Must look **modern and visually impressive** — dark-first, Linear/Figma quality.

- **Theme:** Dark default; honor VS Code theme variables but layer custom polish (subtle gradients, soft shadows, rounded corners, refined color accents). Light theme acceptable but secondary.
- **Typography:** Clean, legible (e.g., Inter / system UI); monospace for code snippets in nodes.
- **Nodes:** Distinct, well-spaced shapes per logic type; readable labels with truncation + tooltip on hover showing full source line.
- **Edges:** Smooth bezier/taxi routing; clear branch labels (`true`/`false`/`loop`); animated flow direction is a nice-to-have.
- **Interactions:**
  - Pan / zoom / fit-to-view
  - Click node → host opens file at exact line/column in native editor and reveals/selects the range
  - Hover → tooltip with full source line
  - Collapse/expand nested blocks (nice-to-have)
  - Minimap for large diagrams (nice-to-have)
- **Layout:** Hierarchical top-down (dagre/elk), readable as a flowchart — not a force-directed hairball.
- **Empty/loading states:** Polished skeleton/loading and "no functions found" states.

---

## 7. Commands & Activation

- Command: **"Visualize Codebase / File"** (palette + right-click on file or folder in Explorer)
- Activation: on command, on `.py` / `.ts` / `.tsx` files
- Webview panel opens beside the editor (`ViewColumn.Beside`)
- Webview ↔ host messaging contract:
  - host → webview: `{ type: 'render', graph: FlowGraph }`, `{ type: 'graphList', functions: [...] }`
  - webview → host: `{ type: 'openSource', source: {...} }`, `{ type: 'selectFunction', id }`

---

## 8. Project Structure

```
visual-code-explorer/
├── package.json                 # extension manifest, commands, contributes
├── tsconfig.json
├── esbuild.js / vite.config.ts  # bundles host + webview
├── src/
│   ├── extension.ts             # activate(), command registration
│   ├── panel/
│   │   └── ExplorerPanel.ts     # webview lifecycle + messaging
│   ├── providers/
│   │   ├── SourceProvider.ts    # interface
│   │   └── FileSystemProvider.ts
│   ├── parsing/
│   │   ├── parser.ts            # tree-sitter init + grammar loading
│   │   ├── python.ts            # Python AST → FlowGraph
│   │   └── typescript.ts        # TS AST → FlowGraph
│   ├── model/
│   │   └── flow.ts              # FlowGraph types
│   └── editor/
│       └── openSource.ts        # jump to file/line in native editor
├── media/                       # webview bundle output + wasm grammars
│   ├── webview.js
│   ├── webview.css
│   └── grammars/*.wasm
└── webview-src/                 # webview app source
    ├── main.ts                  # cytoscape setup, messaging
    ├── styles.css               # the "sexy" theme
    └── shapes.ts                # node-kind → cytoscape style mapping
```

---

## 9. Implementation Milestones

**M1 — Scaffold & webview round-trip**
- Extension scaffold, command, webview panel opens beside editor
- Bundling pipeline for host + webview
- Verify host↔webview postMessage both directions
- *Acceptance:* command opens a styled empty panel that can receive/send messages

**M2 — Parsing pipeline (Python first)**
- Load `web-tree-sitter` + Python grammar (WASM)
- `FileSystemProvider` collects target file(s)
- Python AST → `FlowGraph` for a single function (if/loop/call/return)
- *Acceptance:* a sample `.py` function produces a correct `FlowGraph` JSON

**M3 — Rendering**
- Cytoscape + dagre/elk hierarchical layout in webview
- Shape mapping per `NodeKind`; branch/loop edge labels
- Dark, polished theme; pan/zoom/fit
- *Acceptance:* the M2 graph renders as a readable, good-looking flowchart

**M4 — Click-to-open**
- Node click → `openSource` message → native editor opens file, reveals + selects exact range
- *Acceptance:* clicking any node jumps to the right line/column

**M5 — TypeScript support**
- Add TS/TSX grammar + `typescript.ts` transformer (incl. `.map`/`.forEach` as loops, ternaries, switch, try/catch)
- *Acceptance:* a sample `.ts` function renders correctly

**M6 — Multi-function navigation & polish**
- Function picker / call-graph overview; cross-function `call` nodes navigate between diagrams
- Tooltips, loading/empty states, fit-to-view, minimap (nice-to-have)
- *Acceptance:* can browse a multi-function file end-to-end smoothly

---

## 10. Day 2 (do not implement now — keep seams clean)
- `AwsProvider implements SourceProvider`: read creds from `~/.aws/credentials` or env vars
- Crawl account resources (Lambda, S3, DynamoDB, API Gateway, Step Functions, etc.)
- Map resources + invocations/data flow into the same `FlowGraph` model so the existing renderer just works
- AWS service iconography for nodes

---

## 11. Constraints & Non-Goals
- **No Marketplace submission** — local dev (`F5`) only.
- **Do not embed a custom Monaco editor** — use the native VS Code editor for all code viewing/editing.
- **Do not build a file-dependency graph** — the deliverable is a control-flow/logic diagram.
- v1 scope: Python + TypeScript only.
- Keep the AST→CFG layer the *only* language-specific code; everything downstream consumes `FlowGraph`.

---

## 12. Acceptance Criteria (v1 done)
1. Run extension via `F5`; command visualizes a selected Python or TypeScript file.
2. Output is a readable flowchart: diamonds for conditionals, labeled `true`/`false`/`loop` edges, loop shapes, terminators.
3. UI is dark, modern, and polished (not a generic node graph).
4. Clicking any node opens the exact source location in the native editor.
5. Both Python and TypeScript files parse and render correctly.
6. Architecture cleanly allows adding the AWS provider later with no renderer changes.