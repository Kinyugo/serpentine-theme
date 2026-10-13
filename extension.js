// Serpentine ownership: brightness = who owns a name, at three steps — this file, this project, external.
// Pylance only says `library` ("declared in another file"), so it can't tell your other modules from the stdlib or
// site-packages. A definition lookup can: this script asks where each `library` name is defined and, when that is
// inside the workspace (and not an installed environment), paints it with the project step over the theme's colour.
// It also gives plain-assignment type aliases the type colours Pylance doesn't (see `python` below), and adds the
// opt-in font weights (see `weights`).
// It only paints while Serpentine is the active theme and `serpentine.ownership.enabled` is on.
const vscode = require("vscode");
const fs = require("fs");

const THEME = "Serpentine Dark";

// Token kinds a language table can return, and how each is painted once its owner is known
// ("local" = defined in this file, "project" = another workspace file, "external" = anything else).
//   library          a name the language server already marks as declared elsewhere: only the project step needs paint
//   alias            a type alias the server reports as a plain variable: every owner needs the type colour
//   aliasDeclaration a type alias's definition: the type-declaration colour, no lookup
const PAINT = {
  library: { call: { project: "projectCall" }, type: { project: "projectType" } },
  alias: { type: { local: "localType", project: "projectType", external: "externalType" } },
  aliasDeclaration: { type: { local: "typeDeclaration" } },
};

// Per language: which semantic tokens name something whose owner matters, with their kind and ladder.
const LANGUAGES = {
  python: (tokens, textOf, lineOf) => {
    // Plain-assignment aliases (`Response = Success | Error`) are variables to Pylance: `variable` at the import,
    // `variable.typeHint` in annotations, and no `library` even when imported. A name used as a type hint anywhere in
    // the file, or assigned nothing but types, is an alias, and all of its occurrences take the type ladder.
    // (`type X = ...` and `X: TypeAlias = ...` already arrive as classes.)
    const aliases = new Set();
    const declarations = new Set();
    tokens.forEach((token, index) => {
      if (token.type !== "variable" || token.modifiers.includes("readonly")) return;
      if (token.modifiers.includes("typeHint")) aliases.add(textOf(token));
      if (token.modifiers.includes("declaration") && assignsOnlyTypes(tokens, index, lineOf)) {
        aliases.add(textOf(token));
        declarations.add(token);
      }
    });
    return tokens.flatMap((token) => {
      if (declarations.has(token)) return [{ token, kind: "aliasDeclaration", ladder: "type" }];
      if (token.type === "variable" && !token.modifiers.includes("readonly") && aliases.has(textOf(token))) {
        return [{ token, kind: "alias", ladder: "type" }];
      }
      if (!token.modifiers.includes("library")) return [];
      if (token.type === "function" || token.type === "method") return [{ token, kind: "library", ladder: "call" }];
      if (token.type === "class" || token.type === "enum" || token.type === "type") {
        return [{ token, kind: "library", ladder: "type" }];
      }
      return [];
    });
  },
};

