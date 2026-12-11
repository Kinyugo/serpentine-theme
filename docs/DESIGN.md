# Serpentine Dark — design

What the theme is today: the palette, how each colour reaches the screen, how the three ownership steps are decided
in each language, and the decisions that shaped it. The rules every colour follows are in [RULES.md](RULES.md);
what changed in each version is in [CHANGELOG.md](../CHANGELOG.md).

## Principles
1. **Hue is the kind of thing**: a function is mint, a type salmon, a string cyan, in every language.
2. **Brightness is how much to look at it, and whose it is.** A definition is the brightest text. A name from another
   file of your project is a step dimmer, one from a library dimmer again.
3. **Keywords are furniture**: `def`, `class`, `import` sit below body text. Control flow keeps a strong colour.
4. **Punctuation fades with nesting depth**: operator › separator › `( )` › `[ ]` › `{ }`.
5. **No bold or italic in code.** Emphasis comes from hue and brightness. Markdown prose is the exception.
6. **What the editor shows before the language server answers should agree with what it shows after**, so colours
   don't flicker when the server loads.

Hue as meaning and brightness as ownership come from eppz_Code (ideas only: no colours or files were copied).

## Palette
Nine families, each one hue with a ladder of brightness steps, and a neutral grey ladder. Background `#1F1F1F`.

| Family | Meaning | Ladder, bright → dim |
|---|---|---|
| mint | callables | declaration `#8BF0C6` · defined in this file, and its decorators `#71D1A8` · your project `#61B18F` · external: standard library, packages, builtins `#4D9376` |
| salmon | types | declaration `#FFBDAA` · this file `#E1A691` · your project `#BB8E7F` · external, builtin types, `None` in a hint, HTML and XML tags `#9E7064` |
| gold | parameters | declaration `#D3BE67` · use in the body, keyword-argument names `#AFA46A` · `self` / `cls` / `this` `#8F8A66` · keys in markup and config (attributes, CSS properties, YAML and TOML keys) `#C9BC80` |
| cyan | strings | string `#5CC6DB` · docstring `#5E9EAD` |
| periwinkle | literals | number, escapes, f-string braces, string prefixes `#9AA5E6` · constants, `True` / `None`, enum members `#8792D8` · CSS unit `#7A84C4` |
| magenta | control flow | `if` / `for` / `return` / `raise` / `await` `#C681B4` · `and` / `or` / `not` / `in` `#9E6A8A` |
| slate | structure keywords | `def` / `class` / `const`, preprocessor directives `#747A87` · `import` / `from` / modifiers `#6A707C` |
| grey-teal | modules | module and namespace names, import paths `#839B9D` |
| purple | meta | dunder names, type parameters, macros, attributes and annotations, what a `#pragma` asks `#9D86C4` |
| grey | plumbing | text `#B9B9B3` · operator `#949490` · punctuation `#8E8F90` · `( )` `#808286` · `[ ]` `#75787E` · `{ }` `#707379` · comment (warm) `#8B8781` |

Also: Markdown headings walk the mint ladder from h1 `#8BF0C6` to h6 `#4C8E72`; JSON keys alternate two golds by
depth (`#E0CF86`, `#C0B37A`); invalid code is `#F85149`. That is 36 foregrounds in all.
`python3 -I scripts/inventory.py` prints each one with its contrast and every role that uses it.

Contrast on the background: function declarations 12.1:1 and class declarations 10.3:1 are the only tokens above
10:1; body text 8.4:1; control flow 5.7:1; comments 4.6:1; structure keywords 3.3–3.8:1.

## Chrome
VS Code's Dark Modern, unchanged in layout and accent: editor `#1F1F1F`, side bar, activity bar, title bar, status bar
and panel `#181818`, borders `#2B2B2B`, accent `#0078D4`, line numbers `#6E7681`. Symbol icons and debug-token colours
use the palette. Bracket-pair colours are a grey ladder. Inlay hints are dim with no background, and unused code fades
to half opacity.

## How a colour reaches the screen
Three layers, each drawn over the one before:

1. **TextMate rules** colour what the grammar can see. Sources: `src/base.json` (every language), `src/languages.json`,
   `src/python.json`; `scripts/build.js` merges them in that order, so a later file wins a tie.
2. **Semantic token rules** (in the same files) colour what the language server reports: declarations, parameters,
   builtins, constants. Where a server's token type has no rule, VS Code uses the colour of that type's default scope.
3. **The ownership script** (`extension.js`) paints what no token says: whether a name is defined in your project or
   outside it. It draws editor decorations in theme colours named `serpentineDark.ownership.*`, only while Serpentine
   Dark is the active theme, and `serpentineDark.ownership.enabled` turns it off.

Two injection grammars ship with the theme because VS Code's grammars give one scope to words that mean different
things: Ruby (`end` / `then`, `raise` / `loop`, bare class names) and Elixir (control-flow words, apart from
`def` / `do` / `end`). Each new scope is a child of the one the grammar gave, so other themes colour those words as
before.

