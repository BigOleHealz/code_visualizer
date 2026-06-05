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
      return "pill";
    case "entry":
    case "exit":
      return "stadium";
    case "statement":
    default:
      return "rectangle";
  }
}