// `Name = A | B[C, None]` on one line: the right-hand side holds only type names (at least one) and type punctuation.
function assignsOnlyTypes(tokens, index, lineOf) {
  const declared = tokens[index];
  const rest = lineOf(declared.line).slice(declared.char + declared.length);
  if (!/^\s*=\s*[\w\s|.\[\],]+?\s*(#.*)?$/.test(rest)) return false;
  const right = tokens.filter((token) => token.line === declared.line && token.char > declared.char);
  const isType = (token) =>
    ["class", "enum", "type"].includes(token.type) || (token.type === "variable" && token.modifiers.includes("typeHint"));
  return right.some(isType) && right.every((token) => isType(token) || ["module", "builtinConstant"].includes(token.type));
}

// Path segments that mean "installed here, not written here", even inside a workspace folder.
const INSTALLED = /[\\/](\.?venv|env|site-packages|dist-packages|node_modules|typeshed[^\\/]*|\.tox|\.nox)[\\/]/;

const decorations = Object.fromEntries(
  ["projectCall", "projectType", "externalType", "localType", "typeDeclaration"].map((name) => [
    name,
    vscode.window.createTextEditorDecorationType({ color: new vscode.ThemeColor(`serpentine.ownership.${name}`) }),
  ])
);

// Opt-in font weights (`serpentine.fontWeight.*`), off by default: a weight only reads right in fonts that have a face
// for it, so the user picks it for their font. Rebuilt when the settings change; a role left empty has no decoration.
//   external      names from outside the project (stdlib, packages, builtins): backs up the dimmest ownership step
//   declarations  the names a def, class or type alias introduces: backs up the brightest step
let weights = {};
function rebuildWeights() {
  Object.values(weights).forEach((decoration) => decoration.dispose());
  const config = vscode.workspace.getConfiguration("serpentine.fontWeight");
  weights = Object.fromEntries(
    ["external", "declarations"]
      .filter((role) => config.get(role))
      .map((role) => [role, vscode.window.createTextEditorDecorationType({ fontWeight: config.get(role) })])
  );
}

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

function ownershipEnabled() {
  return vscode.workspace.getConfiguration("serpentine.ownership").get("enabled", true);
}

// Whether there is anything to paint: Serpentine active, and the ownership ladder or a weight switched on.
function enabled() {
  return serpentineActive() && (ownershipEnabled() || Object.keys(weights).length > 0);
}

function ownerOfUri(target, document) {
  if (target.toString() === document.uri.toString()) return "local";
  const project =
    target.scheme === "file" && !INSTALLED.test(target.fsPath) && vscode.workspace.getWorkspaceFolder(target) !== undefined;
  return project ? "project" : "external";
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
          return target ? ownerOfUri(target, document) : "external";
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
  for (const decoration of [...Object.values(decorations), ...Object.values(weights)]) editor.setDecorations(decoration, []);
}

// Token types that name a function or type, for the weights.
const NAMES = ["function", "method", "class", "enum", "type"];

const rangeOf = (token) => new vscode.Range(token.line, token.char, token.line, token.char + token.length);

// Returns false when the language server has no tokens yet, so the caller retries.
async function paint(editor) {
  const document = editor.document;
  const candidatesOf = LANGUAGES[document.languageId];
  if (!candidatesOf || document.uri.scheme !== "file") return true;
  if (!enabled()) {
    clear(editor);
    return true;
  }
  const version = document.version;
  const started = Date.now();
  const tokens = await semanticTokens(document.uri);
  if (!tokens) return false;
  const lineOf = (line) => document.lineAt(line).text;
  const textOf = (token) => lineOf(token.line).slice(token.char, token.char + token.length);
  const candidates = candidatesOf(tokens, textOf, lineOf);
  const ownership = ownershipEnabled();
  const verdicts = ownership
    ? await pooled(candidates, 8, (c) => (c.kind === "aliasDeclaration" ? "local" : ownerOf(document, c.token)))
    : [];
  if (document.version !== version || !enabled()) return true;
  const ranges = Object.fromEntries(Object.keys(decorations).map((name) => [name, []]));
  candidates.forEach((c, index) => {
    const decoration = PAINT[c.kind][c.ladder][verdicts[index]];
    if (decoration) ranges[decoration].push(rangeOf(c.token));
  });
  for (const name of Object.keys(decorations)) editor.setDecorations(decorations[name], ranges[name]);
  // The external weight follows the ownership verdicts, so it is off with the ladder; builtins need no lookup.
  const weightRanges = {
    external: [
      ...candidates.filter((c, index) => verdicts[index] === "external").map((c) => rangeOf(c.token)),
      ...(ownership ? tokens.filter((token) => NAMES.includes(token.type) && token.modifiers.includes("builtin")) : []).map(
        rangeOf
      ),
    ],
    declarations: [
      ...tokens.filter((token) => NAMES.includes(token.type) && token.modifiers.includes("declaration")).map(rangeOf),
      ...candidates.filter((c) => c.kind === "aliasDeclaration").map((c) => rangeOf(c.token)),
    ],
  };
  for (const role of Object.keys(weights)) editor.setDecorations(weights[role], weightRanges[role]);
  log.appendLine(
    `${vscode.workspace.asRelativePath(document.uri)}: ${candidates.length} names, ` +
      Object.entries(ranges).map(([name, list]) => `${name} ${list.length}`).join(", ") +
      `, ${Date.now() - started} ms`
  );
  writeStats(document, candidates, verdicts, textOf, Date.now() - started);
  return true;
}

// Audit hook: with SERPENTINE_OWNERSHIP_STATS=<file>, record what was classified and how long it took.
function writeStats(document, candidates, verdicts, textOf, ms) {
  const file = process.env.SERPENTINE_OWNERSHIP_STATS;
  if (!file) return;
  const stats = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
  stats[document.uri.fsPath] = {
    ms,
    names: candidates.map((c, index) => ({
      line: c.token.line + 1,
      text: textOf(c.token),
      type: [c.token.type, ...c.token.modifiers].join("."),
      kind: c.kind,
      owner: verdicts[index],
      paint: PAINT[c.kind][c.ladder][verdicts[index]] ?? null,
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
    { dispose: () => Object.values(weights).forEach((decoration) => decoration.dispose()) },
    vscode.window.onDidChangeActiveColorTheme(repaintAll),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration("serpentine.fontWeight")) {
        rebuildWeights();
        repaintAll();
      } else if (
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
  rebuildWeights();
  repaintAll();
};
