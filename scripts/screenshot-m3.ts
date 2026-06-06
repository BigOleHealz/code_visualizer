import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { buildFlowGraphs } from "../src/parsing/parser";
import { SourceUnit } from "../src/providers/SourceProvider";

async function main(): Promise<void> {
  const rootDir = process.cwd();
  const fixturePath = path.join(
    rootDir,
    "fixtures",
    "python",
    "sample_control_flow.py"
  );

  const sourceText = await readFile(fixturePath, "utf8");
  const sourceUnit: SourceUnit = {
    uri: pathToFileURL(fixturePath).toString(),
    language: "python",
    text: sourceText
  };

  const graphs = await buildFlowGraphs([sourceUnit], {
    runtimeWasmPath: path.join(rootDir, "media", "grammars", "tree-sitter.wasm"),
    pythonGrammarWasmPath: path.join(
      rootDir,
      "media",
      "grammars",
      "tree-sitter-python.wasm"
    )
  });

  const graph = graphs[0];
  if (!graph) {
    throw new Error("No graph generated from the fixture.");
  }

  const artifactDir = path.join(rootDir, "artifacts");
  const htmlPath = path.join(artifactDir, "m3-preview.html");
  const screenshotPath = path.join(artifactDir, "m3-flowgraph.png");

  await mkdir(artifactDir, { recursive: true });

  const stylesheetUrl = pathToFileURL(path.join(rootDir, "media", "webview.css")).toString();
  const scriptUrl = pathToFileURL(path.join(rootDir, "media", "webview.js")).toString();
  const graphJson = JSON.stringify(graph).replace(/</g, "\\u003c");
  const graphListJson = JSON.stringify([
    {
      id: graph.rootFunction,
      label: graph.rootFunction
    }
  ]);

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <link rel="stylesheet" href="${stylesheetUrl}" />
    <title>M3 FlowGraph Screenshot</title>
    <script>
      window.acquireVsCodeApi = () => ({ postMessage: () => {} });
      window.__M3_GRAPH = ${graphJson};
      window.__M3_GRAPH_LIST = ${graphListJson};
    </script>
  </head>
  <body>
    <div id="app"></div>
    <script src="${scriptUrl}"></script>
    <script>
      setTimeout(() => {
        window.dispatchEvent(new MessageEvent("message", {
          data: { type: "graphList", functions: window.__M3_GRAPH_LIST }
        }));
        window.dispatchEvent(new MessageEvent("message", {
          data: { type: "render", graph: window.__M3_GRAPH }
        }));
      }, 50);
    </script>
  </body>
</html>`;

  await writeFile(htmlPath, html, "utf8");

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1680, height: 1080 } });
  await page.goto(pathToFileURL(htmlPath).toString());
  await page.waitForFunction(
    () => document.body?.dataset.graphState === "rendered"
  );
  await page.screenshot({ path: screenshotPath, fullPage: true });
  await browser.close();

  console.log(`Saved screenshot: ${screenshotPath}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
