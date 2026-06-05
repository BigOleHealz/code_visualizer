import * as vscode from "vscode";
import { SourceLanguage, SourceProvider, SourceUnit } from "./SourceProvider";

const SUPPORTED_EXTENSIONS = new Set([".py", ".ts", ".tsx"]);

export class FileSystemProvider implements SourceProvider {
  public readonly id = "filesystem";

  public constructor(private readonly target?: vscode.Uri) {}

  public async collect(): Promise<SourceUnit[]> {
    if (!this.target) {
      return [];
    }

    const stat = await vscode.workspace.fs.stat(this.target);
    if (stat.type & vscode.FileType.Directory) {
      return [];
    }

    const extension = this.target.path.slice(this.target.path.lastIndexOf("."));
    if (!SUPPORTED_EXTENSIONS.has(extension)) {
      return [];
    }

    const language = this.toLanguage(extension);
    if (!language) {
      return [];
    }

    const bytes = await vscode.workspace.fs.readFile(this.target);

    return [
      {
        uri: this.target.toString(),
        language,
        text: Buffer.from(bytes).toString("utf8")
      }
    ];
  }

  private toLanguage(extension: string): SourceLanguage | undefined {
    if (extension === ".py") {
      return "python";
    }

    if (extension === ".ts" || extension === ".tsx") {
      return "typescript";
    }

    return undefined;
  }
}
