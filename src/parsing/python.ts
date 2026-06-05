import { FlowEdge, FlowGraph, FlowNode, SourceRange } from "../model/flow";
import { SourceUnit } from "../providers/SourceProvider";
import type { Node as SyntaxNode } from "web-tree-sitter";

interface Segment {
  entryId: string;
  continueTails: TailRef[];
  exitTails: TailRef[];
}

interface TailRef {
  from: string;
  label?: string;
  kind?: FlowEdge["kind"];
}

const COMPREHENSION_TYPES = new Set([
  "list_comprehension",
  "set_comprehension",
  "dictionary_comprehension",
  "generator_expression"
]);

export function parsePythonSource(
  unit: SourceUnit,
  rootNode: SyntaxNode
): FlowGraph[] {
  const functionNodes = collectFunctionDefinitions(rootNode);
  return functionNodes.map((functionNode) =>
    buildFunctionGraph(unit.uri, functionNode)
  );
}

class PythonFlowGraphBuilder {
  private readonly nodes: FlowNode[] = [];
  private readonly edges: FlowEdge[] = [];
  private nodeCounter = 0;
  private edgeCounter = 0;

  public constructor(private readonly uri: string) {}

  public build(functionNode: SyntaxNode): FlowGraph {
    const functionNameNode = functionNode.childForFieldName("name");
    const functionName = functionNameNode?.text ?? "anonymous_function";

    const entryId = this.createNode(
      "entry",
      `entry: ${functionName}`,
      functionNode
    );
    const exitId = this.createNode("exit", `exit: ${functionName}`, functionNode);

    const body = functionNode.childForFieldName("body");
    const bodyStatements = getBlockStatements(body);

    if (bodyStatements.length === 0) {
      this.addEdge(entryId, exitId, "next", "sequence");
    } else {
      const bodySegment = this.buildStatements(bodyStatements);
      this.connectTails([{ from: entryId }], bodySegment.entryId);
      this.connectTails(bodySegment.continueTails, exitId);
      this.connectTails(bodySegment.exitTails, exitId);
    }

    return {
      rootFunction: functionName,
      nodes: this.nodes,
      edges: this.edges
    };
  }

  private buildStatements(statements: SyntaxNode[]): Segment {
    let firstEntry = "";
    let continueTails: TailRef[] = [];
    let exitTails: TailRef[] = [];

    for (const statement of statements) {
      const segment = this.buildStatement(statement);
      if (!firstEntry) {
        firstEntry = segment.entryId;
      } else {
        this.connectTails(continueTails, segment.entryId);
      }

      continueTails = segment.continueTails;
      exitTails = [...exitTails, ...segment.exitTails];
    }

    if (!firstEntry) {
      throw new Error("buildStatements requires at least one statement.");
    }

    return {
      entryId: firstEntry,
      continueTails,
      exitTails
    };
  }

  private buildStatement(statement: SyntaxNode): Segment {
    if (statement.type === "if_statement") {
      return this.buildIfStatement(statement);
    }

    if (statement.type === "for_statement" || statement.type === "while_statement") {
      return this.buildLoopStatement(statement);
    }

    if (statement.type === "try_statement") {
      return this.buildTryStatement(statement);
    }

    if (statement.type === "return_statement") {
      const returnNodeId = this.createNode(
        "return",
        toLabel(statement, "return"),
        statement
      );
      return {
        entryId: returnNodeId,
        continueTails: [],
        exitTails: [{ from: returnNodeId }]
      };
    }

    const isComprehension = hasDescendantType(statement, COMPREHENSION_TYPES);
    const isCall = hasDescendantType(statement, new Set(["call"]));
    const kind = isComprehension ? "loop" : isCall ? "call" : "statement";
    const nodeId = this.createNode(kind, toLabel(statement, kind), statement);

    return {
      entryId: nodeId,
      continueTails: [{ from: nodeId }],
      exitTails: []
    };
  }

