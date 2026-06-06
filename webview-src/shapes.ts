export type WebviewNodeKind =
  | "entry"
  | "exit"
  | "statement"
  | "conditional"
  | "loop"
  | "call"
  | "return";

export function nodeShapeForKind(kind: WebviewNodeKind): string {
  switch (kind) {
    case "conditional":
      return "diamond";
    case "loop":
      return "hexagon";
    case "call":
      return "round-rectangle";
    case "return":
      return "ellipse";
    case "entry":
    case "exit":
      return "round-rectangle";
    case "statement":
    default:
      return "round-rectangle";
  }
}
