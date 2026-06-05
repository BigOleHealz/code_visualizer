# Visual Code Explorer

A VS Code extension scaffold for visualizing Python and TypeScript control flow in a webview panel.

This repository currently includes:

- Extension command and activation wiring
- Explorer context menu integration
- Extension host + webview build pipeline
- Minimal host/webview messaging scaffold
- Placeholder parser/provider/model files

Parsing and graph rendering are intentionally not implemented yet.

## Command

- `Visualize Codebase / File`

Available from:

- Command Palette
- Explorer right-click context menu

## Development

Install dependencies:

```bash
npm install
```

Build extension host + webview:

```bash
npm run build
```

Type-check:

```bash
npm run check
```

Run in Extension Development Host:

- Press `F5` in VS Code
- Or run launch config `Run Visual Code Explorer`

## Project Structure

Key paths:

- `src/extension.ts` - extension activation + command registration
- `src/panel/ExplorerPanel.ts` - webview lifecycle and message bridge
- `src/providers/` - source provider interface + filesystem stub
- `src/parsing/` - parser/transformer stubs
- `src/model/flow.ts` - language-agnostic flow graph types
- `src/editor/openSource.ts` - native editor jump helper
- `webview-src/` - webview app source
- `media/` - webview build output (+ grammar wasm destination)
- `dist/` - bundled extension host output
