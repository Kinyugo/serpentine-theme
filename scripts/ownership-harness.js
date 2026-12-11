// Regression harness for extension.js: drives it with a fake `vscode` module and a fake clock, and asserts both
// lifecycle behaviour (retries, saves, undo, invalidation, settling) and per-language classification.
// Usage: node scripts/ownership-harness.js extension.js
const assert = require("assert");
const Module = require("module");
const fs = require("fs");
const path = require("path");

const target = path.resolve(process.argv[2] ?? path.join(__dirname, "..", "extension.js"));

// --- fake clock -------------------------------------------------------------------------------------------------
let nowMs = 0;
let timerId = 0;
const timers = new Map();
global.setTimeout = (fn, ms) => {
  timers.set(++timerId, { at: nowMs + (ms || 0), fn });
  return timerId;
};
global.clearTimeout = (id) => timers.delete(id);
const settle = async () => {
  for (let i = 0; i < 30; i++) await new Promise((resolve) => setImmediate(resolve));
};
async function advance(ms) {
  const end = nowMs + ms;
  for (;;) {
    await settle();
    const due = [...timers].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
    if (!due) break;
    timers.delete(due[0]);
    nowMs = due[1].at;
    due[1].fn();
  }
  nowMs = end;
  await settle();
}

// --- fake vscode ------------------------------------------------------------------------------------------------
function emitter() {
  const listeners = [];
  const event = (listener) => (listeners.push(listener), { dispose() {} });
  event.fire = (value) => listeners.forEach((listener) => listener(value));
  return event;
}

function makeVscode(world) {
  class Uri {
    constructor(p) {
      this.scheme = "file";
      this.fsPath = p;
    }
    toString() {
      return `file://${this.fsPath}`;
    }
    static file(p) {
      return new Uri(p);
    }
  }
  class Position {
    constructor(line, character) {
      Object.assign(this, { line, character });
    }
  }
  class Range {
    constructor(a, b, c, d) {
      Object.assign(this, { a, b, c, d });
    }
  }
  class ThemeColor {
    constructor(id) {
      this.id = id;
    }
  }
  const watcher = { onDidCreate: emitter(), onDidChange: emitter(), onDidDelete: emitter(), dispose() {} };
  world.watcher = watcher;
  world.events = {
    visible: emitter(),
    theme: emitter(),
    change: emitter(),
    close: emitter(),
    config: emitter(),
  };
  return {
    Uri,
    Position,
    Range,
    ThemeColor,
    ColorThemeKind: { Light: 1, Dark: 2, HighContrast: 3 },
    SymbolKind: { Class: 4, Function: 11 },
    window: {
      get visibleTextEditors() {
        return world.editors;
      },
      activeColorTheme: { kind: 2 },
      createTextEditorDecorationType: (options) => ({
        name: options.color?.id?.replace(/^serpentineDark\.ownership\./, "") ?? "unknown",
        dispose() {},
      }),
      createOutputChannel: () => ({ appendLine() {}, dispose() {} }),
      onDidChangeVisibleTextEditors: world.events.visible,
      onDidChangeActiveColorTheme: world.events.theme,
    },
    workspace: {
      getConfiguration: (section) => ({
        get: (key, fallback) =>
          ({ "workbench.colorTheme": "Serpentine Dark", "window.autoDetectColorScheme": false })[`${section}.${key}`] ??
          fallback,
      }),
      get textDocuments() {
        return world.docs ?? [world.doc, world.other];
      },
      getWorkspaceFolder: (uri) => (uri.fsPath.startsWith("/proj/") ? { uri } : undefined),
      asRelativePath: (uri) => uri.fsPath,
      createFileSystemWatcher: () => watcher,
      findFiles: async () => Object.keys(world.files ?? {}).map((p) => Uri.file(p)),
      fs: {
        readFile: async (uri) => {
          const content = world.files?.[uri.fsPath];
          if (content === undefined) throw new Error(`ENOENT: ${uri.fsPath}`);
          return new TextEncoder().encode(content);
        },
      },
      onDidChangeTextDocument: world.events.change,
      onDidCloseTextDocument: world.events.close,
      onDidChangeConfiguration: world.events.config,
    },
    commands: {
      executeCommand: async (name, uri, position) => {
        world.calls[name] = (world.calls[name] ?? 0) + 1;
        if (name === "vscode.provideDocumentSemanticTokensLegend") return world.legend;
        if (name === "vscode.provideDocumentSemanticTokens") {
          const docs = world.docs ?? [world.doc, world.other];
          const document = docs.find((d) => d.uri.fsPath === uri.fsPath);
          return world.ready ? { data: world.encode(document) } : null;
        }
        if (name === "vscode.executeDocumentSymbolProvider") return world.symbols[uri.fsPath];
        if (name === "vscode.executeDefinitionProvider") {
          if (world.resolveDefinition) return world.resolveDefinition(uri, position, Uri, Range);
          const docs = world.docs ?? [world.doc, world.other];
          const document = docs.find((d) => d.uri.fsPath === uri.fsPath);
          const text = document.lines[position.line].slice(position.character).match(/^\w+/)?.[0] ?? "";
          world.lookedUp.push(text);
          if (world.failDefinition?.(text)) throw new Error("provider busy");
          return (world.definitions[text] ?? []).map((p) => ({ uri: Uri.file(p), range: new Range(0, 0, 0, 0) }));
        }
      },
    },
  };
}

