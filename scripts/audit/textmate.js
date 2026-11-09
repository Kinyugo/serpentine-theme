#!/usr/bin/env node
// TextMate layer of the audit: tokenise a file with the grammars VS Code would use (built-in and installed extensions,
// injections included) and resolve each token's colour through the built theme, the way the editor does before
// semantic tokens arrive (and in hovers, which never get semantic tokens).
//
//   node scripts/audit/textmate.js --line 'def f[T](x) -> T: ...'   one line (Python; --lang <id> for others)
//   node scripts/audit/textmate.js --summary samples/go/main.go      whole file: grouped by innermost scope
//   node scripts/audit/textmate.js --range scripts/audit/fixtures/coverage.py 40-60 lines 40-60, tokenised in file context
//
// The language comes from the file extension (or --lang <id>). Needs `npm install` (vscode-textmate, vscode-oniguruma).
const fs = require("fs");
const os = require("os");
const path = require("path");
const vt = require("vscode-textmate");
const oniguruma = require("vscode-oniguruma");

const ROOT = path.join(__dirname, "..", "..");
const THEME = path.join(ROOT, "themes", "serpentine-dark-color-theme.json");
const EXTENSION_DIRS = [
  process.env.VSCODE_BUILTIN_EXTENSIONS || "/usr/share/code/resources/app/extensions",
  path.join(os.homedir(), ".vscode", "extensions"),
];

// Every grammar the installed VS Code knows, plus this repo's own (the Elixir injection): scope -> file, language ->
// scope, file extension -> language, and injection grammars by the scope they inject into. Later extension versions
// overwrite earlier ones.
function catalogue() {
  const found = { grammars: {}, languages: {}, extensions: {}, injections: {} };
  const folders = EXTENSION_DIRS.filter((dir) => fs.existsSync(dir)).flatMap((dir) =>
    fs.readdirSync(dir).sort().map((name) => path.join(dir, name))
  );
  for (const folder of [...folders, ROOT]) {
    const manifest = path.join(folder, "package.json");
    if (!fs.existsSync(manifest)) continue;
    const contributes = JSON.parse(fs.readFileSync(manifest, "utf8")).contributes ?? {};
    for (const language of contributes.languages ?? []) {
      for (const extension of language.extensions ?? []) found.extensions[extension.toLowerCase()] = language.id;
    }
    for (const grammar of contributes.grammars ?? []) {
      found.grammars[grammar.scopeName] = path.join(folder, grammar.path);
      if (grammar.language) found.languages[grammar.language] = grammar.scopeName;
      for (const target of grammar.injectTo ?? []) (found.injections[target] ??= []).push(grammar.scopeName);
    }
  }
  return found;
}

const known = catalogue();
const onigLib = oniguruma
  .loadWASM(fs.readFileSync(require.resolve("vscode-oniguruma/release/onig.wasm")).buffer)
  .then(() => ({
    createOnigScanner: (patterns) => new oniguruma.OnigScanner(patterns),
    createOnigString: (s) => new oniguruma.OnigString(s),
  }));

const theme = JSON.parse(fs.readFileSync(THEME, "utf8"));
const registry = new vt.Registry({
  onigLib,
  theme: { name: "serpentine", settings: [{ settings: { foreground: theme.colors["editor.foreground"] } }, ...theme.tokenColors] },
  loadGrammar: async (scope) =>
    known.grammars[scope] ? vt.parseRawGrammar(fs.readFileSync(known.grammars[scope], "utf8"), known.grammars[scope]) : null,
  getInjections: (scope) => known.injections[scope],
});

