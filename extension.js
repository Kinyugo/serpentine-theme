// Serpentine ownership: brightness = who owns a name, at three steps — this file, this project, external.
// Pylance only says `library` ("declared in another file"), so it can't tell your other modules from the stdlib or
// site-packages. A definition lookup can: this script asks where each `library` name is defined and, when that is
// inside the workspace (and not an installed environment), paints it with the project step over the theme's colour.
// It also gives plain-assignment type aliases the type colours Pylance doesn't (see `python` below). TypeScript and
// JavaScript say even less (see `ecmascript`): there both the project and external steps are painted.
// It only paints while Serpentine is the active theme and `serpentine.ownership.enabled` is on.
const vscode = require("vscode");
const fs = require("fs");

const THEME = "Serpentine Dark";

// Token kinds a language table can return, and how each is painted once its owner is known
// ("local" = defined in this file, "project" = another workspace file, "external" = anything else).
//   library          a name the language server already marks as declared elsewhere: only the project step needs paint
//   unmarked         a name the server says nothing about: the theme shows the this-file step, so other owners need paint
//   alias            a type alias the server reports as a plain variable: every owner needs the type colour
//   aliasDeclaration a type alias's definition: the type-declaration colour, no lookup
//   constant         an ALL-CAPS name the server marks readonly: the constant colour, no lookup
const PAINT = {
  library: { call: { project: "projectCall" }, type: { project: "projectType" } },
  unmarked: {
    call: { project: "projectCall", external: "externalCall" },
    type: { project: "projectType", external: "externalType" },
  },
  alias: { type: { local: "localType", project: "projectType", external: "externalType" } },
  aliasDeclaration: { type: { local: "typeDeclaration" } },
  constant: { value: { local: "constant" } },
};

// Per language: which semantic tokens name something whose owner matters, with their kind and ladder. A candidate may
// also share its lookup: `key` (one lookup per key, not per occurrence) and `module` (a receiver module to resolve
// first: an external module's members are external, with no lookup of their own).
const LANGUAGES = {
  python: (tokens, textOf, lineOf, lineCount) => {
    // A bare name the imports bind one way means the same thing everywhere in the file; a module's member is the
    // same member wherever it's written. The binding is part of the key, so editing an import changes the key.
    const { bindings, importLines } = importBindings(lineOf, lineCount);
    const shared = (token, index) => {
      // In `from m import x as y`, x is m's name, not this file's: names in import statements aren't shared.
      if (importLines.has(token.line)) return {};
      if (lineOf(token.line)[token.char - 1] !== ".") {
        const source = bindings.get(textOf(token));
        return source ? { key: `name\u0000${textOf(token)}\u0000${source}` } : {};
      }
      // The receiver, if it is a chain of module tokens right before the dot: `torch.nn.functional` in `....relu`.
      const chain = [];
      for (let i = index - 1; i >= 0; i--) {
        const next = chain[0] ?? token;
        if (tokens[i].line !== token.line || tokens[i].type !== "module") break;
        if (tokens[i].char + tokens[i].length !== next.char - 1) break;
        chain.unshift(tokens[i]);
      }
      const source = chain.length && bindings.get(textOf(chain[0]));
      if (!source) return {};
      const path = chain.map(textOf).join(".");
      return {
        key: `member\u0000${path}.${textOf(token)}\u0000${source}`,
        module: { token: chain.at(-1), key: `module\u0000${path}\u0000${source}` },
      };
    };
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
    return tokens.flatMap((token, index) => {
      if (declarations.has(token)) return [{ token, kind: "aliasDeclaration", ladder: "type" }];
      if (token.type === "variable" && !token.modifiers.includes("readonly") && aliases.has(textOf(token))) {
        return [{ token, kind: "alias", ladder: "type", ...shared(token, index) }];
      }
      if (!token.modifiers.includes("library")) return [];
      if (token.type === "function" || token.type === "method") {
        return [{ token, kind: "library", ladder: "call", ...shared(token, index) }];
      }
      if (token.type === "class" || token.type === "enum" || token.type === "type") {
        return [{ token, kind: "library", ladder: "type", ...shared(token, index) }];
      }
      return [];
    });
  },
  typescript: (...context) => ecmascript(...context, { jsx: false }),
  typescriptreact: (...context) => ecmascript(...context, { jsx: true }),
  javascript: (...context) => ecmascript(...context, { jsx: true }),
  javascriptreact: (...context) => ecmascript(...context, { jsx: true }),
  // The HTML server runs the TS service on <script> blocks: constants only (it can't see other script files, so a
  // lookup would call their functions external).
  html: (tokens, textOf) => constants(tokens, textOf),
};

