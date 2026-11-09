// Regression harness for extension.js: drives it with a fake `vscode` module and a fake clock, and counts what it asks
// Pylance for. Usage: node scripts/ownership-harness.js extension.js   (or an older one, e.g. git show vN:extension.js > /tmp/old.js)
const Module = require("module");
const fs = require("fs");
const path = require("path");

const target = path.resolve(process.argv[2]);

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
    ThemeColor: class {},
    ColorThemeKind: { Light: 1, Dark: 2, HighContrast: 3 },
    SymbolKind: { Class: 4, Function: 11 },
    window: {
      get visibleTextEditors() {
        return world.editors;
      },
      activeColorTheme: { kind: 2 },
      createTextEditorDecorationType: (options) => ({ name: String(options.color?.constructor && world.nextName()), dispose() {} }),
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
        return [world.doc, world.other];
      },
      getWorkspaceFolder: (uri) => (uri.fsPath.startsWith("/proj/") ? { uri } : undefined),
      asRelativePath: (uri) => uri.fsPath,
      createFileSystemWatcher: () => watcher,
      onDidChangeTextDocument: world.events.change,
      onDidCloseTextDocument: world.events.close,
      onDidChangeConfiguration: world.events.config,
    },
    commands: {
      executeCommand: async (name, uri, position) => {
        world.calls[name] = (world.calls[name] ?? 0) + 1;
        if (name === "vscode.provideDocumentSemanticTokensLegend") return world.legend;
        if (name === "vscode.provideDocumentSemanticTokens") {
          const document = [world.doc, world.other].find((d) => d.uri.fsPath === uri.fsPath);
          return world.ready ? { data: world.encode(document) } : null;
        }
        if (name === "vscode.executeDocumentSymbolProvider") return world.symbols[uri.fsPath];
        if (name === "vscode.executeDefinitionProvider") {
          const document = [world.doc, world.other].find((d) => d.uri.fsPath === uri.fsPath);
          const text = document.lines[position.line].slice(position.character).match(/^\w+/)[0];
          world.lookedUp.push(text);
          return (world.definitions[text] ?? []).map((p) => ({ uri: Uri.file(p), range: new Range(0, 0, 0, 0) }));
        }
      },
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
    names: ["projectCall", "projectType", "externalType", "localType", "typeDeclaration"],
  };
  let decoration = 0;
  world.nextName = () => world.names[decoration++];
  world.doc = {
    lines: ["from b import helper", "import torch", "helper()", "torch.zeros()"],
    version: 1,
    languageId: "python",
    lineAt(i) {
      return { text: this.lines[i] };
    },
    get lineCount() {
      return this.lines.length;
    },
  };
  // b.py: open in VS Code but not visible.
  world.other = Object.defineProperties({ lines: ["def helper():", "    return 1"], version: 1, languageId: "python" }, Object.getOwnPropertyDescriptors({ lineAt: world.doc.lineAt, get lineCount() { return this.lines.length; } }));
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

function editor(world) {
  const ed = { document: world.doc, painted: {} };
  ed.setDecorations = (type, ranges) => (ed.painted[type.name] = ranges.length);
  return ed;
}

// Load a fresh copy of the extension against a fresh world; expose its module-level state for inspection.
function load(world) {
  const vscode = makeVscode(world);
  world.doc.uri = vscode.Uri.file("/proj/a.py");
  world.other.uri = vscode.Uri.file("/proj/b.py");
  const originalLoad = Module._load;
  Module._load = (request, ...rest) => (request === "vscode" ? vscode : originalLoad(request, ...rest));
  const source =
    fs.readFileSync(target, "utf8") +
    "\nmodule.exports.__state = { owners: typeof owners !== 'undefined' ? owners : undefined," +
    " lookups: typeof lookups !== 'undefined' ? lookups : undefined };";
  const mod = new Module(target, module);
  mod.filename = target;
  mod.paths = Module._nodeModulePaths(path.dirname(target));
  mod._compile(source, target);
  Module._load = originalLoad;
  const context = { subscriptions: [] };
  return { ext: mod.exports, context };
}

const cacheSize = (state) => (state.owners ? state.owners.size : [...state.lookups.values()].reduce((n, m) => n + m.size, 0));

function edit(world, line, text) {
  world.doc.lines[line] = text;
  world.doc.version++;
  world.events.change.fire({ document: world.doc, contentChanges: [{ text }] });
}

const fire = (world, event, fsPath) => world.watcher[event].fire({ fsPath, toString: () => `file://${fsPath}` });

