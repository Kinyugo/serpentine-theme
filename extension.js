// Serpentine ownership: brightness = who owns a name, at three steps — this file, this project, external.
// Pylance only says `library` ("declared in another file"), so it can't tell your other modules from the stdlib or
// site-packages. A definition lookup can: this script asks where each `library` name is defined and, when that is
// inside the workspace (and not an installed environment), paints it with the project step over the theme's colour.
// It only paints while Serpentine is the active theme and `serpentine.ownership.enabled` is on.
const vscode = require("vscode");
const fs = require("fs");

const THEME = "Serpentine Dark";

// Per language: which semantic tokens name something whose owner matters, and which ladder (call / type) they use.
// Tokens without `library` are defined in this file and keep the theme's brightest step.
const LANGUAGES = {
  python: (type, modifiers) => {
    if (!modifiers.includes("library")) return null;
    if (type === "function" || type === "method") return "call";
    if (type === "class" || type === "enum" || type === "type") return "type";
    return null;
  },
};

// Path segments that mean "installed here, not written here", even inside a workspace folder.
const INSTALLED = /[\\/](\.?venv|env|site-packages|dist-packages|node_modules|typeshed[^\\/]*|\.tox|\.nox)[\\/]/;

const decorations = {
  call: vscode.window.createTextEditorDecorationType({ color: new vscode.ThemeColor("serpentine.ownership.projectCall") }),
  type: vscode.window.createTextEditorDecorationType({ color: new vscode.ThemeColor("serpentine.ownership.projectType") }),
};

// Definition lookups keyed by the token's line text and column, so unchanged lines stay cached across edits.
const owners = new Map();
const log = vscode.window.createOutputChannel("Serpentine Ownership");

// The theme in use: with auto-detect on, VS Code picks the preferred theme for the OS colour scheme.
function serpentineActive() {
  const workbench = vscode.workspace.getConfiguration("workbench");
  if (vscode.workspace.getConfiguration("window").get("autoDetectColorScheme")) {
    const kind = vscode.window.activeColorTheme.kind;
    const dark = kind === vscode.ColorThemeKind.Dark || kind === vscode.ColorThemeKind.HighContrast;
    return workbench.get(dark ? "preferredDarkColorTheme" : "preferredLightColorTheme") === THEME;
  }
  return workbench.get("colorTheme") === THEME;
}

function enabled() {
  return serpentineActive() && vscode.workspace.getConfiguration("serpentine.ownership").get("enabled", true);
}

function isProject(uri) {
  return uri.scheme === "file" && !INSTALLED.test(uri.fsPath) && vscode.workspace.getWorkspaceFolder(uri) !== undefined;
}

async function semanticTokens(uri) {
  const legend = await vscode.commands.executeCommand("vscode.provideDocumentSemanticTokensLegend", uri);
  const tokens = await vscode.commands.executeCommand("vscode.provideDocumentSemanticTokens", uri);
  if (!legend || !tokens?.data?.length) return null;
  const decoded = [];
  let line = 0;
  let char = 0;
  for (let i = 0; i < tokens.data.length; i += 5) {
    const [dLine, dChar, length, typeIndex, modifierBits] = tokens.data.subarray(i, i + 5);
    line += dLine;
    char = dLine ? dChar : char + dChar;
    decoded.push({
      line,
      char,
      length,
      type: legend.tokenTypes[typeIndex],
      modifiers: legend.tokenModifiers.filter((_, bit) => modifierBits & (1 << bit)),
    });
  }
  return decoded;
}

async function ownerOf(document, token) {
  const key = `${document.uri}\u0000${document.lineAt(token.line).text}\u0000${token.char}`;
  if (!owners.has(key)) {
    owners.set(
      key,
      vscode.commands
        .executeCommand("vscode.executeDefinitionProvider", document.uri, new vscode.Position(token.line, token.char))
        .then((found) => {
          const target = found?.[0]?.targetUri ?? found?.[0]?.uri;
          return target && isProject(target) ? "project" : "external";
        }, () => "external")
    );
  }
  return owners.get(key);
}

