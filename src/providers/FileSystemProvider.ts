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

    return this.collectFromUri(this.target);
  }

  private async collectFromUri(target: vscode.Uri): Promise<SourceUnit[]> {
    const stat = await vscode.workspace.fs.stat(target);
    if (stat.type & vscode.FileType.Directory) {
      return this.collectFromDirectory(target);
    }

    const sourceUnit = await this.readSourceUnit(target);
    return sourceUnit ? [sourceUnit] : [];
  }

  private async collectFromDirectory(directory: vscode.Uri): Promise<SourceUnit[]> {
    const sourceUnits: SourceUnit[] = [];
    const entries = await vscode.workspace.fs.readDirectory(directory);

    for (const [name, entryType] of entries) {
      const childUri = vscode.Uri.joinPath(directory, name);
      if (entryType & vscode.FileType.Directory) {
        const nested = await this.collectFromDirectory(childUri);
        sourceUnits.push(...nested);
        continue;
      }

      if (!(entryType & vscode.FileType.File)) {
        continue;
      }

      const sourceUnit = await this.readSourceUnit(childUri);
      if (sourceUnit) {
        sourceUnits.push(sourceUnit);
      }
    }

    return sourceUnits;
  }

  private async readSourceUnit(uri: vscode.Uri): Promise<SourceUnit | undefined> {
    const extension = this.fileExtension(uri.path);
    if (!SUPPORTED_EXTENSIONS.has(extension)) {
      return undefined;
    }

    const language = this.toLanguage(extension);
    if (!language) {
      return undefined;
    }

    const bytes = await vscode.workspace.fs.readFile(uri);
    return {
      uri: uri.toString(),
      language,
      text: Buffer.from(bytes).toString("utf8")
    };
  }

  private fileExtension(path: string): string {
    const dotIndex = path.lastIndexOf(".");
    if (dotIndex === -1) {
      return "";
    }

    return path.slice(dotIndex);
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