## Ownership
A call or a type is on one of three steps: defined **in this file**, **in your project**, or **external**. The script
asks the language server where the name is defined. A file inside the workspace is your project, unless it sits in an
installed-package folder (`.venv`, `site-packages`, `node_modules`, a `vendor` or `target` folder of that language).
Everything else is external. When a name has several definitions (an override, overloads), the nearest owner wins.

| Language | Checked with | What the script does |
|---|---|---|
| Python | Pylance | Pylance marks names from other files `library`. The script looks those up and lifts your project's to the project step. |
| Python | basedpyright | Marks only builtins, so every call and type use is looked up. The script also restores roles this server doesn't report: dunder names, `None` in a hint, a decorator's `@`, callable variables. |
| TypeScript, JavaScript, JSX | built-in server | Marks only `lib.d.ts` names, so every call and type use is looked up. Names on import lines and imported JSX tags take their uses' colour. |
| HTML `<script>` | built-in server | Constants only: the server can't see other script files, so lookups would be wrong. |
| Rust, Go, Java, C#, C, C++, CUDA | rust-analyzer, gopls, Red Hat Java, C#, C/C++ | Every call and type token the server doesn't mark as a declaration or a library name is looked up. |
| PHP, Ruby | Intelephense, Ruby LSP | These servers send few or no tokens, so names are found in the text (strings and comments skipped) and looked up. |
| Elixir | none | Resolved from the source: modules defined in the workspace, aliases and imports. Structs and typespec types take the type ladder; modules stay grey-teal. |

When a lookup gets no answer, Pylance Python and TypeScript treat the name as external. Elsewhere it is left
unpainted, and the paint retries when most lookups went unanswered, because those servers answer nothing while they
index.

Roles the script paints without a lookup, each in the colour the theme already uses for that role:
- **Constants by name.** TypeScript, Java and the HTML server mark every `const` or `final` binding read-only, and
  C/C++ marks none. An ALL-CAPS name takes the constant colour; other bindings stay plain text.
- **Callable values.** A parameter or variable that holds a function is still a parameter or a variable.
- **Module objects.** Namespace imports and globals such as `process` take the module colour.
- **Words a server reports as types**: `const` in `as const`, Java's `var`, Python's soft keyword `type`.
- **Go import quotes** take the module colour of the path they enclose.

## Decisions
- **Literals are periwinkle.** They were orange, which sat 13° from class-declaration salmon and read as the same
  colour, then azure, which read as link or keyword blue.
- **Decorators are calls**, on the mint ladder. A mauve of their own sat between the two control-flow steps and read
  as a keyword. Declarative metadata (Rust attributes, Java annotations) is meta purple.
- **Attributes are plain text.** Parameters and attributes once shared gold, so `self.name = name` was gold on both
  sides. The dot already marks an attribute; nothing else marks a parameter in a function body.
- **A callable object is a variable.** Servers report anything with a call signature as a function, which paints
  every model, layer and callback as if it were defined here.
- **The unknown is never claimed as yours.** A Python call the server can't resolve shows at the external step. An
  ALL-CAPS name it can't resolve is plain text, not a constant. Rust's `unresolvedReference` is plain text, not an
  error.
- **`const` does not mean constant.** A read-only binding is plain text; periwinkle is for literal data.
- **Structure keywords sit below library names**, and module prefixes are desaturated: in `os.path.join` the member
  is the information.
- **Library and builtin are one external step.** As two they could not be told apart. Each ownership step is about
  ΔE 9 from the next; a step nobody can see is not a step.
- **Markup tags are external.** An HTML or XML element is the platform's, so attribute names and values lead.
- **Preprocessor directives are furniture**, at the `#define` step; a header guard is not a branch.
- **No font weights.** Bold declarations and light library names were built as opt-in settings and withdrawn: how
  they read depends on the font, and colour already did the job.

## Known limits
- No light variant.
- Before the language server has read a file, and wherever none runs, only the grammar's colours show: constants are
  plain text and Python calls sit at the external step.
- Hovers get grammar colours only, and usually so does the old side of a diff: no semantic tokens are sent for them.
- A call on an untyped Python value (`Any`) gets no token, so it shows as external.
- VS Code's Python grammar predates PEP 695: under Pylance, the word `type` in `type X = ...` is coloured like the
  builtin.
- basedpyright differs from Pylance in a few places: `NotImplemented` is plain text, and a library's `__init__`
  called through `super()` is meta purple.
- CUDA's grammar scopes `threadIdx`, `blockIdx` and `blockDim` like `int`, so they take the dim type step.
- In a Ruby path such as `Linkcheck::Parse`, only the first name is looked up; the last keeps the this-file step.
- Vue and Svelte files, and the Pyright forks in Cursor and Windsurf, have not been checked.

What each language server was seen to send, and the audit tools that showed it, are in [AGENTS.md](../AGENTS.md)
and `scripts/audit/`.