// Palette steps by family (DESIGN.md table), so a summary shows the meaning a token was given, not just a hex.
const FAMILY = {
  "#8BF0C6": "mint decl", "#71D1A8": "mint call", "#61B18F": "mint project", "#4D9376": "mint external",
  "#FFBDAA": "salmon decl", "#E1A691": "salmon type", "#BB8E7F": "salmon project", "#9E7064": "salmon external",
  "#D3BE67": "gold param decl", "#AFA46A": "gold param", "#8F8A66": "gold self", "#C9BC80": "gold key",
  "#5CC6DB": "cyan string", "#5E9EAD": "cyan docstring",
  "#9AA5E6": "peri number", "#8792D8": "peri constant", "#7A84C4": "peri unit",
  "#C681B4": "magenta control", "#9E6A8A": "magenta logical",
  "#747A87": "slate def", "#6A707C": "slate import", "#839B9D": "teal module", "#9D86C4": "purple meta",
  "#B9B9B3": "fg", "#949490": "grey operator", "#8E8F90": "grey punct", "#808286": "grey ()", "#75787E": "grey []",
  "#707379": "grey {}", "#8B8781": "comment", "#F85149": "INVALID",
};
const label = (colour) => `${colour} ${FAMILY[colour?.toUpperCase()] ?? "?"}`;

// Yield every token of every line with its scopes and resolved foreground.
function* tokens(grammar, lines) {
  const colourMap = registry.getColorMap();
  let state = vt.INITIAL;
  for (const [index, line] of lines.entries()) {
    const scoped = grammar.tokenizeLine(line, state);
    const binary = grammar.tokenizeLine2(line, state).tokens;
    state = scoped.ruleStack;
    const colourAt = (offset) => {
      let colour;
      for (let i = 0; i < binary.length; i += 2) if (binary[i] <= offset) colour = colourMap[(binary[i + 1] >>> 15) & 0x1ff];
      return colour;
    };
    for (const t of scoped.tokens) {
      yield { line: index + 1, text: line.slice(t.startIndex, t.endIndex), colour: colourAt(t.startIndex), scopes: t.scopes.slice(1) };
    }
  }
}

const args = process.argv.slice(2);
const langFlag = args.indexOf("--lang");
const lang = langFlag >= 0 ? args.splice(langFlag, 2)[1] : null;
const [mode, arg] = args;
const language = lang ?? (mode === "--line" ? "python" : known.extensions[path.extname(arg ?? "").toLowerCase()]);
if (!known.languages[language]) {
  console.error(`no grammar for ${arg} (language ${language})`);
  process.exit(2);
}

registry.loadGrammar(known.languages[language]).then((grammar) => {
  if (mode === "--line") {
    for (const t of tokens(grammar, [arg])) {
      if (t.text.trim()) console.log(JSON.stringify(t.text).padEnd(16), label(t.colour).padEnd(26), t.scopes.join(" "));
    }
  } else if (mode === "--range") {
    // Tokenise the whole file (multi-line constructs need the earlier lines) but print only lines from-to.
    const [from, to] = args[2].split("-").map(Number);
    for (const t of tokens(grammar, fs.readFileSync(arg, "utf8").split("\n"))) {
      if (t.line >= from && t.line <= to && t.text.trim()) {
        console.log(String(t.line).padStart(5), JSON.stringify(t.text).padEnd(16), label(t.colour).padEnd(26), t.scopes.join(" "));
      }
    }
  } else if (mode === "--summary") {
    const groups = {};
    for (const t of tokens(grammar, fs.readFileSync(arg, "utf8").split("\n"))) {
      if (!t.text.trim()) continue;
      const key = `${label(t.colour).padEnd(26)} ${t.scopes[t.scopes.length - 1]}`;
      groups[key] ??= { count: 0, examples: [] };
      groups[key].count++;
      if (groups[key].examples.length < 5 && !groups[key].examples.includes(t.text)) groups[key].examples.push(t.text);
    }
    for (const key of Object.keys(groups).sort()) {
      console.log(String(groups[key].count).padStart(4), key.padEnd(90), JSON.stringify(groups[key].examples));
    }
  } else {
    console.error("usage: textmate.js [--lang <id>] --line '<code>' | --summary <file> | --range <file> <from-to>");
    process.exit(2);
  }
});
