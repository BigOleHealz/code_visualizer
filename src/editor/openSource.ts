import * as vscode from "vscode";
import { SourceRange } from "../model/flow";

export async function openSourceInEditor(source: SourceRange): Promise<void> {
  const document = await vscode.workspace.openTextDocument(vscode.Uri.parse(source.uri));
  const editor = await vscode.window.showTextDocument(document, { preview: false });

  const start = new vscode.Position(source.startLine, source.startCol);
  const end = new vscode.Position(source.endLine, source.endCol);
  const range = new vscode.Range(start, end);

  editor.selection = new vscode.Selection(start, end);
  editor.revealRange(range, vscode.TextEditorRevealType.InCenterIfOutsideViewport);
}