  private buildIfStatement(ifNode: SyntaxNode): Segment {
    const conditionNode = ifNode.childForFieldName("condition") ?? ifNode;
    const conditionId = this.createNode(
      "conditional",
      `if ${toLabel(conditionNode, "condition")}`,
      conditionNode
    );

    const consequenceNode = ifNode.childForFieldName("consequence");
    const consequenceSegment = this.buildBodySegment(consequenceNode, ifNode);
    this.addEdge(conditionId, consequenceSegment.entryId, "true", "branch");

    const continueTails: TailRef[] = [...consequenceSegment.continueTails];
    const exitTails: TailRef[] = [...consequenceSegment.exitTails];

    let falseTail: TailRef = {
      from: conditionId,
      label: "false",
      kind: "branch"
    };

    const elifClauses = ifNode.namedChildren.filter(
      (child) => child.type === "elif_clause"
    );
    for (const elifClause of elifClauses) {
      const elifCondition = elifClause.childForFieldName("condition") ?? elifClause;
      const elifConditionId = this.createNode(
        "conditional",
        `elif ${toLabel(elifCondition, "condition")}`,
        elifCondition
      );
      this.connectTails([falseTail], elifConditionId);

      const elifBody = elifClause.childForFieldName("consequence");
      const elifSegment = this.buildBodySegment(elifBody, elifClause);
      this.addEdge(elifConditionId, elifSegment.entryId, "true", "branch");

      continueTails.push(...elifSegment.continueTails);
      exitTails.push(...elifSegment.exitTails);

      falseTail = {
        from: elifConditionId,
        label: "false",
        kind: "branch"
      };
    }

    const elseClause = ifNode.namedChildren.find(
      (child) => child.type === "else_clause"
    );

    if (elseClause) {
      const elseBody =
        elseClause.childForFieldName("body") ??
        elseClause.namedChildren.find((child) => child.type === "block");
      const elseSegment = this.buildBodySegment(elseBody, elseClause);
      this.connectTails([falseTail], elseSegment.entryId);

      continueTails.push(...elseSegment.continueTails);
      exitTails.push(...elseSegment.exitTails);
    } else {
      continueTails.push(falseTail);
    }

    return {
      entryId: conditionId,
      continueTails,
      exitTails
    };
  }

  private buildLoopStatement(loopNode: SyntaxNode): Segment {
    const loopLabel =
      loopNode.type === "for_statement"
        ? toForLoopLabel(loopNode)
        : toWhileLoopLabel(loopNode);
    const loopId = this.createNode("loop", loopLabel, loopNode);

    const bodyNode = loopNode.childForFieldName("body");
    const bodySegment = this.buildBodySegment(bodyNode, loopNode);

    this.addEdge(loopId, bodySegment.entryId, "loop", "branch");
    this.connectTails(bodySegment.continueTails, loopId, {
      label: "loop",
      kind: "loop-back"
    });

    return {
      entryId: loopId,
      continueTails: [{ from: loopId, label: "done", kind: "branch" }],
      exitTails: bodySegment.exitTails
    };
  }

  private buildTryStatement(tryNode: SyntaxNode): Segment {
    const decisionId = this.createNode("conditional", "try/except", tryNode);

    const tryBody =
      tryNode.childForFieldName("body") ??
      tryNode.namedChildren.find((child) => child.type === "block");
    const trySegment = this.buildBodySegment(tryBody, tryNode);
    this.addEdge(decisionId, trySegment.entryId, "try", "branch");

    const continueTails: TailRef[] = [...trySegment.continueTails];
    const exitTails: TailRef[] = [...trySegment.exitTails];

    const exceptClauses = tryNode.namedChildren.filter(
      (child) => child.type === "except_clause"
    );

    for (const exceptClause of exceptClauses) {
      const exceptLabel = getExceptLabel(exceptClause);
      const exceptBody =
        exceptClause.childForFieldName("body") ??
        exceptClause.namedChildren.find((child) => child.type === "block");
      const exceptSegment = this.buildBodySegment(exceptBody, exceptClause);

      this.addEdge(decisionId, exceptSegment.entryId, exceptLabel, "branch");
      continueTails.push(...exceptSegment.continueTails);
      exitTails.push(...exceptSegment.exitTails);
    }

    return {
      entryId: decisionId,
      continueTails,
      exitTails
    };
  }

