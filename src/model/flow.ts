export type NodeKind =
  | "entry"
  | "exit"
  | "statement"
  | "conditional"
  | "loop"
  | "call"
  | "return";

export interface SourceRange {
  uri: string;
  startLine: number;
  startCol: number;
  endLine: number;
  endCol: number;
}

export interface FlowNode {
  id: string;
  kind: NodeKind;
  label: string;
  source: SourceRange;
  meta?: Record<string, unknown>;
}

export interface FlowEdge {
  id: string;
  source: string;
  target: string;
  label?: string;
  kind?: "branch" | "loop-back" | "sequence" | "call";
}

export interface FlowGraph {
  rootFunction: string;
  nodes: FlowNode[];
  edges: FlowEdge[];
}