// TS (and the HTML server) mark every `const` binding readonly, so the theme can't tell `BOX_THRESHOLD` from `node`;
// the name can. ALL-CAPS readonly names are constants by convention, as Pylance marks them in Python.
const constants = (tokens, textOf) =>
  tokens
    .filter(
      (token) =>
        ["variable", "property"].includes(token.type) &&
        token.modifiers.includes("readonly") &&
        /^_*[A-Z][A-Z0-9_]*$/.test(textOf(token))
    )
    .map((token) => ({ token, kind: "constant", ladder: "value" }));

// Names a declaration binds in scope (a member declaration doesn't: `obj.save` is not the `save` declared here).
const LEXICAL = new Set(["function", "class", "interface", "type", "enum", "namespace", "variable", "parameter"]);
const ES_LADDERS = { function: "call", method: "call", class: "type", interface: "type", type: "type", enum: "type" };

// TypeScript and JavaScript (one server) send no ownership modifiers: only `defaultLibrary` for lib.d.ts names (the
// theme's external step already) and `local` for names declared inside a function. Every other call or type use is
// looked up, unless this file declares it. A name the imports bind means the same thing everywhere in the file, and so
// does a member of one (`z.object`: an external import's members are external, with no lookup of their own). JSX tag
// names get no tokens at all, so imported components are found in the text.
function ecmascript(tokens, textOf, lineOf, lineCount, { jsx }) {
  const { bindings, importLines } = esImportBindings(lineOf, lineCount);
  const declared = new Set(
    tokens.filter((token) => token.modifiers.includes("declaration") && LEXICAL.has(token.type)).map(textOf)
  );
  const head = (name, line, char) => ({
    key: `name\u0000${name}\u0000${bindings.get(name)}`,
    token: { line, char, length: name.length, type: "import", modifiers: [] },
  });
  // Shared lookup for a name at `char`, null when it is this file's (no lookup needed).
  const shared = (name, line, char) => {
    const receiver = lineOf(line).slice(0, char).match(/(?<![\w$.])([A-Za-z_$][\w$]*)((?:\.[A-Za-z_$][\w$]*)*)\.$/);
    if (receiver) {
      if (!bindings.has(receiver[1])) return {};
      return {
        key: `member\u0000${receiver[1]}${receiver[2]}.${name}\u0000${bindings.get(receiver[1])}`,
        module: head(receiver[1], line, char - receiver[0].length),
      };
    }
    if (lineOf(line)[char - 1] === "." || lineOf(line)[char - 1] === "#") return {};
    if (bindings.has(name)) return { key: head(name, line, char).key };
    return declared.has(name) ? null : { key: `global\u0000${name}` };
  };
  const candidates = tokens.flatMap((token) => {
    const ladder = ES_LADDERS[token.type];
    if (!ladder || importLines.has(token.line)) return [];
    if (["declaration", "defaultLibrary", "local"].some((modifier) => token.modifiers.includes(modifier))) return [];
    const share = shared(textOf(token), token.line, token.char);
    return share ? [{ token, kind: "unmarked", ladder, ...share }] : [];
  });
  candidates.push(...constants(tokens, textOf));
  if (!jsx) return candidates;
  // `<Button`, `</Card.Header`: an imported component, where `<` can't be a comparison or a type argument.
  for (let line = 0; line < lineCount; line++) {
    if (importLines.has(line) || /^\s*(\/\/|\/?\*)/.test(lineOf(line))) continue;
    for (const tag of lineOf(line).matchAll(/<(\/?)([A-Z][\w$]*)((?:\.[\w$]+)*)(?=[\s/>]|$)/g)) {
      const before = lineOf(line).slice(0, tag.index).trimEnd();
      if (!bindings.has(tag[2])) continue;
      if (before && !/[([{,;:?!&|=>}]$/.test(before) && !/\b(return|yield|default|await)$/.test(before)) continue;
      const { key, token } = head(tag[2], line, tag.index + 1 + tag[1].length);
      token.length = tag[2].length + tag[3].length;
      candidates.push({ token, kind: "unmarked", ladder: "type", key });
    }
  }
  return candidates;
}

// What a JS/TS file's import statements bind (and the lines they take): `import X from "m"` → X: "m#default",
// `import { a as b } from "m"` → b: "m#a", `import * as ns from "m"` → ns: "m#*" (`type` imports alike).
function esImportBindings(lineOf, lineCount) {
  const bindings = new Map();
  const importLines = new Set();
  for (let line = 0; line < lineCount; line++) {
    if (!/^\s*import[\s{*]/.test(lineOf(line))) continue;
    importLines.add(line);
    let statement = lineOf(line).replace(/\/\/.*/, "");
    while (/\{[^}]*$/.test(statement) && line + 1 < lineCount) {
      statement = `${statement} ${lineOf(++line).replace(/\/\/.*/, "")}`;
      importLines.add(line);
    }
    const from = statement.match(/^\s*import\s+(?:type\s+)?(.*?)\s*\bfrom\s*["']([^"']*)["']/);
    if (!from) continue;
    const [, clause, source] = from;
    for (const part of clause.match(/\{([^}]*)\}/)?.[1].split(",") ?? []) {
      const [name, alias] = part.trim().replace(/^type\s+/, "").split(/\s+as\s+/);
      if (name) bindings.set(alias ?? name, `${source}#${name}`);
    }
    for (const part of clause.replace(/\{[^}]*\}/, "").split(",")) {
      const namespace = part.trim().match(/^\*\s+as\s+([\w$]+)$/);
      if (namespace) bindings.set(namespace[1], `${source}#*`);
      else if (/^[\w$]+$/.test(part.trim())) bindings.set(part.trim(), `${source}#default`);
    }
  }
  return { bindings, importLines };
}

// What a Python file's import statements bind (and the lines they take): name → what it's bound to (`import a.b as c` → c: "a.b",
// `import a.b` → a: "a", `from .m import x as y` → y: ".m.x"), or null when two statements bind it differently (a
// local import shadowing a module-level one): then the name means different things in different places.
function importBindings(lineOf, lineCount) {
  const bindings = new Map();
  const importLines = new Set();
  const bind = (name, source) =>
    bindings.set(name, bindings.has(name) && bindings.get(name) !== source ? null : source);
  for (let line = 0; line < lineCount; line++) {
    if (!/^\s*(from\s+\S+\s+)?import\s/.test(lineOf(line))) continue;
    importLines.add(line);
    let statement = lineOf(line).replace(/#.*/, "");
    const continued = () => /\\\s*$/.test(statement) || (statement.includes("(") && !statement.includes(")"));
    while (continued() && line + 1 < lineCount) {
      statement = `${statement.replace(/\\\s*$/, "")} ${lineOf(++line).replace(/#.*/, "")}`;
      importLines.add(line);
    }
    const from = statement.match(/^\s*from\s+(\S+)\s+import\s+(.*)$/);
    for (const part of (from ? from[2] : statement.replace(/^\s*import\s+/, "")).replace(/[()]/g, "").split(",")) {
      const [path, alias] = part.trim().split(/\s+as\s+/);
      if (!path) continue;
      if (from) bind(alias ?? path, `${from[1]}${from[1].endsWith(".") ? "" : "."}${path}`);
      else bind(alias ?? path.split(".")[0], alias ? path : path.split(".")[0]);
    }
  }
  return { bindings, importLines };
}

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
  ["projectCall", "externalCall", "projectType", "externalType", "localType", "typeDeclaration", "constant"].map((name) => [
    name,
    vscode.window.createTextEditorDecorationType({ color: new vscode.ThemeColor(`serpentine.ownership.${name}`) }),
  ])
);

// Per document, keyed by its URI string; all dropped when the document closes:
//   lookups     definition lookups by the token's line text and column, so unchanged lines stay cached across edits;
//               least recently used first, capped at the latest paint's names + LOOKUP_SLACK, so undo is still a hit
//   painted     the last decoration ranges and the document version they were computed for
//   generations bumped by every paint, so an older paint (or its retry loop) stops instead of running alongside
//   outlines    the names the document defines; when they change, lookups pointing into it are dropped
const LOOKUP_SLACK = 1000;
const lookups = new Map();
const painted = new Map();
const generations = new Map();
const outlines = new Map();
const pending = new Map();
const log = vscode.window.createOutputChannel("Serpentine Ownership");

// Every language server request goes through here, counted for the stats hook (written as they happen, since some
// work, like checking a hidden document's outline, paints nothing).
const requests = {};
function request(command, ...args) {
  requests[command] = (requests[command] ?? 0) + 1;
  const file = process.env.SERPENTINE_OWNERSHIP_STATS;
  if (file) fs.writeFileSync(`${file}.requests`, JSON.stringify(requests));
  return vscode.commands.executeCommand(command, ...args);
}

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
  const legend = await request("vscode.provideDocumentSemanticTokensLegend", uri);
  const tokens = await request("vscode.provideDocumentSemanticTokens", uri);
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

// The owner of `token`, from the document's `cache` or a new lookup, which then moves to the cache's recent end.
// An entry keeps the files its definitions are in (`targets`, empty while in flight) so a change to one drops it.
// Unless the candidate shares its lookup, the key is the token's line text and column.
function ownerOf(document, token, cache, key = `${document.lineAt(token.line).text}\u0000${token.char}`) {
  let entry = cache.get(key);
  if (entry) {
    cache.delete(key);
  } else {
    entry = { targets: [] };
    const position = new vscode.Position(token.line, token.char);
    entry.owner = request("vscode.executeDefinitionProvider", document.uri, position).then(
      (found) => {
        const targets = (found ?? []).map((location) => location.targetUri ?? location.uri);
        entry.targets = targets.map(String);
        const verdicts = targets.map((target) => ownerOfUri(target, document));
        return NEAREST.find((owner) => verdicts.includes(owner)) ?? "external";
      },
      () => "external"
    );
  }
  cache.set(key, entry);
  return entry.owner;
}

// Names other files can reach: module level and class members, not a function's locals (typing in a body is no change).
const outlineOf = (symbols, prefix = "") =>
  (symbols ?? []).flatMap((symbol) => [
    `${prefix}${symbol.name}:${symbol.kind}`,
    ...(symbol.kind === vscode.SymbolKind.Class ? outlineOf(symbol.children, `${prefix}${symbol.name}.`) : []),
  ]);

// Has `document` started or stopped defining a name (or changed one's kind) since last asked? The first answer is a
// baseline when taken before any edit (`firstIsChange` false: a paint); after an edit nothing says what the document
// defined before, so it counts as a change. No answer (server not ready) counts as none.
async function definitionsChanged(document, firstIsChange) {
  const symbols = await request("vscode.executeDocumentSymbolProvider", document.uri);
  if (!symbols) return false;
  const uri = document.uri.toString();
  const outline = outlineOf(symbols).join("\n");
  const changed = outlines.has(uri) ? outlines.get(uri) !== outline : firstIsChange;
  outlines.set(uri, outline);
  return changed;
}

// Drop the lookups whose definitions are in one of `uris`; returns the documents that lost any.
function forget(uris) {
  const affected = new Set();
  for (const [uri, cache] of lookups) {
    for (const [key, entry] of cache) {
      if (entry.targets.some((target) => uris.has(target))) {
        cache.delete(key);
        affected.add(uri);
      }
    }
  }
  affected.forEach((uri) => painted.delete(uri));
  return affected;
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
  // Edited meanwhile: these tokens no longer fit the text, and the edit has scheduled a newer paint.
  if (!isCurrent() || document.version !== version) return true;
  if (!tokens) return false;
  const lineOf = (line) => document.lineAt(line).text;
  const textOf = (token) => lineOf(token.line).slice(token.char, token.char + token.length);
  const candidates = candidatesOf(tokens, textOf, lineOf, document.lineCount);
  // Its own definitions changed (an alias moved out, an override deleted): unchanged lines' lookups may be stale here,
  // and in other documents that point into this one.
  if (await definitionsChanged(document, false)) {
    const affected = forget(new Set([uri]));
    affected.delete(uri);
    repaint(affected);
  }
  if (!isCurrent()) return true;
  if (!lookups.has(uri)) lookups.set(uri, new Map());
  const cache = lookups.get(uri);
  const verdicts = await pooled(candidates, 8, async (c) => {
    if (!isCurrent()) return null;
    if (c.kind === "aliasDeclaration" || c.kind === "constant") return "local";
    if (c.module && (await ownerOf(document, c.module.token, cache, c.module.key)) === "external") return "external";
    return ownerOf(document, c.token, cache, c.key);
  });
  for (const key of cache.keys()) {
    if (cache.size <= candidates.length + LOOKUP_SLACK) break;
    cache.delete(key);
  }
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
    paints: [...(stats[document.uri.fsPath]?.paints ?? []), ms],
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

// Paint (or check the outline of) a document after `delay` ms, replacing whatever was scheduled for it.
function schedule(document, delay, work = paintWhenReady) {
  const uri = document.uri.toString();
  clearTimeout(pending.get(uri));
  pending.set(uri, setTimeout(() => work(document), delay));
}

const visibleDocuments = () => new Set(vscode.window.visibleTextEditors.map((editor) => editor.document));

// Repaint the visible documents among `uris`.
function repaint(uris) {
  visibleDocuments().forEach((document) => uris.has(document.uri.toString()) && schedule(document, 0));
}

// An edited document nobody is looking at: if its definitions changed, repaint the visible ones that point into it.
async function checkOutline(document) {
  if (await definitionsChanged(document, true)) repaint(forget(new Set([document.uri.toString()])));
}

exports.activate = (context) => {
  const repaintAll = () => visibleDocuments().forEach((document) => schedule(document, 0));
  // Files changed on disk while not open here (git checkout, another tool). Open ones arrive as edits, and a save
  // changes no text, so saving costs nothing.
  const changed = new Set();
  let flush;
  const onDiskChange = (uri) => {
    const key = uri.toString();
    const open = vscode.workspace.textDocuments.some((document) => document.uri.toString() === key);
    if (open || INSTALLED.test(uri.fsPath)) return;
    changed.add(key);
    clearTimeout(flush);
    flush = setTimeout(() => {
      repaint(forget(changed));
      changed.clear();
    }, 1000);
  };
  const watcher = vscode.workspace.createFileSystemWatcher("**/*.{py,ts,tsx,mts,cts,js,jsx,mjs,cjs}");
  context.subscriptions.push(
    log,
    ...Object.values(decorations),
    watcher,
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
    // A visible document repaints (which checks its outline first); a hidden one only has its outline checked.
    // No content changes means only the dirty flag flipped (a save): nothing to do.
    vscode.workspace.onDidChangeTextDocument(({ document, contentChanges }) => {
      if (!contentChanges.length || !LANGUAGES[document.languageId] || document.uri.scheme !== "file") return;
      if (editorsOf(document).length) schedule(document, 500);
      else schedule(document, 500, checkOutline);
    }),
    vscode.workspace.onDidCloseTextDocument((document) => {
      const uri = document.uri.toString();
      clearTimeout(pending.get(uri));
      for (const state of [pending, lookups, painted, generations, outlines]) state.delete(uri);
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
