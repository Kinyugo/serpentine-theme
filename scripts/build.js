#!/usr/bin/env node
// Merge src/*.json into themes/serpentine-dark-color-theme.json.
// Usage: node scripts/build.js
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");

// Sources may contain comments / trailing commas (JSONC).
function readJsonc(file) {
  const text = fs.readFileSync(path.join(root, "src", file), "utf8");
  const stripped = text
    .replace(/("(?:\\.|[^"\\])*")|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (m, str) => str || "")
    .replace(/,(\s*[}\]])/g, "$1");
  return JSON.parse(stripped);
}

const workbench = readJsonc("workbench.json");
const parts = ["base.json", "languages.json", "python.json"].map(readJsonc);

const theme = {
  $schema: "vscode://schemas/color-theme",
  name: "Serpentine Dark",
  type: "dark",
  semanticHighlighting: true,
  colors: workbench,
  tokenColors: parts.flatMap((p) => p.tokenColors ?? []),
  semanticTokenColors: Object.assign({}, ...parts.map((p) => p.semanticTokenColors ?? {})),
};

// VS Code's CUDA grammar is a copy of the C++ one with every scope suffixed `.cuda-cpp`: a `.cpp` scope without its
// twin leaves .cu files on the generic rules (`#include` in control-flow magenta).
const scopes = new Set(
  theme.tokenColors.flatMap((rule) => [].concat(rule.scope ?? []).flatMap((s) => s.split(",").map((part) => part.trim())))
);
const untwinned = [...scopes].filter((s) => /\.cpp\b/.test(s) && !scopes.has(s.replace(/\.cpp\b/g, ".cuda-cpp")));
if (untwinned.length) {
  console.error(`.cpp scopes without a .cuda-cpp twin:\n  ${untwinned.join("\n  ")}`);
  process.exit(1);
}

// Fail on exact duplicate TextMate scopes with conflicting settings (e.g. a later language file accidentally
// overriding a base rule like `invalid.deprecated`).
const seenScopes = new Map();
const conflicts = [];
for (const rule of theme.tokenColors) {
  const value = JSON.stringify(rule.settings);
  for (const s of [].concat(rule.scope ?? []).flatMap((item) => item.split(",").map((part) => part.trim()))) {
    const prev = seenScopes.get(s);
    if (prev && prev.value !== value) {
      conflicts.push(`${s}: "${prev.name}" (${prev.value}) vs "${rule.name}" (${value})`);
    }
    seenScopes.set(s, { name: rule.name, value });
  }
}
if (conflicts.length) {
  console.error(`conflicting duplicate scopes:\n  ${conflicts.join("\n  ")}`);
  process.exit(1);
}

// Keep `package.json` contributes.colors and `src/workbench.json` `serpentineDark.ownership.*` in exact lockstep.
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const contributed = new Map(
  (pkg.contributes?.colors ?? [])
    .filter((c) => c.id.startsWith("serpentineDark.ownership."))
    .map((c) => [c.id, c.defaults?.dark?.toUpperCase()])
);
const themed = new Map(
  Object.entries(workbench)
    .filter(([k]) => k.startsWith("serpentineDark.ownership."))
    .map(([k, v]) => [k, v.toUpperCase()])
);
const colourDrift = [];
for (const [id, dark] of contributed) {
  if (!themed.has(id)) colourDrift.push(`${id}: in package.json but missing from src/workbench.json`);
  else if (themed.get(id) !== dark) colourDrift.push(`${id}: package.json ${dark} != src/workbench.json ${themed.get(id)}`);
}
for (const id of themed.keys()) {
  if (!contributed.has(id)) colourDrift.push(`${id}: in src/workbench.json but missing from package.json`);
}
if (colourDrift.length) {
  console.error(`ownership colour mismatch:\n  ${colourDrift.join("\n  ")}`);
  process.exit(1);
}

const out = path.join(root, "themes", "serpentine-dark-color-theme.json");
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(theme, null, 2) + "\n");
console.log(
  `wrote ${path.relative(root, out)}: ${Object.keys(theme.colors).length} colors, ` +
    `${theme.tokenColors.length} token rules, ` +
    `${Object.keys(theme.semanticTokenColors).length} semantic rules`
);
