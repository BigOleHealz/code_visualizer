import * as vscode from "vscode";
import { SourceRange } from "../model/flow";

export async function openSourceInEditor(source: SourceRange): Promise<void> {
  const document = await vscode.workspace.openTextDocument(resolveUri(source.uri));
  const editor = await vscode.window.showTextDocument(document, { preview: false });

  const start = clampPosition(document, source.startLine, source.startCol);
  const endCandidate = clampPosition(document, source.endLine, source.endCol);
  const end = endCandidate.isBefore(start) ? start : endCandidate;
  const range = new vscode.Range(start, end);

  editor.selection = new vscode.Selection(start, end);
  editor.revealRange(range, vscode.TextEditorRevealType.InCenterIfOutsideViewport);
}

function resolveUri(raw: string): vscode.Uri {
  if (raw.startsWith("file://") || raw.includes("://")) {
    return vscode.Uri.parse(raw);
  }

  return vscode.Uri.file(raw);
}

function clampPosition(
  document: vscode.TextDocument,
  requestedLine: number,
  requestedCol: number
): vscode.Position {
  const lastLine = Math.max(document.lineCount - 1, 0);
  const line = Math.min(Math.max(requestedLine, 0), lastLine);
  const lineText = document.lineAt(line).text;
  const col = Math.min(Math.max(requestedCol, 0), lineText.length);

  return new vscode.Position(line, col);
}