// Run `work` over `items` with at most `limit` in flight; definition lookups queue behind Pylance's analysis.
async function pooled(items, limit, work) {
  const results = new Array(items.length);
  let next = 0;
  const lanes = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await work(items[index]);
    }
  });
  await Promise.all(lanes);
  return results;
}

function clear(editor) {
  for (const decoration of Object.values(decorations)) editor.setDecorations(decoration, []);
}

// Returns false when the language server has no tokens yet, so the caller retries.
async function paint(editor) {
  const document = editor.document;
  const ladderOf = LANGUAGES[document.languageId];
  if (!ladderOf || document.uri.scheme !== "file") return true;
  if (!enabled()) {
    clear(editor);
    return true;
  }
  const version = document.version;
  const started = Date.now();
  const tokens = await semanticTokens(document.uri);
  if (!tokens) return false;
  const candidates = tokens.map((token) => ({ token, ladder: ladderOf(token.type, token.modifiers) })).filter((c) => c.ladder);
  const verdicts = await pooled(candidates, 8, (c) => ownerOf(document, c.token));
  if (document.version !== version || !enabled()) return true;
  const ranges = { call: [], type: [] };
  candidates.forEach((c, index) => {
    if (verdicts[index] === "project") {
      ranges[c.ladder].push(new vscode.Range(c.token.line, c.token.char, c.token.line, c.token.char + c.token.length));
    }
  });
  for (const ladder of Object.keys(decorations)) editor.setDecorations(decorations[ladder], ranges[ladder]);
  const project = ranges.call.length + ranges.type.length;
  log.appendLine(
    `${vscode.workspace.asRelativePath(document.uri)}: ${candidates.length} library names, ${project} project, ` +
      `${candidates.length - project} external, ${Date.now() - started} ms`
  );
  writeStats(document, candidates, verdicts, Date.now() - started);
  return true;
}

// Audit hook: with SERPENTINE_OWNERSHIP_STATS=<file>, record what was classified and how long it took.
function writeStats(document, candidates, verdicts, ms) {
  const file = process.env.SERPENTINE_OWNERSHIP_STATS;
  if (!file) return;
  const stats = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
  stats[document.uri.fsPath] = {
    ms,
    names: candidates.map((c, index) => ({
      line: c.token.line + 1,
      text: document.getText(new vscode.Range(c.token.line, c.token.char, c.token.line, c.token.char + c.token.length)),
      type: [c.token.type, ...c.token.modifiers].join("."),
      owner: verdicts[index],
    })),
  };
  fs.writeFileSync(file, JSON.stringify(stats, null, 1));
}

// Pylance answers with no tokens until its first analysis finishes, so retry a fresh editor for up to a minute.
async function paintWhenReady(editor) {
  for (let attempt = 0; attempt < 60; attempt++) {
    if (await paint(editor)) return;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
}

exports.activate = (context) => {
  const pending = new Map();
  const schedule = (editor, delay) => {
    clearTimeout(pending.get(editor.document.uri.toString()));
    pending.set(editor.document.uri.toString(), setTimeout(() => paintWhenReady(editor), delay));
  };
  const repaintAll = () => vscode.window.visibleTextEditors.forEach((editor) => schedule(editor, 0));
  context.subscriptions.push(
    log,
    ...Object.values(decorations),
    vscode.window.onDidChangeVisibleTextEditors((editors) => editors.forEach((editor) => schedule(editor, 100))),
    vscode.workspace.onDidChangeTextDocument((event) =>
      vscode.window.visibleTextEditors
        .filter((editor) => editor.document === event.document)
        .forEach((editor) => schedule(editor, 500))
    ),
    vscode.window.onDidChangeActiveColorTheme(repaintAll),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (
        event.affectsConfiguration("serpentine.ownership") ||
        event.affectsConfiguration("workbench.colorTheme") ||
        event.affectsConfiguration("workbench.preferredDarkColorTheme") ||
        event.affectsConfiguration("workbench.preferredLightColorTheme") ||
        event.affectsConfiguration("window.autoDetectColorScheme")
      ) {
        repaintAll();
      }
    })
  );
  repaintAll();
};
