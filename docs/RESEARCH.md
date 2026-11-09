# Research notes (2026-10-11)

Condensed from the research done before v0. The raw reports were in a session scratchpad and are gone; this is what
mattered.

## eppz_Code (github.com/Geri-Borbas/VSCode.Extension.eppz_Code, CC BY-NC 4.0 — ideas only, nothing copied)
- **Hue = category of meaning, not syntax class.** Functions green, types salmon/red, variables yellow, control keywords
  tan, strings cyan, numbers/constants blue/indigo, punctuation and comments blue-grey.
- **Brightness = ownership.** Each hue has a -1/-2 ladder: your code full strength, framework one step dimmer, System two.
- **Declaration brighter than use** (type decl `#d88e79`, use `#b6776b`, builtin `#876560`).
- **Punctuation depth gradient:** operator > punctuation > `()` > `[]` > `{}` > comments (comments ~2:1, too low to read).
- **Regions recoloured as zones:** `using`, `namespace`, attributes each get their own hue across the whole region.
- **No italics/bold** except Markdown and JSON keys. Emphasis from luminance and hue only.
- Weaknesses: no workbench colours, no semantic tokens; most "meaning" came from a custom C# grammar, so for Python it
  gave nothing for decorators, self/cls, docstrings, f-strings, builtins vs user functions.

## VS Code theming facts
- Dark Modern = `colors` only; it includes Dark+ (token colours) which includes Dark VS. Source in the VS Code install:
  `/usr/share/code/resources/app/extensions/theme-defaults/themes/dark_modern.json` (+ `dark_plus.json`, `dark_vs.json`).
- Theme keys: `$schema`, `name`, `type`, `colors`, `tokenColors`, `semanticHighlighting`, `semanticTokenColors`. JSONC ok.
- Semantic selector: `(*|type)(.modifier)*(:language)?`. VS Code scoring: language +10, type match +100 (minus
  supertype depth), each modifier +100; all selector modifiers must be present. No semantic match → the provider's
  `semanticTokenScopes` / built-in type→scope mapping is looked up in `tokenColors`; no match there → TextMate colour stays.
- Testing: F5 Extension Development Host; "Developer: Inspect Editor Tokens and Scopes".

## Other themes — what was worth borrowing
- **Alabaster (tonsky):** highlight definitions, not usages; almost nothing else coloured. → R3.
- **Vesper / monochrome themes:** keywords can nearly vanish and code stays readable. → R2.
- **Nord, Kanagawa, Everforest:** low saturation stays calm over hours. → desaturated keywords, magenta.
- **Tokyo Night, Kanagawa:** parameters get their own colour (nothing else marks them in a body). → v14.
- **One Dark, Night Owl, Ayu, Dracula:** distinct self/cls, decorators, f-string braces, dim docstrings, reset call
  arguments to foreground so call colour doesn't leak.
- **Dark Modern itself:** the anti-pattern — nearly every token at a flat 6–8:1, so nothing leads the eye.