  private buildBodySegment(
    bodyNode: SyntaxNode | null | undefined,
    anchorNode: SyntaxNode
  ): Segment {
    const statements = getBlockStatements(bodyNode);
    if (statements.length === 0) {
      const emptyNodeId = this.createNode("statement", "pass", anchorNode);
      return {
        entryId: emptyNodeId,
        continueTails: [{ from: emptyNodeId }],
        exitTails: []
      };
    }

    return this.buildStatements(statements);
  }

  private createNode(
    kind: FlowNode["kind"],
    label: string,
    sourceNode: SyntaxNode
  ): string {
    this.nodeCounter += 1;
    const id = `n${this.nodeCounter}`;

    this.nodes.push({
      id,
      kind,
      label,
      source: toSourceRange(this.uri, sourceNode)
    });

    return id;
  }

  private addEdge(
    source: string,
    target: string,
    label?: string,
    kind?: FlowEdge["kind"]
  ): void {
    this.edgeCounter += 1;
    this.edges.push({
      id: `e${this.edgeCounter}`,
      source,
      target,
      label,
      kind
    });
  }

  private connectTails(
    tails: TailRef[],
    target: string,
    override?: { label?: string; kind?: FlowEdge["kind"] }
  ): void {
    for (const tail of tails) {
      this.addEdge(
        tail.from,
        target,
        override?.label ?? tail.label,
        override?.kind ?? tail.kind ?? "sequence"
      );
    }
  }
}

function buildFunctionGraph(uri: string, functionNode: SyntaxNode): FlowGraph {
  const builder = new PythonFlowGraphBuilder(uri);
  return builder.build(functionNode);
}

function collectFunctionDefinitions(rootNode: SyntaxNode): SyntaxNode[] {
  const results: SyntaxNode[] = [];
  const stack: SyntaxNode[] = [rootNode];

  while (stack.length > 0) {
    const current = stack.pop();
    if (!current) {
      continue;
    }

    if (current.type === "function_definition") {
      results.push(current);
    }

    for (const child of current.namedChildren) {
      stack.push(child);
    }
  }

  return results;
}

function getBlockStatements(
  bodyNode: SyntaxNode | null | undefined
): SyntaxNode[] {
  if (!bodyNode) {
    return [];
  }

  if (bodyNode.type !== "block") {
    return [bodyNode];
  }

  return bodyNode.namedChildren.filter((child) => child.type !== "comment");
}

function hasDescendantType(
  node: SyntaxNode,
  matchTypes: Set<string>
): boolean {
  const stack: SyntaxNode[] = [node];
  while (stack.length > 0) {
    const current = stack.pop();
    if (!current) {
      continue;
    }

    if (matchTypes.has(current.type)) {
      return true;
    }

    for (const child of current.namedChildren) {
      stack.push(child);
    }
  }

  return false;
}

function getExceptLabel(exceptClause: SyntaxNode): string {
  const exceptTypeNode = exceptClause.childForFieldName("value");
  if (!exceptTypeNode) {
    return "except";
  }

  return `except ${toLabel(exceptTypeNode, "exception")}`;
}

function toForLoopLabel(loopNode: SyntaxNode): string {
  const iterator = loopNode.childForFieldName("left");
  const iterable = loopNode.childForFieldName("right");
  if (iterator && iterable) {
    return `for ${toLabel(iterator, "item")} in ${toLabel(iterable, "iterable")}`;
  }

  return `for ${toLabel(loopNode, "loop")}`;
}

function toWhileLoopLabel(loopNode: SyntaxNode): string {
  const condition = loopNode.childForFieldName("condition");
  if (condition) {
    return `while ${toLabel(condition, "condition")}`;
  }

  return `while ${toLabel(loopNode, "loop")}`;
}

function toSourceRange(uri: string, node: SyntaxNode): SourceRange {
  return {
    uri,
    startLine: node.startPosition.row,
    startCol: node.startPosition.column,
    endLine: node.endPosition.row,
    endCol: node.endPosition.column
  };
}

function toLabel(node: SyntaxNode, fallback: string): string {
  const compact = node.text.replace(/\s+/g, " ").trim();
  if (!compact) {
    return fallback;
  }

  if (compact.length <= 72) {
    return compact;
  }

  return `${compact.slice(0, 69)}...`;
}
