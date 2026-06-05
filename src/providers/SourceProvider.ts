export type SourceLanguage = "python" | "typescript";

export interface SourceUnit {
  uri: string;
  language: SourceLanguage;
  text: string;
}

export interface SourceProvider {
  id: string;
  collect(): Promise<SourceUnit[]>;
}