function makeDoc(lines, languageId = "python") {
  return {
    lines,
    version: 1,
    languageId,
    lineAt(i) {
      return { text: this.lines[i] };
    },
    get lineCount() {
      return this.lines.length;
    },
  };
}

// a.py: `helper` from the project's b.py, `zeros` from an installed torch.
function makeWorld() {
  const world = {
    calls: {},
    lookedUp: [],
    ready: true,
    legend: { tokenTypes: ["function", "method", "class", "variable", "module"], tokenModifiers: ["library"] },
    definitions: { helper: ["/proj/b.py"], zeros: ["/proj/.venv/lib/site-packages/torch/x.py"] },
    symbols: { "/proj/a.py": [], "/proj/b.py": [{ name: "helper", kind: 11 }] },
  };
  world.doc = makeDoc(["from b import helper", "import torch", "helper()", "torch.zeros()"]);
  world.other = makeDoc(["def helper():", "    return 1"]);
  // Tokens: every `helper`/`zeros` call on lines 2+ (function.library).
  world.encode = (document) => {
    const data = [];
    let prevLine = 0;
    let prevChar = 0;
    document.lines.forEach((text, line) => {
      if (line < 2) return;
      for (const m of text.matchAll(/\b(helper|zeros)\b/g)) {
        data.push(line - prevLine, line === prevLine ? m.index - prevChar : m.index, m[0].length, 0, 1);
        prevLine = line;
        prevChar = m.index;
      }
    });
    return Uint32Array.from(data);
  };
  return world;
}

function encodeTokens(list) {
  const sorted = [...list].sort((a, b) => a.line - b.line || a.char - b.char);
  const data = [];
  let prevLine = 0;
  let prevChar = 0;
  for (const t of sorted) {
    data.push(t.line - prevLine, t.line === prevLine ? t.char - prevChar : t.char, t.length, t.typeIdx, t.modBits ?? 0);
    prevLine = t.line;
    prevChar = t.char;
  }
  return Uint32Array.from(data);
}

function editor(doc) {
  const ed = { document: doc, painted: {}, ranges: {} };
  ed.setDecorations = (type, ranges) => {
    ed.painted[type.name] = ranges.length;
    ed.ranges[type.name] = ranges;
  };
  return ed;
}

// Load a fresh copy of the extension against a fresh world; expose its module-level state and helpers for inspection.
function load(world, paths = { doc: "/proj/a.py", other: "/proj/b.py" }) {
  const vscode = makeVscode(world);
  if (world.doc && !world.doc.uri) world.doc.uri = vscode.Uri.file(paths.doc);
  if (world.other && !world.other.uri) world.other.uri = vscode.Uri.file(paths.other);
  if (world.docs) {
    world.docs.forEach((d, idx) => {
      if (!d.uri) d.uri = vscode.Uri.file(`/proj/doc${idx}.txt`);
    });
  }
  const originalLoad = Module._load;
  Module._load = (request, ...rest) => (request === "vscode" ? vscode : originalLoad(request, ...rest));
  const source =
    fs.readFileSync(target, "utf8") +
    "\nmodule.exports.__state = { owners: typeof owners !== 'undefined' ? owners : undefined," +
    " lookups: typeof lookups !== 'undefined' ? lookups : undefined };" +
    "\nmodule.exports.__internals = { LANGUAGES: typeof LANGUAGES !== 'undefined' ? LANGUAGES : undefined," +
    " TEXT_LANGUAGES: typeof TEXT_LANGUAGES !== 'undefined' ? TEXT_LANGUAGES : undefined," +
    " maskedLines: typeof maskedLines !== 'undefined' ? maskedLines : undefined," +
    " goImportQuotes: typeof goImportQuotes !== 'undefined' ? goImportQuotes : undefined," +
    " esImportBindings: typeof esImportBindings !== 'undefined' ? esImportBindings : undefined," +
    " callableValues: typeof callableValues !== 'undefined' ? callableValues : undefined," +
    " isInstalled: typeof isInstalled !== 'undefined' ? isInstalled : undefined," +
    " PHP_SYNTAX: typeof PHP_SYNTAX !== 'undefined' ? PHP_SYNTAX : undefined," +
    " RUBY_SYNTAX: typeof RUBY_SYNTAX !== 'undefined' ? RUBY_SYNTAX : undefined," +
    " ELIXIR_SYNTAX: typeof ELIXIR_SYNTAX !== 'undefined' ? ELIXIR_SYNTAX : undefined };";
  const mod = new Module(target, module);
  mod.filename = target;
  mod.paths = Module._nodeModulePaths(path.dirname(target));
  mod._compile(source, target);
  Module._load = originalLoad;
  const context = { subscriptions: [] };
  return { ext: mod.exports, context, vscode };
}