// Activate with a.py visible and painted; return the extension.
async function started(world) {
  world.editors = [editor(world)];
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
    world.editors = [editor(world)];
    load(world).ext.activate({ subscriptions: [] });
    for (let i = 0; i < 4; i++) {
      await advance(600);
      edit(world, 2, `helper()  # ${i}`);
    }
    await advance(1000);
    const before = tokenRequests(world);
    await advance(5000);
    return tokenRequests(world) - before;
  },

  async "split view: editors painted (of 2)"() {
    const world = makeWorld();
    world.editors = [editor(world), editor(world)];
    load(world).ext.activate({ subscriptions: [] });
    await advance(2000);
    return world.editors.filter((ed) => ed.painted.projectCall === 1).length;
  },

  async "tab comes back unchanged: token requests"() {
    const world = makeWorld();
    await started(world);
    const back = editor(world);
    world.editors = [back];
    world.events.visible.fire([back]);
    await advance(2000);
    return `${tokenRequests(world)} (repainted: ${back.painted.projectCall === 1})`;
  },

  async "autosave: 10 saves of a.py: lookups / token requests"() {
    const world = makeWorld();
    await started(world);
    for (let i = 0; i < 10; i++) {
      fire(world, "onDidChange", "/proj/a.py");
      await advance(1500);
    }
    return `${world.lookedUp.length} / ${tokenRequests(world)}`;
  },

  async "autosave, then the tab comes back: token requests"() {
    const world = makeWorld();
    await started(world);
    fire(world, "onDidChange", "/proj/a.py");
    await advance(1500);
    world.calls = {};
    const back = editor(world);
    world.editors = [back];
    world.events.visible.fire([back]);
    await advance(2000);
    return tokenRequests(world);
  },

  async "save flips the dirty flag (change event, no content): token requests"() {
    const world = makeWorld();
    await started(world);
    for (let i = 0; i < 10; i++) {
      world.events.change.fire({ document: world.doc, contentChanges: [] });
      await advance(1500);
    }
    return tokenRequests(world);
  },

  async "b.py shown for the first time: lookups redone in a.py"() {
    const world = makeWorld();
    await started(world);
    const b = { ...editor(world), document: world.other };
    world.editors = [b];
    world.events.visible.fire([b]);
    await advance(2000);
    world.lookedUp.length = 0;
    const back = editor(world);
    world.editors = [back];
    world.events.visible.fire([back]);
    await advance(2000);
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
    return world.lookedUp.length;
  },

  async "hidden b.py: helper deleted (unsaved): a.py stops painting it as project"() {
    const world = makeWorld();
    await started(world);
    world.other.lines = ["x = 1"];
    world.other.version++;
    world.events.change.fire({ document: world.other, contentChanges: [{}] });
    await advance(2000); // first outline seen for b.py: counts as a change
    world.symbols["/proj/b.py"] = [];
    world.definitions.helper = ["/proj/.venv/lib/site-packages/helpers/x.py"];
    world.other.version++;
    world.events.change.fire({ document: world.other, contentChanges: [{}] });
    await advance(2000);
    return `${world.editors[0].painted.projectCall === 0} (re-looked up: ${world.lookedUp.join(", ") || "nothing"})`;
  },

  async "closed b.py changed on disk (git): a.py relooks up"() {
    const world = makeWorld();
    await started(world);
    const open = world.other;
    world.other = world.doc; // b.py no longer open
    world.definitions.helper = ["/proj/a.py"];
    fire(world, "onDidChange", "/proj/b.py");
    await advance(3000);
    world.other = open;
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
    return `${world.lookedUp.length} (cache: ${cacheSize(ext.__state)} entries)`;
  },

  async "cache entries after 1,500 edits of one line (file has 2 names)"() {
    const world = makeWorld();
    const ext = await started(world);
    for (let i = 0; i < 1500; i++) {
      edit(world, 2, `helper()  # edit ${i}`);
      await advance(600);
    }
    return cacheSize(ext.__state);
  },

  async "cache entries after the file closes"() {
    const world = makeWorld();
    const ext = await started(world);
    world.editors = [];
    world.events.close.fire(world.doc);
    await advance(1000);
    return cacheSize(ext.__state);
  },

  async "pip install touches .venv: lookups redone"() {
    const world = makeWorld();
    await started(world);
    fire(world, "onDidChange", "/proj/.venv/lib/site-packages/torch/x.py");
    await advance(3000);
    return world.lookedUp.length;
  },
};

(async () => {
  for (const [name, test] of Object.entries(tests)) {
    nowMs = 0;
    timers.clear();
    console.log(`${name}: ${await test()}`);
  }
})();
