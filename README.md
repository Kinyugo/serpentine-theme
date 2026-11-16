# Serpentine

A dark theme built for **reading** code, Python first. The chrome is VS Code's Dark Modern
(`#1F1F1F` editor, `#181818` panels); only the syntax colours change.

## How it reads

- **Hue says what kind of thing a token is.** Mint = callables, salmon = types, gold = parameters,
  cyan = strings, periwinkle = literals, magenta = control flow, purple = meta (dunders, type parameters),
  grey-teal = modules, greys = plumbing.
- **Brightness says how much to look at it.** Definitions are the brightest tokens on the page, so a
  scroll through a file shows its outline. Calls and literals come next, body text after that.
- **Brightness also says who owns a name.** In Python, TypeScript and JavaScript: defined in this file
  (brightest), elsewhere in your project (one step dimmer), external — stdlib, installed packages, builtins —
  (dimmest). The language server's semantic tokens mark builtins (and, in Pylance, "elsewhere"); the theme's small
  bundled script looks up where each other name is defined to separate your project from external code (JSX
  components included). It only runs while Serpentine is the active theme; turn it
  off with `"serpentine.ownership.enabled": false`.
- **Keywords are furniture.** `def`, `class`, `import`, modifiers: near-grey, at bracket level. Only control flow
  (`return`, `raise`, `if`, `for`, `await`) stays loud.
- **Parameters are gold; attributes are not.** Nothing marks a parameter in a function body except colour;
  `self.x` is already marked by the dot.
- **Type annotations whisper.** `-> None`, `: str`, `dict[str, int]` sit below the code they describe.
- **No italics or bold in code.** Emphasis is luminance and hue only.

## Best with

- `"editor.semanticHighlighting.enabled": true` (the default for this theme).
- Pylance (or another server with semantic tokens) for the ownership ladder.
- Bracket pair colourisation on; brackets fade from light to dark grey with depth.

Also covers TypeScript/JavaScript (JSX/TSX), HTML, CSS/SCSS/Less, Rust, Go, Java, C#, C/C++/CUDA, PHP, Elixir, shell,
SQL, JSON, YAML, TOML and Markdown, with the same families: checked against each language's grammar, and against the
TypeScript server, rust-analyzer and gopls. Elsewhere ownership comes from the language server alone: rust-analyzer
dims std and other crates, gopls dims builtins. A small injection grammar gives Elixir's `case`/`cond`/`if`/`with`
control-flow colour apart from `def`/`do`/`end` (it only refines scopes, so other themes look the same).

Syntax ideas borrowed from eppz_Code (colour by meaning, brightness by ownership); no palette or files copied.
