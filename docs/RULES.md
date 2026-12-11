# Serpentine Dark — rules for a theme built for *reading* code

Premise: most developer time is now spent scanning and reviewing code, not typing it. A theme for reading
optimises for **finding things fast** and **not getting tired**, not for making every token pretty. Every rule
below exists to serve one of three reading tasks:

1. **Orientation** — "where am I, what is defined here?" (scrolling through a file)
2. **Tracing** — "where does this value come from, where does control go?" (reading a function body)
3. **Auditing** — "what is literal data, what is a side effect, what is suspicious?" (review)

## The rules

### R1. Hue says *what kind of thing*; brightness says *how much to look at it*.
Two independent axes. A reader learns ~8 hues once and never re-learns them; brightness then sorts the page
into foreground and background without a legend. Never use a new hue to mean "important" — use brightness.
(From eppz: "colors with meanings", and its -1/-2 ladders.)

### R2. Keywords are furniture. They sit below body text.
`def`, `class`, `import`, `const`, `async`, modifiers, decorators: the reader already knows the grammar.
Target 2.8–3.9:1 on `#1F1F1F`. Only control flow (`return`, `raise`, `if`, `for`, `await`, `yield`) stays at
~5.7:1, because it is the skeleton you follow when tracing. (eppz dims storage to ~3.5; Alabaster and
Vesper go further and do not colour keywords at all.)

### R3. Declarations are the brightest thing on the page. Uses are a step down.
A function or class *name* at its definition is the only token above 10:1 (function 12.1, class 10.3).
Parameter declarations stay below both (8.9): a signature has several of them, and together they must not
outweigh the name. Calls defined in this file are 8.9:1 (level with body text), then down the ownership ladder
(R5). The scrolling eye then lands on definitions for free — the file becomes its own outline. (Alabaster's single
most important rule: "highlight definitions, not usages".)

### R4. Literal data is loud, in one family.
Strings (cyan), numbers and constants (periwinkle), f-string slots and escapes (periwinkle). Hard-coded values are what reviews
hunt for: magic numbers, hidden URLs, feature flags. They must pop from identifiers.

### R5. Names you did not write recede.
Three ownership steps: defined **in this file** (brightest), **in your project** (one step down), **external**
— stdlib, installed packages, builtins — (two steps down). `self`/`cls` are the dimmest of the gold ladder.
Each step must be perceptible (ΔE ≥ 6 between neighbours); a step nobody can see is not a step.
TextMate alone can't do any of this. Pylance's `library` modifier means only "declared in another file" (your
modules included) and `builtin` marks builtins, so the theme's semantic rules give this-file vs external; the
bundled `extension.js` asks where each `library` name is defined and paints workspace definitions with the
project step (`serpentineDark.ownership.*` colours), only while Serpentine Dark is the active theme.

### R6. Type annotations are a whisper.
`: str`, `-> int`, `dict[str, int]` sit at 3.9–5.6:1. They are documentation for the type checker; a human
tracing a value rarely needs them, and they roughly double the token count of a signature.

### R7. Punctuation fades with depth; brackets never carry hue.
Operators > separators > `( )` > `[ ]` > `{ }`. Nested calls get quieter as they nest, so the outermost
expression is the one you parse first. Bracket-pair colours are kept but desaturated — rainbow brackets add
hues with no meaning, which violates R1.

### R8. Comments are readable, never neon. Docstrings are a different colour from comments.
4.6:1 for comments (eppz's 2:1 is too low for reading prose), docstrings at 5.5:1 in a dim cyan so a
scroll distinguishes "explanation of this function" from "note to self". `TODO`/`FIXME` take the control-flow
hue — they are a branch the author did not finish.

### R9. No font styles in code.
No italics or bold. Italic monospaced glyphs are narrower and harder to scan; bold changes line rhythm.
Markdown prose is the only exception. (eppz has zero italics; Kanagawa/Rosé Pine lean on italics and
people turn them off.)

### R10. One hue per family, a ladder inside it. Never two hues for one meaning, never one hue for two.
A step on a ladder may change *importance*, never *meaning*. Every collision fixed in v9–v14 (constants vs class names,
decorators vs control flow, parameters vs attributes) was a second meaning parked on a dimmer step of an existing hue.
Before adding a colour, name the *meaning* it encodes. If a family already exists for that meaning, use a step
of that ladder. Cap: 9 families. The inventory script (`python3 -I scripts/inventory.py`) prints every
foreground, its contrast, and which roles share it — run it before and after any change.

### R11. Chrome is Dark Modern and stays out of the way.
The editor is the page. Sidebar, tabs, status bar use the stock `#181818`/`#1F1F1F`/`#2B2B2B`. Accent
`#0078D4` only for focus and selection. No coloured status bar, no glowing tabs.

### R12. Every change is screenshot-tested against the same lines before/after — and checked against real tokens.
Don't reason about what Pylance or an extension *should* emit. `scripts/audit/` dumps the actual semantic tokens and
resolves each one with VS Code's selector scoring; unknown scopes get probed with temporary loud colours. Assumptions
made from docs were wrong three times (decorator is a modifier; `library` exists; `defaultLibrary` is never sent).
Also check what installed extensions inject: grammars (pgsql) and decorations (shebang) change what you see.
`scripts/shot.sh <label>` renders the real editor with Pylance in a headless display. Judge the ladder on a
real screen, not from hex values — perceived brightness of saturated hues (magenta, cyan) runs higher than
WCAG contrast suggests.

## What we borrowed, and from whom
- **eppz_Code** — meaning-hue, ownership-brightness ladders, punctuation depth fade, no italics.
- **Alabaster (tonsky)** — the "almost nothing is highlighted; definitions, strings, comments are" stance.
  We kept more hues than Alabaster but adopted its hierarchy: definitions > literals > everything else.
- **Vesper / Min / monochrome themes** — proof that keywords can be invisible and code stays readable;
  informs R2.
- **Nord, Kanagawa, Everforest** — low-saturation palettes that stay calm over hours; informs the
  desaturation of magenta and blue in v5/v6.
- **Dark Modern** — chrome. Also the anti-pattern we are correcting: a flat 6–8:1 for nearly every token.
- **One Dark / Tokyo Night** — the practical Python tricks: separate `self`, decorators, f-string slots.

## How to evolve it
1. State the reading problem ("I can't find where X is defined", "the imports block is shouting").
2. Find the family and ladder step involved. Move brightness first; change hue only if R10 says the meaning
   has no family yet.
3. Run inventory, build, screenshot the same lines, compare to the previous release (`git diff vN -- src/`).
4. Say what readers will notice in `CHANGELOG.md`, and update `DESIGN.md` where the design itself changed.
