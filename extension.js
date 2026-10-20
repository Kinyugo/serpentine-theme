// Serpentine ownership: brightness = who owns a name, at three steps — this file, this project, external.
// Pylance only says `library` ("declared in another file"), so it can't tell your other modules from the stdlib or
// site-packages. A definition lookup can: this script asks where each `library` name is defined and, when that is
// inside the workspace (and not an installed environment), paints it with the project step over the theme's colour.
// It also gives plain-assignment type aliases the type colours Pylance doesn't (see `python` below).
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

// Per document, keyed by its URI string:
//   lookups     definition lookups by the token's line text and column, so unchanged lines stay cached across edits;
//               pruned to the lines of the latest paint, dropped when the document closes
//   painted     the last decoration ranges and the document version they were computed for
//   generations bumped by every paint, so an older paint (or its retry loop) stops instead of running alongside
const lookups = new Map();
const painted = new Map();
const generations = new Map();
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

// Pylance can return several definitions: an override comes after the base it overrides (`clf.forward` → torch's
// `nn.Module.forward`, then yours). The nearest owner wins: if any definition is yours, so is the call.
const NEAREST = ["local", "project", "external"];

// The owner of `token`, from `previous` (the last paint's lookups) or a new lookup; recorded in `current` either way.
// An entry keeps the files its definitions are in (`targets`, null while in flight) so a change to one drops it.
function ownerOf(document, token, previous, current) {
  const key = `${document.lineAt(token.line).text}\u0000${token.char}`;
  let entry = previous.get(key);
  if (!entry) {
    entry = { targets: null };
    entry.owner = vscode.commands
      .executeCommand("vscode.executeDefinitionProvider", document.uri, new vscode.Position(token.line, token.char))
      .then(
        (found) => {
          const targets = (found ?? []).map((location) => location.targetUri ?? location.uri);
          entry.targets = targets.map(String);
          const verdicts = targets.map((target) => ownerOfUri(target, document));
          return NEAREST.find((owner) => verdicts.includes(owner)) ?? "external";
        },
        () => {
          entry.targets = [];
          return "external";
        }
      );
  }
  current.set(key, entry);
  return entry.owner;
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

const editorsOf = (document) => vscode.window.visibleTextEditors.filter((editor) => editor.document === document);

function apply(editor, ranges) {
  for (const name of Object.keys(decorations)) editor.setDecorations(decorations[name], ranges?.[name] ?? []);
}

const rangeOf = (token) => new vscode.Range(token.line, token.char, token.line, token.char + token.length);

// Paints every visible editor of `document`. Returns false when the language server has no tokens yet, so the caller
// retries; `isCurrent()` turns false once a newer paint of the document has started, and this one then stops.
async function paint(document, isCurrent) {
  const candidatesOf = LANGUAGES[document.languageId];
  if (!candidatesOf || document.uri.scheme !== "file") return true;
  const uri = document.uri.toString();
  if (!enabled()) {
    painted.delete(uri);
    editorsOf(document).forEach((editor) => apply(editor, null));
    return true;
  }
  const version = document.version;
  const started = Date.now();
  const tokens = await semanticTokens(document.uri);
  if (!isCurrent()) return true;
  if (!tokens) return false;
  const lineOf = (line) => document.lineAt(line).text;
  const textOf = (token) => lineOf(token.line).slice(token.char, token.char + token.length);
  const candidates = candidatesOf(tokens, textOf, lineOf);
  const current = new Map();
  const previous = lookups.get(uri) ?? new Map();
  lookups.set(uri, current);
  const verdicts = await pooled(candidates, 8, (c) => {
    if (!isCurrent()) return null;
    return c.kind === "aliasDeclaration" ? "local" : ownerOf(document, c.token, previous, current);
  });
  if (!isCurrent() || document.version !== version || !enabled()) return true;
  const ranges = Object.fromEntries(Object.keys(decorations).map((name) => [name, []]));
  candidates.forEach((c, index) => {
    const decoration = PAINT[c.kind][c.ladder][verdicts[index]];
    if (decoration) ranges[decoration].push(rangeOf(c.token));
  });
  painted.set(uri, { version, ranges });
  editorsOf(document).forEach((editor) => apply(editor, ranges));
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

// Pylance answers with no tokens until its first analysis finishes, so retry a fresh document for up to a minute.
// Each call takes a new generation; an older loop sees that and stops.
async function paintWhenReady(document) {
  const uri = document.uri.toString();
  const generation = (generations.get(uri) ?? 0) + 1;
  generations.set(uri, generation);
  const isCurrent = () => generations.get(uri) === generation;
  for (let attempt = 0; attempt < 60 && isCurrent(); attempt++) {
    if (await paint(document, isCurrent)) return;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
}

// A Python file in the workspace changed on disk (saved, created, deleted, or changed by git): drop the lookups whose
// definitions were in it, and repaint, since the language server's tokens may have changed too.
function forget(changed) {
  for (const entries of lookups.values()) {
    for (const [key, entry] of entries) {
      if (!entry.targets || entry.targets.some((target) => changed.has(target))) entries.delete(key);
    }
  }
  painted.clear();
}

exports.activate = (context) => {
  const pending = new Map();
  const schedule = (document, delay) => {
    const uri = document.uri.toString();
    clearTimeout(pending.get(uri));
    pending.set(uri, setTimeout(() => paintWhenReady(document), delay));
  };
  const repaintAll = () =>
    new Set(vscode.window.visibleTextEditors.map((editor) => editor.document)).forEach((document) => schedule(document, 0));
  const changed = new Set();
  let flush;
  const onDiskChange = (uri) => {
    if (INSTALLED.test(uri.fsPath)) return;
    changed.add(uri.toString());
    clearTimeout(flush);
    flush = setTimeout(() => {
      forget(changed);
      changed.clear();
      repaintAll();
    }, 1000);
  };
  const watcher = vscode.workspace.createFileSystemWatcher("**/*.py");
  context.subscriptions.push(
    log,
    ...Object.values(decorations),
    watcher,
    watcher.onDidCreate(onDiskChange),
    watcher.onDidChange(onDiskChange),
    watcher.onDidDelete(onDiskChange),
    // A tab coming back is a new editor without decorations: reapply the last result if the text hasn't changed since.
    vscode.window.onDidChangeVisibleTextEditors((editors) =>
      editors.forEach((editor) => {
        const last = painted.get(editor.document.uri.toString());
        if (last?.version === editor.document.version && enabled()) apply(editor, last.ranges);
        else schedule(editor.document, 100);
      })
    ),
    vscode.workspace.onDidChangeTextDocument((event) => {
      if (editorsOf(event.document).length) schedule(event.document, 500);
    }),
    vscode.workspace.onDidCloseTextDocument((document) => {
      const uri = document.uri.toString();
      clearTimeout(pending.get(uri));
      for (const state of [pending, lookups, painted, generations]) state.delete(uri);
    }),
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