const cacheSize = (state) => (state.owners ? state.owners.size : [...state.lookups.values()].reduce((n, m) => n + m.size, 0));

function edit(world, line, text, doc = world.doc) {
  doc.lines[line] = text;
  doc.version++;
  world.events.change.fire({ document: doc, contentChanges: [{ text }] });
}

const fire = (world, event, fsPath) => world.watcher[event].fire({ fsPath, toString: () => `file://${fsPath}` });

// Activate with a.py visible and painted; return the extension.
async function started(world) {
  world.editors = [editor(world.doc)];
  const { ext } = load(world);
  ext.activate({ subscriptions: [] });
  await advance(2000);
  world.calls = {};
  world.lookedUp.length = 0;
  return ext;
}

const tokenRequests = (world) => world.calls["vscode.provideDocumentSemanticTokens"] ?? 0;

const tests = {
  async "retry loops while Pylance starts: token requests in 5 s after 5 edits"() {
    const world = makeWorld();
    world.ready = false;
    world.editors = [editor(world.doc)];
    load(world).ext.activate({ subscriptions: [] });
    for (let i = 0; i < 4; i++) {
      await advance(600);
      edit(world, 2, `helper()  # ${i}`);
    }
    await advance(1000);
    const before = tokenRequests(world);
    await advance(5000);
    const got = tokenRequests(world) - before;
    assert.strictEqual(got, 5);
    return got;
  },

  async "split view: editors painted (of 2)"() {
    const world = makeWorld();
    world.editors = [editor(world.doc), editor(world.doc)];
    load(world).ext.activate({ subscriptions: [] });
    await advance(2000);
    const got = world.editors.filter((ed) => ed.painted.projectCall === 1).length;
    assert.strictEqual(got, 2);
    return got;
  },

  async "tab comes back unchanged: token requests"() {
    const world = makeWorld();
    await started(world);
    const back = editor(world.doc);
    world.editors = [back];
    world.events.visible.fire([back]);
    await advance(2000);
    assert.strictEqual(tokenRequests(world), 0);
    assert.strictEqual(back.painted.projectCall, 1);
    return `${tokenRequests(world)} (repainted: ${back.painted.projectCall === 1})`;
  },

  async "autosave: 10 saves of a.py: lookups / token requests"() {
    const world = makeWorld();
    await started(world);
    for (let i = 0; i < 10; i++) {
      fire(world, "onDidChange", "/proj/a.py");
      await advance(1500);
    }
    assert.strictEqual(world.lookedUp.length, 0);
    assert.strictEqual(tokenRequests(world), 0);
    return `${world.lookedUp.length} / ${tokenRequests(world)}`;
  },

  async "autosave, then the tab comes back: token requests"() {
    const world = makeWorld();
    await started(world);
    fire(world, "onDidChange", "/proj/a.py");
    await advance(1500);
    world.calls = {};
    const back = editor(world.doc);
    world.editors = [back];
    world.events.visible.fire([back]);
    await advance(2000);
    assert.strictEqual(tokenRequests(world), 0);
    return tokenRequests(world);
  },

  async "save flips the dirty flag (change event, no content): token requests"() {
    const world = makeWorld();
    await started(world);
    for (let i = 0; i < 10; i++) {
      world.events.change.fire({ document: world.doc, contentChanges: [] });
      await advance(1500);
    }
    assert.strictEqual(tokenRequests(world), 0);
    return tokenRequests(world);
  },

  async "b.py shown for the first time: lookups redone in a.py"() {
    const world = makeWorld();
    await started(world);
    const b = editor(world.other);
    world.editors = [b];
    world.events.visible.fire([b]);
    await advance(2000);
    world.lookedUp.length = 0;
    const back = editor(world.doc);
    world.editors = [back];
    world.events.visible.fire([back]);
    await advance(2000);
    assert.strictEqual(world.lookedUp.length, 0);
    return world.lookedUp.length;
  },

  async "hidden b.py: body edit (definitions unchanged): lookups"() {
    const world = makeWorld();
    await started(world);
    world.other.lines[1] = "    return 2";
    world.other.version++;
    world.events.change.fire({ document: world.other, contentChanges: [{}] });
    await advance(2000);
    world.lookedUp.length = 0;
    world.other.lines[1] = "    return 3";
    world.other.version++;
    world.events.change.fire({ document: world.other, contentChanges: [{}] });
    await advance(2000);
    assert.strictEqual(world.lookedUp.length, 0);
    return world.lookedUp.length;
  },

  async "hidden b.py: helper deleted (unsaved): a.py stops painting it as project"() {
    const world = makeWorld();
    await started(world);
    world.other.lines = ["x = 1"];
    world.other.version++;
    world.events.change.fire({ document: world.other, contentChanges: [{}] });
    await advance(2000);
    world.symbols["/proj/b.py"] = [];
    world.definitions.helper = ["/proj/.venv/lib/site-packages/helpers/x.py"];
    world.other.version++;
    world.events.change.fire({ document: world.other, contentChanges: [{}] });
    await advance(2000);
    assert.strictEqual(world.editors[0].painted.projectCall, 0);
    return `${world.editors[0].painted.projectCall === 0} (re-looked up: ${world.lookedUp.join(", ") || "nothing"})`;
  },

  async "closed b.py changed on disk (git): a.py relooks up"() {
    const world = makeWorld();
    await started(world);
    const open = world.other;
    world.other = world.doc;
    world.definitions.helper = ["/proj/a.py"];
    fire(world, "onDidChange", "/proj/b.py");
    await advance(3000);
    world.other = open;
    assert.strictEqual(world.editors[0].painted.projectCall, 0);
    return `${world.editors[0].painted.projectCall === 0} (re-looked up: ${world.lookedUp.join(", ") || "nothing"})`;
  },

  async "undo: line edited 20 times then restored: lookups on restore"() {
    const world = makeWorld();
    const ext = await started(world);
    for (let i = 0; i < 20; i++) {
      edit(world, 2, `helper()  # edit ${i}`);
      await advance(1000);
    }
    world.lookedUp.length = 0;
    edit(world, 2, "helper()");
    await advance(1000);
    assert.strictEqual(world.lookedUp.length, 0);
    return `${world.lookedUp.length} (cache: ${cacheSize(ext.__state)} entries)`;
  },

  async "cache entries after 1,500 edits of one line (file has 2 names)"() {
    const world = makeWorld();
    const ext = await started(world);
    for (let i = 0; i < 1500; i++) {
      edit(world, 2, `helper()  # edit ${i}`);
      await advance(600);
    }
    const size = cacheSize(ext.__state);
    assert.ok(size <= 1002);
    return size;
  },

  async "cache entries after the file closes"() {
    const world = makeWorld();
    const ext = await started(world);
    world.editors = [];
    world.events.close.fire(world.doc);
    await advance(1000);
    assert.strictEqual(cacheSize(ext.__state), 0);
    return cacheSize(ext.__state);
  },

  async "pip install touches .venv: lookups redone"() {
    const world = makeWorld();
    await started(world);
    fire(world, "onDidChange", "/proj/.venv/lib/site-packages/torch/x.py");
    await advance(3000);
    assert.strictEqual(world.lookedUp.length, 0);
    return world.lookedUp.length;
  },

  // --- new v20.7 unit & integration tests -----------------------------------------------------------------------

  async "modifier bitmask > 31 does not alias bit 0 to modifier 32"() {
    const mods = Array.from({ length: 34 }, (_, i) => `m${i}`);
    mods[0] = "declaration";
    mods[32] = "library";
    const world = {
      calls: {},
      lookedUp: [],
      ready: true,
      legend: { tokenTypes: ["function"], tokenModifiers: mods },
      definitions: { foo: ["/proj/b.py"] },
      symbols: { "/proj/a.py": [] },
      doc: makeDoc(["def foo(): pass"], "python"),
      other: makeDoc([], "python"),
      encode: () => encodeTokens([{ line: 0, char: 4, length: 3, typeIdx: 0, modBits: 1 }]), // bit 0 only (declaration)
    };
    world.editors = [editor(world.doc)];
    load(world).ext.activate({ subscriptions: [] });
    await advance(2000);
    // If bit 32 aliased bit 0, `foo` would look like `library` and get looked up & painted projectCall.
    assert.strictEqual(world.lookedUp.length, 0);
    assert.strictEqual(world.editors[0].painted.projectCall, 0);
    return "ok";
  },

  async "Java var: painted as declarationKeyword, no type lookup or cross-contamination"() {
    const world = {
      calls: {},
      lookedUp: [],
      ready: true,
      legend: { tokenTypes: ["class", "interface"], tokenModifiers: ["public"] },
      definitions: { Report: ["/proj/Check.java"], ArrayList: ["/jdk/ArrayList.java"], List: ["/jdk/List.java"] },
      symbols: { "/proj/Check.java": [] },
      doc: makeDoc(
        ["var r = new Report();", "var xs = new ArrayList();", "var ys = List.of();"],
        "java"
      ),
      other: makeDoc([], "java"),
      encode: () =>
        encodeTokens([
          { line: 0, char: 0, length: 3, typeIdx: 0, modBits: 0 }, // var (class)
          { line: 0, char: 12, length: 6, typeIdx: 0, modBits: 0 }, // Report
          { line: 1, char: 0, length: 3, typeIdx: 0, modBits: 1 }, // var (class)
          { line: 1, char: 13, length: 9, typeIdx: 0, modBits: 1 }, // ArrayList
          { line: 2, char: 0, length: 3, typeIdx: 1, modBits: 1 }, // var (interface)
          { line: 2, char: 9, length: 4, typeIdx: 1, modBits: 1 }, // List
        ]),
    };
    world.editors = [editor(world.doc)];
    load(world, { doc: "/proj/Check.java", other: "/proj/Other.java" }).ext.activate({ subscriptions: [] });
    await advance(2000);
    assert.strictEqual(world.editors[0].painted.declarationKeyword, 3);
    assert.strictEqual(world.editors[0].painted.externalType, 2); // ArrayList, List only
    assert.ok(!world.lookedUp.includes("var"));
    return "ok";
  },

  async "C# extensionMethod participates in ownership ladder"() {
    const world = {
      calls: {},
      lookedUp: [],
      ready: true,
      legend: { tokenTypes: ["extensionMethod"], tokenModifiers: [] },
      definitions: { Select: ["/dotnet/Enumerable.cs"], MyExt: ["/proj/Ext.cs"] },
      symbols: { "/proj/Program.cs": [] },
      doc: makeDoc(["xs.Select(x => x).MyExt();"], "csharp"),
      other: makeDoc([], "csharp"),
      encode: () =>
        encodeTokens([
          { line: 0, char: 3, length: 6, typeIdx: 0, modBits: 0 },
          { line: 0, char: 18, length: 5, typeIdx: 0, modBits: 0 },
        ]),
    };
    world.editors = [editor(world.doc)];
    load(world, { doc: "/proj/Program.cs", other: "/proj/Ext.cs" }).ext.activate({ subscriptions: [] });
    await advance(2000);
    assert.strictEqual(world.editors[0].painted.externalCall, 1);
    assert.strictEqual(world.editors[0].painted.projectCall, 1);
    return "ok";
  },

  async "qualified types in declaredElsewhere keep qualifiers apart"() {
    const world = {
      calls: {},
      lookedUp: [],
      ready: true,
      legend: { tokenTypes: ["enum"], tokenModifiers: [] },
      symbols: { "/proj/main.rs": [] },
      doc: makeDoc(["let a: std::io::Error;", "let b: crate::Error;"], "rust"),
      other: makeDoc([], "rust"),
      encode: () =>
        encodeTokens([
          { line: 0, char: 16, length: 5, typeIdx: 0, modBits: 0 },
          { line: 1, char: 14, length: 5, typeIdx: 0, modBits: 0 },
        ]),
      resolveDefinition: (_uri, pos, Uri, Range) => [
        { uri: Uri.file(pos.line === 0 ? "/sysroot/std/io.rs" : "/proj/error.rs"), range: new Range(0, 0, 0, 0) },
      ],
    };
    world.editors = [editor(world.doc)];
    load(world, { doc: "/proj/main.rs", other: "/proj/error.rs" }).ext.activate({ subscriptions: [] });
    await advance(2000);
    assert.strictEqual(world.editors[0].painted.externalType, 1);
    assert.strictEqual(world.editors[0].painted.projectType, 1);
    return "ok";
  },

  async "TS callableValues & esImportBindings edge cases"() {
    const world = makeWorld();
    const { ext } = load(world);
    const { esImportBindings, callableValues } = ext.__internals;

    const importSrc = [
      'import { default as Foo } from "https://esm.sh/foo"; // comment',
      "import {",
      "  bar,",
      "}",
      'from "./bar";',
    ];
    const parsed = esImportBindings((i) => importSrc[i], importSrc.length);
    assert.strictEqual(parsed.bindings.get("Foo"), "https://esm.sh/foo#default");
    assert.strictEqual(parsed.bindings.get("bar"), "./bar#bar");
    assert.ok(!parsed.importNames.some((n) => importSrc[n.line].slice(n.char, n.char + n.length) === "default"));
    assert.ok(parsed.importNames.some((n) => n.local === "Foo"));

    const cbSrc = [
      "function run(cb = () => {}) {",
      "  cb();",
      "}",
      "const {",
      "  onClick,",
      "} = props;",
      "onClick();",
      "const realFn = (x: number) => x;",
    ];
    const cbTokens = [
      { line: 0, char: 13, length: 2, type: "function", modifiers: ["declaration"] }, // cb param with arrow default
      { line: 1, char: 2, length: 2, type: "function", modifiers: [] }, // cb()
      { line: 4, char: 2, length: 7, type: "function", modifiers: ["declaration"] }, // onClick destructured const
      { line: 6, char: 0, length: 7, type: "function", modifiers: [] }, // onClick()
      { line: 7, char: 6, length: 6, type: "function", modifiers: ["declaration"] }, // realFn arrow
    ];
    const roles = callableValues(cbTokens, (t) => cbSrc[t.line].slice(t.char, t.char + t.length), (i) => cbSrc[i], cbSrc.length);
    assert.deepStrictEqual(
      roles.map((r) => [cbSrc[r.token.line].slice(r.token.char, r.token.char + r.token.length), r.ladder]),
      [
        ["cb", "parameterDeclaration"],
        ["cb", "parameter"],
        ["onClick", "variable"],
        ["onClick", "variable"],
      ]
    );
    return "ok";
  },

  async "Go import quotes: dot import, trailing comment, comment line inside block"() {
    const world = makeWorld();
    const { ext } = load(world);
    const src = [
      'import . "fmt"',
      "import ( // grouped",
      '  // see "example"',
      '  _ "net/http"',
      ")",
    ];
    const quotes = ext.__internals.goImportQuotes((i) => src[i], src.length);
    assert.deepStrictEqual(
      quotes.map((q) => [q.token.line, q.token.char]),
      [
        [0, 9],
        [0, 13],
        [3, 4],
        [3, 13],
      ]
    );
    return "ok";
  },

  async "maskedLines: char literals, Ruby regexes, and heredocs"() {
    const world = makeWorld();
    const { ext } = load(world);
    const { maskedLines, ELIXIR_SYNTAX, RUBY_SYNTAX, PHP_SYNTAX } = ext.__internals;

    const ex = ['a = ?" + ?#', "Foo.bar()"];
    const exMasked = maskedLines((i) => ex[i], ex.length, ELIXIR_SYNTAX);
    assert.strictEqual(exMasked[1], "Foo.bar()");

    const rb = ['x = text.scan(/#"/)', "body = <<~TXT", "  FakeCall.run()", "TXT", "RealCall.go()"];
    const rbMasked = maskedLines((i) => rb[i], rb.length, RUBY_SYNTAX);
    assert.strictEqual(rbMasked[2].trim(), "");
    assert.strictEqual(rbMasked[4], "RealCall.go()");

    const php = ["$s = <<<EOT", "  FakeClass::call()", "EOT;", "real_fn();"];
    const phpMasked = maskedLines((i) => php[i], php.length, PHP_SYNTAX);
    assert.strictEqual(phpMasked[1].trim(), "");
    assert.strictEqual(phpMasked[3], "real_fn();");
    return "ok";
  },

  async "Elixir: typespecs use type ladder and cross-file changes repaint"() {
    const mainDoc = makeDoc(
      [
        "defmodule App do",
        "  alias App.Helper",
        "  @spec run(String.t()) :: Helper.t()",
        "  def run(x), do: Helper.go(x)",
        "end",
      ],
      "elixir"
    );
    const helperDoc = makeDoc(["defmodule App.Helper do", "  def go(x), do: x", "end"], "elixir");
    const world = {
      calls: {},
      lookedUp: [],
      ready: true,
      symbols: {},
      docs: [mainDoc, helperDoc],
      files: {
        "/proj/lib/app.ex": mainDoc.lines.join("\n"),
        "/proj/lib/helper.ex": helperDoc.lines.join("\n"),
      },
    };
    const { ext, vscode } = load(world);
    mainDoc.uri = vscode.Uri.file("/proj/lib/app.ex");
    helperDoc.uri = vscode.Uri.file("/proj/lib/helper.ex");
    const ed = editor(mainDoc);
    world.editors = [ed];
    ext.activate({ subscriptions: [] });
    await advance(2000);
    assert.strictEqual(ed.painted.externalType, 1); // String.t()
    assert.strictEqual(ed.painted.projectType, 1); // Helper.t()
    assert.strictEqual(ed.painted.projectCall, 1); // Helper.go(x)

    // Unsaved edit in hidden helper.ex renames module -> mainDoc repaints and Helper.go becomes external.
    helperDoc.lines[0] = "defmodule App.Renamed do";
    helperDoc.version++;
    world.events.change.fire({ document: helperDoc, contentChanges: [{}] });
    await advance(2000);
    assert.strictEqual(ed.painted.projectCall, 0);
    assert.strictEqual(ed.painted.externalCall, 1);
    return "ok";
  },

  async "INSTALLED: src/env is project; ecosystem target/vendor are language-scoped"() {
    const world = makeWorld();
    const { ext } = load(world);
    const { isInstalled } = ext.__internals;
    assert.strictEqual(isInstalled("/proj/src/env/config.py", "python"), false);
    assert.strictEqual(isInstalled("/proj/env/lib/python3.12/site-packages/pkg/a.py", "python"), true);
    assert.strictEqual(isInstalled("/proj/target/foo.py", "python"), false);
    assert.strictEqual(isInstalled("/proj/target/debug/build/foo.rs", "rust"), true);
    assert.strictEqual(isInstalled("/proj/vendor/lib/a.go", "go"), true);
    assert.strictEqual(isInstalled("/proj/vendor/lib/a.ts", "typescript"), false);
    return "ok";
  },

  async "SETTLING runs once per opened document, not after subsequent edits"() {
    const world = {
      calls: {},
      lookedUp: [],
      ready: true,
      legend: { tokenTypes: ["function"], tokenModifiers: [] },
      definitions: { helper: ["/proj/other.rs"] },
      symbols: { "/proj/main.rs": [] },
      doc: makeDoc(["helper();"], "rust"),
      other: makeDoc([], "rust"),
      encode: () => encodeTokens([{ line: 0, char: 0, length: 6, typeIdx: 0, modBits: 0 }]),
    };
    world.editors = [editor(world.doc)];
    load(world, { doc: "/proj/main.rs", other: "/proj/other.rs" }).ext.activate({ subscriptions: [] });
    await advance(65000); // initial paint + 3 settling passes (5s, 15s, 40s)
    assert.strictEqual(tokenRequests(world), 4);
    world.calls = {};
    edit(world, 0, "helper(); // edited");
    await advance(65000); // should paint once after 500ms debounce, NO settling retries
    assert.strictEqual(tokenRequests(world), 1);
    return "ok";
  },

  async "transient provider error is not cached permanently"() {
    let fail = true;
    const world = makeWorld();
    world.failDefinition = (name) => name === "helper" && fail;
    world.editors = [editor(world.doc)];
    load(world).ext.activate({ subscriptions: [] });
    await advance(2000);
    assert.strictEqual(world.editors[0].painted.projectCall, 0);
    fail = false;
    edit(world, 3, "torch.zeros()  # touch another line");
    await advance(2000);
    assert.strictEqual(world.editors[0].painted.projectCall, 1);
    return "ok";
  },

  // --- v20.10: Python servers without `library` (basedpyright and other Pyright builds) --------------------------

  async "Pyright legend: calls and types looked up, roles painted, this file's names left alone"() {
    const types = ["namespace", "type", "class", "function", "method", "variable", "decorator", "parameter", "keyword"];
    const modifiers = ["declaration", "builtin", "defaultLibrary", "parameter"];
    const lines = [
      "from b import helper, Helper",
      "import os",
      "Number = int | float",
      "def local(): ...",
      "helper()",
      "os.getcwd()",
      "Helper().work()",
      "local()",
      "shout = lambda: 1",
      "shout()",
      "print(__name__, FLAGS)",
      "@helper",
      "def later(wait: int | None = None) -> None: ...",
      "pairs = {wait: None}",
      "type Pair = tuple[int, None]",
    ];
    const token = (line, word, type, ...mods) => ({
      line,
      char: lines[line].indexOf(word),
      length: word.length,
      typeIdx: types.indexOf(type),
      modBits: mods.reduce((bits, mod) => bits + 2 ** modifiers.indexOf(mod), 0),
    });
    const builtin = ["builtin", "defaultLibrary"];
    const world = {
      calls: {},
      lookedUp: [],
      ready: true,
      legend: { tokenTypes: types, tokenModifiers: modifiers },
      definitions: {
        helper: ["/proj/b.py"],
        Helper: ["/proj/b.py"],
        work: ["/proj/b.py"],
        os: ["/usr/lib/python3.12/os.py"],
        getcwd: ["/usr/lib/python3.12/os.py"],
      },
      symbols: { "/proj/a.py": [] },
      doc: makeDoc(lines, "python"),
      other: makeDoc([], "python"),
      encode: () =>
        encodeTokens([
          token(0, "b", "namespace"),
          token(0, "helper", "function"),
          token(0, "Helper", "class"),
          token(1, "os", "namespace"),
          token(2, "Number", "type"),
          token(2, "int", "class", ...builtin),
          token(2, "float", "class", ...builtin),
          token(3, "local", "function", "declaration"),
          token(4, "helper", "function"),
          token(5, "os", "namespace"),
          token(5, "getcwd", "function"),
          token(6, "Helper", "class"),
          token(6, "work", "method"),
          token(7, "local", "function"),
          token(8, "shout", "function"),
          token(9, "shout", "function"),
          token(10, "print", "function", ...builtin),
          token(10, "__name__", "variable"),
          token(10, "FLAGS", "variable"),
          token(11, "@", "decorator"),
          token(11, "helper", "decorator"),
          token(12, "later", "function", "declaration"),
          token(12, "wait", "parameter", "declaration", "parameter"),
          token(12, "int", "class", ...builtin),
          token(13, "pairs", "variable"),
          token(13, "wait", "variable"),
          token(14, "type", "keyword"),
          token(14, "Pair", "class"),
          token(14, "tuple", "class", ...builtin),
          token(14, "int", "class", ...builtin),
        ]),
    };
    world.editors = [editor(world.doc)];
    load(world).ext.activate({ subscriptions: [] });
    await advance(2000);
    const painted = world.editors[0].painted;
    assert.strictEqual(painted.projectCall, 4); // helper: imported, called, as a decorator; work
    assert.strictEqual(painted.projectType, 2); // Helper: imported, used
    assert.strictEqual(painted.externalCall, 1); // os.getcwd
    assert.strictEqual(painted.typeDeclaration, 2); // Number, Pair
    assert.strictEqual(painted.declarationKeyword, 1); // the `type` of `type Pair = ...`
    // None as a hint: the parameter's annotation and the return type; not the default, the dict value or the alias's
    assert.strictEqual(painted.externalType, 2);
    assert.strictEqual(painted.variable, 2); // shout
    assert.strictEqual(painted.dunder, 1); // __name__
    assert.strictEqual(painted.constant, 1); // FLAGS
    assert.strictEqual(painted.punctuation, 1); // the decorator's @
    // os.getcwd is external because `os` is: one lookup for the module, none for the member or for this file's names.
    for (const name of ["getcwd", "local", "shout", "print", "int", "Number"]) assert.ok(!world.lookedUp.includes(name), name);
    assert.strictEqual(world.lookedUp.filter((name) => name === "helper").length, 2); // the import line, then shared
    return `ok (looked up: ${world.lookedUp.join(", ")})`;
  },
};

(async () => {
  let failures = 0;
  for (const [name, test] of Object.entries(tests)) {
    nowMs = 0;
    timers.clear();
    try {
      const result = await test();
      console.log(`PASS  ${name}: ${result}`);
    } catch (err) {
      failures++;
      console.error(`FAIL  ${name}: ${err.message}`);
    }
  }
  if (failures) process.exit(1);
})();
