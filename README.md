# Serpentine

A dark theme built for **reading** code, Python first. The chrome is VS Code's Dark Modern
(`#1F1F1F` editor, `#181818` panels); only the syntax colours change.

## How it reads

- **Hue says what kind of thing a token is.** Mint = callables, salmon = types, gold = parameters,
  cyan = strings, periwinkle = literals, magenta = control flow, purple = meta (dunders, type parameters),
  grey-teal = modules, greys = plumbing.
- **Brightness says how much to look at it.** Definitions are the brightest tokens on the page, so a
  scroll through a file shows its outline. Calls and literals come next, body text after that.
- **Brightness also says who owns a name.** Defined in this file (brightest), elsewhere in your project
  (one step dimmer), external — stdlib, installed packages, builtins — (dimmest). The bundled `extension.js`
  splits project vs external names via definition lookups (or workspace source resolution in Elixir) across
  Python, TypeScript/JavaScript (JSX components included), Rust, Go, Java, C#, C/C++/CUDA, PHP, Ruby and Elixir.
  It only runs while Serpentine is the active theme; turn it off with `"serpentine.ownership.enabled": false`.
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

Also covers TypeScript/JavaScript (JSX/TSX), HTML, CSS/SCSS/Less, Rust, Go, Java, C#, C/C++/CUDA, PHP, Ruby,
Elixir, shell, SQL, JSON, YAML, TOML and Markdown, with the same families: audited against each language's grammar
and usual language server (Pylance, TypeScript, rust-analyzer, gopls, Red Hat Java, C#, cpptools, Intelephense,
Ruby LSP). A small injection grammar gives Elixir's `case`/`cond`/`if`/`with` control-flow colour apart from
`def`/`do`/`end` (it only refines scopes, so other themes look the same).

Syntax ideas borrowed from eppz_Code (colour by meaning, brightness by ownership); no palette or files copied.
