# Serpentine — design spec

Paths under `screenshots/` are local captures made with `scripts/shot.sh` and `scripts/compare.sh`; they are not in
the repository. Re-capture with the same script and lines to see one.

A dark theme written from scratch, Python-first. Background/chrome = VS Code **Dark Modern**.
Syntax philosophy borrowed (as ideas only; no palette or files copied) from eppz_Code (CC BY-NC 4.0):

1. **Hue = meaning**, not syntax class (function = green, type = salmon, string = cyan, ...).
2. **Brightness = ownership.** Your code is brightest; library/stdlib is one step dimmer;
   builtins two steps dimmer. In Python this needs semantic tokens (`library`, `builtin`)
   because TextMate alone can't tell user from library code.
3. **Declaration brighter than use** (`def foo` / `class Foo` names brighter than calls / references).
4. **Punctuation fades with nesting depth**: operator > punctuation > ( ) > [ ] > { }.
5. **No font-style noise.** Emphasis via luminance/hue only: no italics or bold in code.
   Exceptions: markdown bold/italic/underline/strikethrough, and markup headings.
6. **Quiet comments but readable** (eppz's 2:1 is too low — keep >= 3.6:1).
7. TextMate colors and semantic colors must agree, so tokens don't flicker when Pylance loads.

## Chrome (Dark Modern)
editor bg `#1F1F1F`, fg `#CCCCCC`; sidebar/activitybar/titlebar/statusbar/panel/tab-strip `#181818`;
borders `#2B2B2B`; accent `#0078D4`; input `#313131` border `#3C3C3C`; line numbers `#6E7681`.
Original values: `/usr/share/code/resources/app/extensions/theme-defaults/themes/dark_modern.json`;
research notes in RESEARCH.md.

## Palette (v4) — one hue per meaning, brightness = ownership/importance
| Family | Meaning | Ladder (bright → dim) |
|---|---|---|
| mint | callables | decl `#8BF0C6` · call defined in this file, its decorators `#71D1A8` · call from your project, other file `#61B18F` (extension.js) · external: stdlib, packages, builtins, their decorators, calls Pylance can't resolve `#4D9376` |
| salmon | types | decl `#FFBDAA` · use/annotation, this file `#E1A691` · your project, other file `#BB8E7F` (extension.js) · external (`Optional`, `ABC`, `int`) and `None` in hints `#9E7064` |
| gold | parameters | decl `#D3BE67` · use in body & keyword-argument names `#AFA46A` · self/cls `#8F8A66` · (keys in markup/config languages: HTML/JSX attributes, CSS properties, JS object keys, YAML/TOML/ini `#C9BC80`) |
| cyan | strings | string `#5CC6DB` · docstring `#5E9EAD` (escapes/f-string slots are literal periwinkle) |
| periwinkle | literals & string machinery | number, f-string `{}`, escapes, string prefixes `f b r rb`, regex `\d \w` and group names `#9AA5E6` · True/None/UPPER_CASE/enum `#8792D8` · css unit `#7A84C4` |
| magenta | control flow | if/for/return/raise/await/match `#C681B4` · and/or/not/in/is `#9E6A8A` · TODO tags |
| slate | structure keywords | def/class/lambda/async, preprocessor directives (`#define`, `#if`, `#pragma`) `#747A87` · import/from/modifiers `#6A707C` (near-grey; module names are grey-teal `#839B9D`, not slate) |
| purple | meta | dunder, type params, generics, macros, Rust attributes, Java annotations, what a `#pragma` asks `#9D86C4` |
| grey | plumbing | fg `#B9B9B3` · operator `#949490` · punctuation `#8E8F90` · ( ) `#808286` · [ ] `#75787E` · { } `#707379` · comment (warm) `#8B8781` |
Markdown headings: mint ladder h1→h6. JSON keys: gold alternating by depth. Invalid `#F85149`.

## Build layout
Sources in `src/` (JSONC allowed), merged by `scripts/build.js` into `themes/serpentine-dark-color-theme.json`:
- `src/workbench.json`      -> `colors` (object)
- `src/python.json`         -> array of tokenColors rules + `semanticTokenColors` in object form `{ "tokenColors": [...], "semanticTokenColors": {...} }`
- `src/languages.json`      -> `{ "tokenColors": [...], "semanticTokenColors": {...} }` for non-Python languages
- `src/base.json`           -> generic cross-language rules (comments, strings, keywords, ...) `{ "tokenColors": [...], "semanticTokenColors": {...} }`
Order in the output: base, languages, python (later rules win on equal specificity).

## Verified in a live VS Code + Pylance window (v3)
- Pylance emits the `declaration` modifier on **parameters** (incl. `self`) and on enum members / constants at their
  definition, but NOT on function or class names. So: `parameter.declaration` is bright (`#EBD47A`), plain
  `parameter` (uses inside the body) is dimmer (`#B5A86A`). `self`/`cls` stay dim in both.
- No "library" modifier exists; the user/library/builtin ladder is really user vs `defaultLibrary`/builtin.
  The speculative `*.library` rules were removed.
- Logical keywords (`and or not in is`) are `#9E6A8A`: same magenta family as control flow (`#C681B4`) but dimmer.
- Capture workflow: `scripts/shot.sh <label> [file]` (nested Xephyr display; never captures the real desktop).

## v5–v7 (reading-first revision; see RULES.md)
- v5/v6: furniture muted — def/class `#8690A6` 3.5:1, import/modifiers `#7C87A0` 2.8:1, decorators `#6A92B3` 3.9:1,
  control flow desaturated `#C681B4` 5.7:1, logical `#9E6A8A` 3.8:1.
- v7: foreground `#B9B9B3` 8.3:1 (was 9.8 — body text no longer outshone calls and strings); call `#64BE98` 7.2:1;
  operators `#949490`; bracket-pair colours are a grey ladder (R7); word-highlight boxes faint; inlay hints are
  whisper-grey with no background (R6); shell shebang is a comment, not invalid.

## v8
- Keyword-argument names at call sites (`total=False`, `key=key`) drop to the param-use gold step `#AFA46A`.
- Furniture raised to WCAG AA text contrast but kept desaturated: def/class `#8690A6` 4.6:1, import/modifiers
  `#7C87A0` 4.6:1, decorators `#6A92B3` 4.5:1. Desaturation, not darkness, is what keeps them receding.
- Terminal: `ansiBrightBlue` was dimmer than `ansiBlue` (3.9 vs 4.8) — now `#7FA2F2`; `ansiBlack` `#2A2A2A` so
  black-on-background text is not invisible. Swatch in screenshots/history/v8/v8-terminal-ansi.png.
- Unused symbols: Pylance tags unaccessed variables *and* parameters "unnecessary" (theme dims via
  `editorUnnecessaryCode.opacity` = 50%); only variables additionally get the `reportUnusedVariable` hint dots.
  Parameters never get the dots. Intentional on Pylance's side; the theme only controls the fade.

## v9
- Literals moved from orange to azure (eppz's blue family): class-declaration salmon and constant orange were 13° apart and read as one colour. Regex body = string cyan, metacharacters = literal azure (was a gold that matched attributes).
- v9b: comments warm grey `#8B8781` (were identical to import keywords); decorators join the purple meta family `#8C7BAE`; escapes = literal azure like f-string braces; docstrings = dim saturated cyan `#5E9EAD` (a string), namespaces keep the desaturated teal; def/class desaturated `#8690A6`.

## v10
- Literals: azure → periwinkle (chosen from screenshots/comparisons/literals-compare.png, variant B). Azure read as link/keyword blue.
- Regex: metacharacters (groups, sets, quantifiers, anchors, alternation, flags) are grey plumbing `#949490`; set contents and
  literal characters stay string cyan; only escape classes (`\d \w \b`) and group names take the literal accent.
  Same treatment in the generic rules, so JS/TS regex matches Python.
- String prefixes (`f`, `b`, `r`, `rb`, `u`, scope `storage.type.string.python`) were pinned to string cyan inside the
  Strings rule; now the literal accent, same family as escapes and f-string braces. Docstring prefixes keep the docstring colour.
- (Superseded in v11: that pair was never visible, see below.)

## v11
- Decorators were only half-themed: Pylance sends `decorator` as a *modifier* on the decorated symbol's own type
  (`function.decorator`, `class.defaultLibrary.decorator` for `property` etc.), never as a token type. Our `decorator`
  type rule never fired, so `@` was TextMate purple and the name fell back to function green. Verified with a probe
  (temporary loud colours on `*.decorator` vs `decorator`) on a decorators-only file.
- Fix: `*.decorator:python` plus explicit `{function,method,class,namespace}{,.defaultLibrary,.builtin,.defaultLibrary.builtin}.decorator:python`
  so no library rule outranks it. Whole decorator is one colour, `#A07EB4` (mauve, 4.8:1), nudged from `#8C7BAE` to
  separate it from periwinkle constants now that `@dataclass(frozen=True)` really shows both.

## v12
- Decorators are calls, so they live on the callable ladder (R1, R5): `@retry`/`@dataclass`/`@wraps` call mint `#64BE98`,
  builtin decorators (`@property`, `@classmethod`, `@staticmethod`, sent by Pylance as `class.defaultLibrary.decorator`)
  builtin green `#4D9376`, the module part of `@functools.cache` keeps namespace teal. `@` is punctuation grey.
- Mauve `#A07EB4` (v11) removed: it sat 38° from control-flow magenta at the same saturation and between its two brightness
  steps, i.e. it read as a control-flow keyword. Declarative metadata (Rust attributes, Java annotations) uses the meta purple.
- (Corrected in v13: Pylance does separate them, via `library`.)
- Screenshot pipeline verified as 24-bit (solid #1F1F1F / #181818 sample exactly); glyph pixels are antialiased blends.

## v13 — Python audit against Pylance's real tokens (scripts/audit/)
Captured every token Pylance emits for samples/coverage.py + sample.py and resolved each type+modifier combo with VS Code's
selector scoring. Findings: Pylance sends `builtin` and `library`, never `defaultLibrary` (all Python `*.defaultLibrary` rules
were dead, and the v3 removal of `*.library` was wrong). Fixed:
- library tier: `class/enum/type.library` `#A97868`, `function/method.library` and library decorators `#4F9A7B`.
- `variable.classMember` (`self.x`, class fields) = attribute gold, matching `@property` attributes.
- `variable.builtin` (`__name__`, `__file__`) and `magicFunction.builtin` (`super().__init__()`) = meta purple;
  `NotImplemented` = constant.
- `builtinConstant.typeHint` (`-> None`, `| None`) = builtin-type brown (R6); value `None` stays periwinkle.
- `variable.readonly.typeHint` (old-style `T = TypeVar`) = type-parameter purple, like PEP 695 params.
- `variable.callable` (named lambdas) = call mint; their declaration = declaration mint.
- MagicPython predates PEP 695 and flags `->` after `def f[T](...)` as `invalid.illegal.annotation` (was red) = operator grey.
Known limits (grammar, not theme): `type` in `type X = ...` is scoped like the builtin `type` (brown); PEP 695 function
parameters are scoped as call arguments until Pylance loads. Declared-but-never-emitted: parenthesis/bracket/colon tokens.

## v14
- Parameters and attributes no longer share the gold family: a ladder step changed meaning (`self.name = name` was gold on
  both sides). Parameters keep gold because nothing else marks them in a function body; attributes are already marked by
  the dot, so member access is plain foreground: `variable.classMember(.declaration)`, `property`, `property.declaration`
  (the `def` under `@property`, so properties read as data members, not methods), `property.decorator` (`@name.setter`),
  TextMate `meta.attribute.python`, and generic `variable.other.property` / TS `property` semantic tokens.
- Object-literal keys split out of the member-access rule and stay key gold. JS/TS parameter fallback aligned to `#EBD47A`.

## v15 — cross-language sweep after v9–v14
- TOML: Even Better TOML's `tomlArrayKey` semantic token (keys holding arrays: `authors`, `dependencies`) was declaration
  salmon; now key gold like every other key. `tomlTableKey` (`[tool.ruff]`) keeps declaration salmon.
- SQL: keywords were all control-flow magenta. Now DML verbs (`SELECT/INSERT/UPDATE/DELETE`) keep magenta, DDL/constraint
  words are slate furniture (R2), logical `AND/OR/NOT` use the shared dim-magenta logical step. The pgsql extension injects
  `keyword.other.pgsql` over ~all Postgres words (incl. non-reserved `id`, `views`), now folded into the furniture rule.
- Remaining SQL quirks are grammar-level: object names after CREATE are scoped as functions (mint).

## v16 — furniture below library names; module prefixes recede
Reading problem: `def`/`class` (5.1:1) were brighter than imported functions (4.9) and classes (4.4), so furniture
competed with names you did not write; and Pylance marks names imported from sibling modules `library` too, so in a
multi-file project most calls sit on that tier. Module names (7.3) were the loudest token in qualified calls:
`asyncio` outshone `gather`, `os.path` outshone `join`.
- def/class/var/let/const `#8690A6` 5.1 → `#747A87` 3.8; import/from/modifiers `#7C87A0` 4.6 → `#6A707C` 3.3. Both
  half-desaturated toward grey. Back inside R2's 2.8–3.9 target (v8 had lifted them to WCAG AA); now they sit at the
  bracket/brace steps — words that frame code, like brackets.
- Modules/namespaces `#8FB3B6` 7.3 → `#839B9D` 5.6: a prefix is context, the member is the information. Dimmed by
  desaturating, not darkening: the same-saturation `#719EA2` landed on the docstring step (`#5E9EAD` 5.5, 6° away) and
  rendered as one colour. Applied in every language that shares these steps (TS/JS keywords, Rust/Go/Java/C++ namespaces).
- Chosen from screenshots/comparisons/furniture-compare.png (current/A/A+/B/C) and screenshots/comparisons/module-compare.png (A vs A+ vs A+ grey).
- Not a theme issue, found on the way: Better Comments paints a line starting with `*` green (its "important" tag).

## v17 — ownership in three steps; declarations reordered
Reading problem (evaluation of v16 against real Pylance tokens from a multi-file project):
- Pylance's `library` means "declared in another file", not "not yours": in a 791-line file of the user's project, 46+
  calls into their own modules sat on the same dim step as `os.path.join`, and only 32 same-file calls were bright.
- The library and builtin steps were invisible (ΔE 3.0 functions, 4.2 types).
- Parameter declarations (L 85) nearly matched function names (L 88) and outshone class names (L 76 = body text);
  with ~4 parameters per signature, the gold outweighed the name.
Changes:
- Ownership is three perceptible steps: this file (theme, unchanged) · your project (`#57A886` / `#B08375`) · external
  (library merged into builtin: `#4D9376` / `#9E7064`). Steps are ΔE ≈ 8 (calls) and 6–7 (types).
- The project step needs to know where a name is defined, which no token says. The package now bundles `extension.js`
  (activates on Python): for each `library` token it runs a definition lookup; a definition inside a workspace folder
  and outside `.venv`/`site-packages`/`node_modules`/typeshed is "project" and gets a decoration in the theme colours
  `serpentine.ownership.projectCall`/`projectType`. It paints only while Serpentine is the active theme (incl.
  auto-detect) and `serpentine.ownership.enabled` is on. Lookups are cached by line text, so edits re-check only changed
  lines. Measured: 178 names in 2.4 s on first open (96 project, 82 external, all correct by inspection). Until it
  finishes, project names show at the external step. A per-language table makes TS the next candidate: TS sends no
  ownership at all (local and imported calls are both plain `function`).
- Parameter declarations `#EBD47A` → `#D3BE67` (L 77; still above uses at L 67, ΔE 14 from key gold); class
  declarations `#FFA68B` → `#FFBDAA` (10.3:1, L 84). Order is now function name > class name > parameters > body.
- RULES.md R3/R4/R5/R8 corrected (they still said calls ~6:1, orange literals, `defaultLibrary`, 5.2:1 docstrings).
- Evidence: screenshots/comparisons/ownership-lines.png, ownership-compare.png, v17-proposal-lines.png; v17-plan-probe.png.

## v17.1 — plain-assignment type aliases
Reading problem (user report): `ExtractResponse = ExtractResponseSuccess | ExtractResponseError`, imported from another
package, was foreground at the import and this-file brown in annotations. Pylance treats plain-assignment aliases as
variables: `variable` at the import, `variable.typeHint` in hints, `variable.declaration` at the definition, and never
`library`, so neither the theme nor the v17 script saw an owner. (`type X = ...` and `X: TypeAlias = ...` arrive as
`class.library` and were already right.)
- `extension.js`: a name used as `variable.typeHint` anywhere in the file, or declared as `Name = <only types>` (first
  line of the assignment holds only type names, `|`, `[`, `.`, `,`), is an alias; every occurrence gets the type ladder
  by definition lookup: this file `localType` `#C08A77`, project `projectType` `#B08375`, external `externalType`
  `#9E7064`; the declaration gets `typeDeclaration` `#FFBDAA`. `result = None` / `count = 3` are not aliases (an alias
  must name at least one type).
- Verified on the user's `transport/job.py` (imports, annotations, two multi-line `Annotated[...]` aliases) and
  `response/extract.py` (the declaration). Limit: an imported alias used only at runtime, never in a hint, stays
  foreground — nothing marks it as a type.


## v17.2 — unresolved ALL-CAPS names stop posing as constants
Reading problem (user report): in a function-local `from vllm import LLM, SamplingParams`, `LLM` was periwinkle while
the other classes were foreground, and hover said `Any`. Cause, from a token dump: Pylance sends **no** semantic token
for a name it can't resolve (here vllm wasn't installed in the selected interpreter), so the TextMate grammar shows
through, and MagicPython scopes any ALL-CAPS name `constant.other.caps`. The same gap explains `import x as y` with an
unresolved `x`: `x` gets no token (foreground) while `y` still gets `module`. Resolved imports, module-level or
function-local, aliased or not, are consistent (`module` / `class.library` on both names).
- `constant.other.caps.python` → default text `#B9B9B3` (its own rule, out of the Constants list). Real constants still
  get periwinkle from Pylance (`variable.readonly`); every unresolved name now looks the same. Cost: ALL-CAPS constants
  are foreground until Pylance loads, or wherever it isn't running.

## v17.3 — opt-in font weights
Reading problem: the project vs external step is the tightest on the ownership ladder (types especially), and colour is
the only channel. Weight is a second one that doesn't spend hue, but R9 bans it in the theme, and rightly: how it reads
depends on the font (DM Mono Dev has Light/Regular/Medium and no Bold; its Medium is barely distinguishable from
Regular at 15px, while its Light reads clearly).
- Two settings, both empty (off) by default: `serpentine.fontWeight.external` (stdlib/package names from the ownership
  lookup, plus `builtin` functions/classes) and `serpentine.fontWeight.declarations` (`declaration` on
  function/method/class/enum/type, plus plain-assignment alias definitions). Values are CSS weights; no suggested
  values ship. Painted by extension.js as decorations, only while Serpentine is active; repaint live on change.
- External needs `serpentine.ownership.enabled` (it reuses the lookups); declarations work without it.
- R9 amended: weight only as an opt-in that backs up an existing brightness step.
- Verified (isolated profile, probe project): defaults pixel-identical to v17.2; with `300`/`500` the right names change
  (external: `Path dict str float defaultdict Iterable int len print dumps`; declarations: `Report collect flagged save`;
  project `Ledger Item parse_sku` untouched). Font survey and weight sheets: screenshots/comparisons/fonts/.

## v17.4 — weights withdrawn; your code one notch brighter
- **v17.3 withdrawn.** The weights worked mechanically but solved no observed reading problem: colour already makes
  external names recede, and declarations were never hard to find. Keeping them meant three settings, an R9 exception,
  font-dependent promises (synthesized bold) and a known gap (Pylance sends no semantic token for dunder definition
  names, so `def __init__` never got the declaration weight). `extension.js`, settings, R9 and README are back to v17.2.
  If weight ever returns: an opt-in external weight only, and declarations from the document-symbol outline, not tokens.
- **Reading problem (user):** your names and external names sit very close. Measured OKLCH L: project→external was
  ~0.06 on both ladders. External can't go darker: `def`/`class` keywords are L 0.579 and v16 keeps furniture below
  library names (a −0.03 external lands salmon at 0.559). Greying external (less chroma) pushed salmon toward the warm
  comment grey (R10 risk). So your steps move up instead:
  - mint project call `#57A886` → `#61B18F` (L 0.670 → 0.699; gap to external 0.06 → 0.09; to this file 0.065 → 0.036)
  - salmon this-file use `#C08A77` → `#CB9581` and project `#B08375` → `#BB8E7F` (+0.035 each; gap to external
    0.06 → 0.10; this-file↔project unchanged at 0.031; declaration still 0.138 above)
  - The salmon this-file step is shared by CSS element selectors, JSX native tags, SQL tables, Java reference types and
    Markdown code, which lift with it. Contrast 6.4:1 / 5.7:1 / 6.4:1; no new colour shared with another role.
- Evidence: screenshots/comparisons/ownership-colours-v17.4.png, ownership-colours-v17.4-zoom.png (option 2 of 4).

## v17.5 — callable objects are variables; unknown calls are external
Reading problem (user, on the Dark Modern comparison shot of a PyTorch training loop): `model` was call mint, and
`x.to(...)` was this-file mint while `opt.step()` beside it was external. Probe (tokens + hovers every 10 s, settled by
10 s, unchanged at 90 s; Pylance was fully loaded):
- Pylance adds `callable` to any variable whose type defines `__call__`, not just named lambdas: `model: Classifier`
  (an `nn.Module`) is `variable.callable` at every use, including `return model`. In ML code that is every model, layer,
  loss module and tokenizer, painted as a function defined in this file.
- `x` from iterating a `DataLoader` is `Any`, and Pylance sends **no** token for `.to` on an `Any` receiver, so the
  TextMate `meta.function-call.generic.python` rule showed through at the this-file step: an unknown owner was claimed
  as the brightest one.
Changes:
- `variable.callable` / `variable.callable.declaration` `#64BE98` / `#8BF0C6` → foreground `#B9B9B3` (same as
  `variable` / `variable.declaration`). A callable object is still a variable. Cost: named lambdas (`key = lambda ...`)
  lose mint; telling them apart would need extension.js. Readonly forms keep periwinkle.
- Python TextMate call fallback `#64BE98` → external `#4D9376`. Anything Pylance resolves still gets its own token on
  top, so only unknown calls change: methods on `Any`, names it can't resolve. Cost: calls are uniformly external until
  Pylance loads, or where it isn't running (the v17.2 trade for ALL-CAPS names).
- Audit: `variable.callable(.declaration)` → `#B9B9B3`; `variable.callable.declaration.readonly` still `#8792D8`.
  Calls with no Pylance token: sample.py none; coverage.py `read`, `agen`, `open_conn` (undefined) and `s.area()`
  (untyped `s`): all genuinely unknown. No new colour; contrast unchanged.
- `scripts/inventory.py` reads JSONC (same stripping as build.js); it had crashed since v17.2.
- Evidence: screenshots/history/v17/v17.5-callables.png (lines 26–41, v17.4 above, v17.5 below), compare-dark-modern.png
  (`scripts/compare.sh`, showcase in samples/showcase/).

## v17.6 — an override you wrote is yours
Reading problem (found while answering "how is `instance.method()` coloured when I wrote the method?"): `clf.forward(x)`,
with `forward` defined in the project's `model.py`, painted external. Probe of `vscode.executeDefinitionProvider`: for a
method that overrides a library one, Pylance returns **every** definition, base first — torch's `nn.Module.forward`,
then yours — and extension.js read only the first. Methods that override nothing return one location, so the v17
audit (96 project names) never hit it. In ML code overrides are the common case (`forward`, `training_step`, ...).
- `ownerOf` classifies every location and takes the nearest owner (this file > project > external).
- Unchanged (verified): a this-file override (`head.forward`) arrives as plain `method` (no `library`), so it was
  already this-file mint; `x.sum()` returns three overloads, all external; an untyped receiver (`anything.run()`) gets
  no token and stays external per v17.5 — annotate it to get the ladder back.
- Verified by the stats hook and pixel samples: `clf.forward` → `#61B18F`, `local.run` → `#64BE98`,
  `x.sum` / `anything.run` → `#4D9376`. compare-dark-modern.png regenerates pixel-identical.
- Evidence: screenshots/history/v17/v17.6-overrides.png (probe file lines 14–28).

## v17.7 — ownership script: no duplicate work, a cache that stays bounded and current
No colour change; extension.js only. Reading problem: none visible yet — a performance review found work the script
repeated or kept, and two bugs. Measured on a 2,105-line real file: first paint 267 lookups ≈ 1.2 s; repaint after an
edit 20–30 ms (token fetch + decode); lookups p50 24 ms, p90 59 ms.
- **Retry loops stacked.** A new edit or tab switch cancelled the pending timer but not a running retry loop, so while
  Pylance started each one added a loop polling once a second. Paints now take a per-document generation; an older
  paint or loop sees a newer one and stops (also stops issuing lookups mid-paint).
- **Split view painted one side.** Scheduling was keyed by document but painted one editor, so two editors on a file
  cancelled each other. Paints are now per document and applied to every visible editor showing it.
- **Tab switches refetched tokens.** The last ranges are kept per document version and reapplied when an unchanged
  document's tab comes back.
- **Cache grew forever and never went stale.** Entries are now per document, pruned to the latest paint's lines,
  dropped on close. Each remembers the files its definitions are in; a file watcher (`**/*.py`, outside installed
  paths, 1 s debounce) drops entries pointing at a changed/created/deleted file and repaints, so moving a definition
  between files (a save, a git checkout) updates call sites whose lines didn't change.
- Verified: `scripts/ownership-harness.js` (fake vscode + clock) v17.6 → v17.7: token requests in 5 s after 5 edits
  during startup 25 → 5; split editors painted 1 → 2; unchanged tab back 1 → 0 requests; cache after 20 edits of one
  line 22 → 2 entries; after close 2 → 0; definition moved b.py → a.py then saved: stale project colour → relooked up;
  `.venv` change → no relookups (both). Real editor: stats-hook verdicts identical on 4 files / 348 names
  (showcase train.py, methods.py; a real project's handler.py and 2,105-line ae_pipeline.py). First paint unchanged
  (918–2,624 ms across runs of both versions; not targeted here).
- Not done yet (needs its own measurement): skipping lookups for members of external modules (`torch.zeros`): 193 of
  the 267 lookups above; also one lookup per distinct bare name.

## v17.8 — ownership script: saves cost nothing, definitions update live, undo stays cached
No colour change; extension.js only. Reading problem (user): v17.7's trade-offs — every save (autosave!) repainted,
and cleared the tab-switch reuse for other files; undo re-ran lookups; a moved definition updated only on save.
Real-editor scenario (2k-line project, edit + save ×10) also found a cost in every version since v17.6: VS Code fires
a change event with **no content** when a save flips the dirty flag, and each repainted.
- Edit events without content changes are ignored. The file watcher ignores files open in VS Code (their changes
  arrive as edits; a save changes no text): it only handles files changed on disk while closed (git), change/delete.
- Definitions are tracked by **outline**: after an edit, `executeDocumentSymbolProvider` (2–5 ms on 2k lines, 543
  symbols) gives the module-level names and class members with kinds — not function locals, so typing in a body is
  no change. A paint checks its own document; a hidden edited document gets the check alone. Only when the outline
  changed are lookups pointing into that document dropped, and only the visible documents that used them repaint.
  Pylance reads unsaved buffers, so this happens while typing. The first outline is a baseline when taken by a paint
  (just opening a file invalidates nothing); for a hidden file edited before it was ever seen it counts as a change.
- The lookup cache is one LRU map per document, capped at the latest paint's names + 1,000, so undoing to an earlier
  line is still a hit; dropped on close.
- Stats hook: `<file>.requests` counts every language-server request as it happens; `paints` keeps paint times.
- Measured, real editor, same scenario (handler.py; v17.7 instrumented identically):
  - edit + save ×10: v17.7 30 token fetches → v17.8 10 (+10 outline checks), 0 lookups both
  - tab back to an unchanged file after another was shown: 0 requests (an early v17.8 draft did 3 lookups: opening
    the other file counted its first outline as a change)
  - 5 body edits in a hidden imported file: 5 outline checks, 0 lookups, 0 repaints
  - repaint after an edit: median 19 ms, max 45 ms (v17.7 ~15 ms: the outline check)
  - deleting `forward` from hidden, unsaved model.py: methods.py repainted 0.6 s later (0.5 s debounce),
    `clf.forward` no longer project (Pylance now sends torch's `forward` attribute, `variable.callable.classMember`)
  - verdicts identical to v17.6 on the 4 files / 348 names; first paint unchanged (808–2,418 ms)
- Harness (v17.6 / v17.7 / v17.8): dirty-flag events 10 / 10 / 0 token requests; saves 0 / 10 / 0; undo to an
  earlier line 0 / 1 / 0 lookups; cache after 1,500 edits 1,502 / 2 / 1,002; unsaved deletion in a hidden file
  updates: no / no / yes. Earlier v17.7 fixes hold.
- Left: first paint ≈ 2 s on a big file (lookups for external-module members; see open items).

## v17.9 — fewer lookups: external modules' members, shared names
No colour change intended; extension.js only. Reading problem: first paint on a big file (2k lines: 267 lookups,
72% of them members of 10 external modules like `torch.zeros`).
- **Module members:** a member whose receiver is a chain of module tokens (`torch.nn.functional.relu`, `os.path.join`,
  `F.relu`) resolves the module once; an external module's members are external with no lookup. A project module's
  members are still looked up (it may re-export a library name: `data.Dataset` stays external), once per module and
  member.
- **Bare names** the import statements bind one way (`from data import collate`) are looked up once per file, not per
  occurrence. Bindings are parsed from the imports (`import a.b as c` → c: a.b, parenthesised and `\` continuations);
  a name two statements bind differently (a local import shadowing a module-level one) keeps per-occurrence lookups.
  The binding is part of the cache key, so editing an import is a new key. Names inside import statements are never
  shared: in `from m import x as y`, x is m's name, not this file's (the first corpus run caught exactly that: 10
  names in requests, `from .exceptions import SSLError as RequestsSSLError` vs this file's urllib3 `SSLError`).
- `paint` stops if the document changed while its tokens were in flight (they no longer fit the text).
- Measured (new `scripts/audit/ownership/`: walker + corpus.sh + compare.py): corpus of 83 files / 10,900 names —
  showcase incl. new `cases.py` edge cases, a real project, click, requests, 40 huggingface_hub files, the packages
  opened as your project so sibling modules are project names:
  - paint differences vs v17.8: 1 of 10,900, an improvement: `t.cast("Context", ...)` in click — a definition lookup
    inside a string finds nothing, so v17.8 fell back to external; the shared lookup of `Context` gives project.
  - definition lookups 8,636 → 4,720 (−45%); first-paint totals per workspace −10% to −43% (requests 2.8 → 1.6 s,
    huggingface_hub 10.2 → 7.7 s)
  - 2k-line ae_pipeline.py opened second (Pylance warm): first paint 1.12–1.17 s → 0.80–0.82 s, lookups for the two
    files 294 → 107; the rest is Pylance analysing the newly opened file
  - editing session unchanged from v17.8 (10 edit+saves: 10 token fetches, 0 lookups; tab back free; hidden body
    edits: one outline each); harness passes

## v17.10 — this file vs your project: a step you can see
Reading problem (user): in daily use, a name defined in this file and one from another project file look the same.
Measured: they were ΔE 3.7 (mint) and 3.3 (salmon) apart, under R5's ΔE ≥ 6; every other ownership step is 9–15.
v17.4 caused it by lifting the project step away from external toward this file. External can't go darker (keywords
sit just below it) and a greyer project step drifts into module teal / comment grey, so the room is above.
- Option B of 3 (A: this file L 0.776; C: same L, more chroma — salmon turned orange): this-file step to the middle of
  declaration↔project, an even ladder of ≈ ΔE 9 per step.
  - mint this-file call / decorator `#64BE98` → `#71D1A8` (L 0.735 → 0.790, 7.3 → 8.9:1)
  - salmon this-file type `#CB9581` → `#E1A691` (L 0.717 → 0.775, 6.4 → 7.9:1), incl. `serpentine.ownership.localType`
  - steps (decl → this file → project → external): mint 9.2 / 9.2 / 9.1, salmon 7.9 / 9.1 / 9.7
- Cost: this-file calls (8.9:1) now sit level with body text (8.4:1); R3 updated. Declarations are still the only
  tokens above 10:1. Shared roles lift with the step (decorators; CSS element selectors, JSX native tags, SQL tables,
  Java reference types, Markdown code). No new colour shared with another role.
- Every other ladder checked: the gold parameter ladder is 9.3 / 9.0. Under ΔE 6 but not ownership: punctuation depth
  (R7, meant to be quiet), slate `def` vs `import` 3.5, periwinkle number → constant 5.9 → css unit 4.8, Markdown
  headings ~5.5 per level. Across families: parameter declaration `#D3BE67` vs JS object keys `#C9BC80` 3.2 (open item 3).
- Evidence: screenshots/comparisons/ownership-step-v17.10-options.png (current, A, B, C), v17.10-ownership.png.

## v18 — languages beyond Python; class hovers
Two reading problems (user): Python hovers showed a class's contents in type salmon, and the non-Python languages had
never been checked against real tokens (their rules were written from grammar docs; no samples existed for most).

**Hovers.** VS Code colours hover code blocks with TextMate only (no semantic tokens). Pylance renders a class hover as
`class Config(name: str, lr: float = 0.1)`; MagicPython reads the parentheses as a base-class list, so every
constructor parameter was `entity.other.inherited-class.python` (salmon `#E1A691`) and a type before `=` was
`variable.parameter.class.python` (keyword-argument gold). `nn.Module` hovers as `class Module(*args: Any, ...)`.
Pylance sends its own token for every real base class (`class.library`/`class.builtin`/`class`) and for
`metaclass=`/`total=` (`parameter.keywordArgument`), verified on coverage.py/sample.py, so both TextMate scopes now fall
back to foreground: class hovers read like function hovers (names neutral, builtin types brown). Cost: base classes are
foreground until Pylance loads (the v17.2/v17.5 trade). `(module) os` hovers were already neutral.

**Audit tooling.** `scripts/audit/textmate.js` now loads every grammar VS Code knows (built-in and installed
extensions, injections included) by file extension or `--lang`, and labels each colour with its family, so a token on
the wrong family stands out in `--summary`. `resolve.py` takes `--lang` and an optional provider package.json (Pylance,
rust-analyzer); `semdump` saves the provider's legend and decodes modifier bits past 31. New samples: Rust, Go, Java,
C#, C, C++, PHP, Elixir, SCSS. Semantic tokens audited where a server was available: TypeScript (built in),
rust-analyzer 0.3.3097 and gopls (installed into a scratch `--extensions-dir`/`GOBIN`, not the user's profile).
Java, C#, C/C++, PHP and Elixir: TextMate only (no server installed; ElixirLS sends no semantic tokens).

**Cross-language (base.json).**
- `keyword` / `keyword.other` were control-flow magenta. Grammars put everything they don't classify finer there:
  Rust `fn`/`impl`/`use`, C `typedef`, C++ `concept`/`requires`/`using`, PHP `namespace`/`use`/`int`, regex flags,
  and rust-analyzer's `keyword` token (51 per file: `use pub struct let mut`) falls back to `keyword.other.rust`.
  Now slate furniture (R2); only `keyword.control` (and rust-analyzer's `keyword.controlFlow`) is magenta.
- Number prefixes/suffixes `keyword.other.unit` (`0x`, `e`, `f` in C/C++/Go) were magenta: now the number step.
- Enum members (`variable.other.enummember`, C# `entity.name.variable.enum-member`) were foreground in TS/C++/C#
  until a server loaded: now constant periwinkle, as the semantic `enumMember`.
- gopls marks definitions `definition`, not `declaration`: `func Sum`, `type Item`, parameter definitions sat on the
  use step. Added `function/method.definition` (decl mint), `type/class/struct/interface/enum.definition` (decl salmon),
  `parameter.definition` (decl gold).
- rust-analyzer's `library` modifier (another crate) gets the external step for functions, methods and types.
- `variable.static` was periwinkle: gopls sends it for package-level `var ErrFull = ...`, which is state, not literal
  data. Removed; rust-analyzer's `static` items (its own token type) are periwinkle, `static.mutable` foreground.
- `unresolvedReference` was invalid red: rust-analyzer sends it for anything not resolved yet (here std macros
  `format`/`println`/`write` while it indexed). Now foreground, as Python's unresolved names (v17.2); real errors keep
  their squiggle.
- Rust attribute names (`decorator` token: `derive`, `test`) fell to the `*.defaultLibrary` grey: now meta purple.

**Per language** (TextMate unless noted; a grammar that gives a declaration and a use one scope gets the use step, and
the server's tokens restore declarations):
- TypeScript/JavaScript: TS marks every `const` binding and `readonly` member `readonly` (33 tokens in sample.ts:
  `id`, `saved`, `repo`, `.length`), and both layers painted them constant periwinkle. `const` means "never
  reassigned", not literal data (R10): `variable/property(.declaration).readonly` for the four JS/TS languages and
  TextMate `variable.other.constant.{js,ts}` are foreground. Cost: `EMAIL_RE`-style constants are foreground too.
  Type arguments (`Promise<Result<User>>`) were type-parameter purple in TextMate: now type salmon (TS sends
  `typeParameter` for real ones). `import * as`: `*` operator, not constant. `1_000n`: `n` is part of the number.
  Regex flags `/i` operator grey (were magenta), named groups periwinkle and set ranges `[a-z]` string cyan, as Python.
  `.length` is member access (foreground, v14), not key gold.
- Rust: calls were declaration mint (`meta.function.call` now call mint); every type use was declaration salmon
  (`HashMap`, `Display`): now the use step; `None`/`Some`/`Ok`/`Err` are enum members (periwinkle);
  `format!("{qty}")` slot names are code (foreground, as Python f-string slots); `r#"…"#`/`b"…"` prefixes are string
  machinery (number step, v10).
- Go: builtins `make`/`len`/`panic` were declaration mint (scope is `entity.name.function.support.builtin.go`; the old
  selector never matched): external step, as gopls `function.defaultLibrary`. Calls `entity.name.function.support.go`
  call mint (gopls agrees: plain `function`/`method`, no ownership). Type declaration and use share one scope: use
  step. `package inventory` module teal; `any` builtin brown; `( ) [ ] { }` on the depth ladder (were all one grey).
- Java: generic arguments (`Map<String, Integer>`) were type-parameter purple: type salmon (angle brackets stay purple).
  `new` word operator (as JS), ternary `? :` operator grey, Javadoc tags slate (as JSDoc).
- C#: calls and declarations share `entity.name.function.cs`: call step. Type uses were declaration salmon: use step
  (declarations keep `.class/.interface/.enum`). Namespaces (`System.Collections`) were declaration salmon: module teal.
  `using` slate import; `await` control flow (as Python/JS); discard `_` foreground (was `self` gold).
- C/C++: `typedef` furniture; `default:` in a switch control flow (was JS `export default` slate). C++ member calls
  were declaration mint: call step; type uses and parameter types (were declaration salmon / type-parameter purple):
  use step; concepts in template headers type salmon; `[[nodiscard]]` meta purple; `*`/`&` in declarations operator.
- PHP: scalar type hints (`int`, `array`, `string`) were magenta: builtin-type brown. `namespace`/`use`/`declare`/
  `<?php` slate import; namespaces module teal (were declaration salmon); `new` word operator; `=>` operator; builtin
  functions (`count`, `sprintf`) external, as Python builtins; `__construct` meta purple, as Python dunders;
  `#[Attribute]` meta purple.
- Elixir (ElixirLS grammar): one scope holds `def/do/end/fn` and `case/cond/if/when/and` alike; all 45 were magenta.
  `do`/`end` dominate, so furniture (R2). Cost: `case`/`cond`/`with` lose control-flow magenta (an injection grammar
  could split them; not done — the package would ship a grammar). `use/import/alias/require` slate import; module
  references (`Enum`, `GenServer`) were declaration salmon: module teal (v16), the `defmodule` name keeps declaration
  salmon; `@doc @spec @impl` meta purple (were constant periwinkle); `__MODULE__` meta purple; `&1` parameter gold.
- CSS/SCSS/Less: every unit except `%` was control-flow magenta (scopes are `keyword.other.unit.px.css`; the rule
  listed `keyword.other.unit.css`, which matches nothing): unit periwinkle. At-rules split by meaning: `@media`,
  `@supports`, `@if/@else/@each/@for/@return` control flow; `@import/@use/@forward/@charset` slate import; declaring
  ones (`@keyframes @mixin @include @function @layer @extend`) furniture; `@` punctuation. SCSS map keys key gold.
- SQL: `NOT NULL`/`ON`/`IS` (`keyword.other.DDL.create.II.sql`) were magenta through the `keyword.other` catch-all:
  now furniture, as v15 intended for DDL.
- Unchanged (verified): Python TextMate and semantic resolution identical to v17.10 apart from the hover fix;
  Markdown, JSON, YAML, TOML, shell. No new colour (36 foregrounds); no colour gained a second meaning.
- Ownership outside Python: rust-analyzer separates std/other crates (`defaultLibrary`/`library`, external step) from
  your crate (this-file step: it can't tell this file from another file of the crate). TS and gopls mark only builtins
  (`defaultLibrary`); everything else is the this-file step. extension.js stays Python-only (open item 2).
- Evidence: screenshots/history/v18/v18-class-hover.png (before above, after below), screenshots/history/v18/v18-<lang>.png (v17.10 left,
  v18 right, same lines, real editor; Rust/Go with rust-analyzer/gopls).

## v19 — TypeScript/JavaScript ownership; Elixir control flow; JS/TS keys
Three reading problems (user: "include a grammar add-on and finish TypeScript's open items", then "`const x` is
constant purple in JS/TS and JS in HTML").

**TS/JS ownership (extension.js, open item 2).** The TS server sends no ownership modifiers: `defaultLibrary` for
lib.d.ts names only, `local` for names declared inside a function. So `useState`, `z.object`, `toast.error` (external)
and `cn`, `GroupApi.get...` (your project) all sat on the this-file call step, like a function written in the file.
Verified on a real project (flexprice-front: React, zod, tanstack, path alias `@/`): the server's tokens for 5 files
(`function`, `function.readonly` for const arrows and namespace members, `method`, `class`, `interface`, `type`,
`enum`; none on import lines; **none for JSX tag names**). The script now has an `ecmascript` entry for
`typescript`, `typescriptreact`, `javascript`, `javascriptreact`:
- candidates: calls (`function`, `method`) and types (`class`, `interface`, `type`, `enum`) without `declaration`,
  `defaultLibrary` or `local`; a bare name this file declares (any lexical declaration) is this file's, no lookup.
- shared lookups: an imported name is one lookup per file; a member of an import (`z.object`, `GroupApi.list`) is one
  per member path, and none when the import is external; other bare names (globals from @types) one per name.
- JSX: imported components are found in the text (`<Button`, `</Card.Header`, where `<` follows `(`, `{`, `=>`,
  `return`... and can't be a comparison or type argument), and take the type ladder.
- paint: kind `unmarked` — the theme shows the this-file step, so both project (`projectCall`/`projectType`) and
  external (new `serpentine.ownership.externalCall` `#4D9376`, existing `externalType`) need decorations.
  Owners from the definition's path as in Python (`node_modules` and anything outside the workspace external; `@/`
  aliases and workspace packages resolve into the workspace, so project).
- Measured (headless, 5 files, 429 names): 141 lookups, first paint 1.9 s for the first file (server start-up), then
  0.07–0.4 s. All verdicts checked by hand: React/zod/lucide/toast/lodash external; atoms, models' enums and
  interfaces, Api classes, `cn`, hooks from `@/hooks` project. Python: harness output identical to v18; corpus
  (5 workspaces, 10,900 names) 0 paint differences against v18, identical lookup counts.

**JSX tags.** Component tags were declaration salmon `#FFBDAA` at every use (a use is never a declaration, R3): now the
type use step `#E1A691`, which the script lowers to project/external for imported ones. Native tags (`div`, `span`)
were `#E1A691`, above your own components once those are dimmed: now the external step `#9E7064` (the platform's
elements, as lib.d.ts types). HTML files keep their tag colours.

**JS/TS object keys (open item 3).** TextMate gave object-literal keys, destructuring keys and interface/type-literal
fields key gold; the TS server sends `property.declaration` for all of them, which v14 made foreground. So keys changed
colour when the server loaded. Now foreground in TextMate too (keys declare properties, v14); quoted keys stay strings.
Key gold remains for markup/config keys (JSX/HTML attributes, CSS properties, JSON/YAML/TOML).

**`const` in HTML `<script>`.** The HTML server runs the TS service on script blocks and sends the same
`variable.readonly` for every `const` — under language `html`, which the v18 `:typescript/:javascript` foreground rules
didn't cover, so they fell to constant periwinkle. Added `variable/property(.declaration).readonly:html`. Verified by
dump + resolve: HTML, `.js`, `.ts` const names all foreground; enum members stay periwinkle.

**Elixir control flow (syntaxes/elixir-control.injection.json).** v18 made all of `keyword.control.elixir` furniture
because the ElixirLS grammar can't tell `def/do/end/fn` from `case/cond/if`. The package now ships an injection grammar
(`L:source.elixir -comment -string -constant.language.symbol`) that re-scopes `case cond if unless with for when
receive try rescue catch after else raise reraise throw exit` to `keyword.control.flow.elixir` (control magenta) and
`and or not in` to `keyword.control.operator.logical.elixir` (logical step, as Python). Both stay under
`keyword.control`, so other themes colour them as before. Left alone: atoms (`:if`), keyword keys (`else:`, `do:`),
calls (`Kernel.if`), longer names (`if_ok`, `cond?`), comments, strings (incl. `#{if ...}` interpolation, a rare case).
`scripts/audit/textmate.js` loads the repo's own grammars too.

- Unchanged (verified, TextMate dumps of every sample against v18): all languages except Elixir (8 tokens), sample.ts
  (21 keys/fields) and sample.jsx (22 tags/keys). No new colour (36 foregrounds).
- Evidence: screenshots/history/v19/v19-tsx.png (flexprice Groups.tsx, real editor + TS server + script; v18 left, v19 right),
  screenshots/history/v19/v19-ex.png, screenshots/history/v19/v19-html.png.

## v19.1 — ALL-CAPS `const` names are constants again (TS/JS/HTML)
Reading problem (user, viewer.html): TS constants were still wrong. v17 painted every `const` periwinkle (`node`,
`state`); v18/v19 made every `const` foreground, so `DATA`, `BOX_THRESHOLD`, `READER_LABELS` read as ordinary
variables — while `window.PPOCR_DATA` on the same line stayed periwinkle (the grammar scopes ALL-CAPS members
`variable.other.constant.property`). Python draws the line by name: Pylance marks ALL-CAPS names `readonly`, so
`BOX_THRESHOLD = 0.4` is periwinkle. TS and the HTML server send `readonly` for every `const`, and a semantic rule can't
see the name, so extension.js now does it: `variable`/`property` tokens with `readonly` whose text is ALL-CAPS
(`^_*[A-Z][A-Z0-9_]*$`, Pylance's convention) get the constant colour (`serpentine.ownership.constant` `#8792D8`), no
lookup. Runs for the four JS/TS languages and `html` (constants only there: the HTML server can't see other script
files, so ownership lookups would call their functions external). Other `const` bindings stay foreground.
- Verified (stats hook): viewer.html 13 names (`DATA`, `ELEMENTS`, `READER_LABELS`, `BOX_THRESHOLD`...), sample.ts
  `EMAIL_RE`, sample.jsx `API_URL`; nothing else. `Math.PI`-style readonly members qualify too.
- Cost: needs the script (on by default, `serpentine.ownership.enabled`); without it ALL-CAPS consts are foreground at
  the declaration — the v17.2 trade, as Python before Pylance loads.
- Evidence: screenshots/history/v19/v19.1-consts.png (viewer.html script block, v19.0 left, v19.1 right).

## v20 — TypeScript reads like Python: import lines, module paths, callable values, module objects
Reading problem (user, samples/typescript check.ts): imported functions, classes and interfaces were plain foreground
on import lines, and module paths were string cyan, where Python shows each imported name in its family and step and
the module in grey-teal. A full audit of the TypeScript port (semantic dump + TextMate scopes, sandbox) found three more
differences from Python. Causes and fixes:
- **Import-line names** get no token from the TS service: its classifier skips identifiers in import clauses on purpose
  (`!inImportClause(node)` in `collectTokens`), though it resolves the same alias for every use and for the hover.
  extension.js now gives each name on an import line the colour of its uses: the same shared lookup for a call or
  type (no extra request), the constant colour for an ALL-CAPS constant, the module colour for a namespace. Unused
  imports stay as they are (VS Code fades them). Both names in `a as b` are painted.
- **Module paths** (`from "./fetch.js"`, `export … from`, `import x = require("y")`) and their quotes: module grey-teal
  `#839B9D` (TextMate, `meta.import/meta.export/meta.import-equals.external … string.quoted`; quote selectors need
  `.begin`/`.end` to beat the base quote rule). `export default "x"` (`meta.export.default`) stays a string; `require()`
  and `import()` arguments are ordinary call arguments to the grammar and stay cyan; import attributes
  (`with { type: "json" }`) share the path's scope and turn grey-teal too.
- **Callable values** were function-coloured: the classifier's `reclassifyByType` makes any parameter or variable with
  a call signature a `function` (`(resolve) =>` arrived as a function *declaration*, bright mint; `const next =
  queue.shift()` as a local function). Python made these parameters and variables in v17.5, so extension.js now does
  too: a name whose every declaration is neither `function f` nor `f = (…) =>` / `function` expression takes parameter
  gold (`serpentine.ownership.parameterDeclaration` `#D3BE67`, uses `.parameter` `#AFA46A`) or foreground
  (`.variable`). `const f = useCallback(…)` counts as a value, as `functools.partial(…)` does in Python.
- **Objects used as modules**: `console`/`Math` (`variable.defaultLibrary`) were operator grey and `process` (declared
  by @types/node, so no `defaultLibrary`) foreground; Python's `sys`/`logging` are grey-teal. Now grey-teal:
  `variable.defaultLibrary` for the JS/TS languages and `html` (theme), and in extension.js namespace imports (`import *
  as path` arrives as a plain variable) and undeclared, unimported globals that are the receiver of a member
  (`process.argv`; `__dirname` alone stays foreground, like `os.environ`) (`serpentine.ownership.module`).
- **Dynamic `import(...)`** was the magenta of `and/or/not`: now slate with the other import keywords.
- extension.js also stops mistaking a spread for a member access (`...findLinks(text)` was keyed as `obj.findLinks`:
  still looked up, but not shared).
- Verified: stats hook on check.ts/fetch.ts/parse.ts and a probe (namespace and default imports, callable parameter
  and variable, `process`, an imported constant); Python corpus 0 paint differences on 10,253 names, same lookups.
- Evidence: screenshots/ports/typescript/check.png (before), check-v20.png, fetch-v20.png, probe-v20.png.

## v20.1 — `as const` is a keyword
Reading problem (web port, samples/web/src/fetch.ts): in `} as const`, `as` was slate and `const` external-type
salmon. With `erasableSyntaxOnly` (Vite's default tsconfig) `enum` is off, so `{ ... } as const` is how TS code writes
one, and the word read as a type name. The TS service sends that `const` as a `type` token (no modifiers), which the
theme colours like any type and extension.js then looked up and painted external. `const` is a reserved word no type
can be named, so extension.js now gives a `type` token reading `const` the keyword colour, no lookup
(`serpentine.ownership.keyword` `#6A707C`, the `storage.modifier` slate of `as`). Without the script it stays salmon.
- Web port audit (sandbox: TSX, HTML, CSS, SCSS): everything else follows the TS rules. Imported components `<LinkRow>`
  (project) and `<Suspense>` (external) step down, local ones (`<Summary>`, `<ErrorBoundary>`) get the TextMate local
  type step; `use`/`useState` external calls; state setters and destructured loaders foreground (callable values);
  `document`/`localStorage` grey-teal in the HTML `<script>`. A CSS-module default import (`styles.app`) is
  `variable.readonly`: foreground, like any object.
- Verified: stats hook on the web port (only change: `const` → `keyword`); harness unchanged.
- Evidence: screenshots/ports/web/as-const-before.png, as-const-after.png, fetch-ts-before.png, fetch-ts.png; the
  port's captures in screenshots/ports/web/.

## v20.2 — markup tags at the external step
Reading problem (user, samples/web/index.html): HTML tag names were declaration salmon `#FFBDAA`, the brightest thing
on every line, though markup declares nothing (R3: a use is never a declaration). The same element read three ways:
`#FFBDAA` in `.html`, `#9E7064` as a JSX native tag (v19), `#E1A691` as a CSS selector. Tag names in HTML and XML (and
HTML inside Markdown and PHP, the same scopes) are now `#9E7064` (3.9:1), the JSX native-tag colour: elements are the
platform's (R5's external step), so attribute names (gold) and values (cyan) lead. XML was considered at the use step
(its element names are the author's vocabulary) and kept with HTML: both are markup, one rule. CSS element selectors
stay `#E1A691`.
- Options sheet: screenshots/comparisons/html-tags/sheet.png (today `#FFBDAA`, A `#9E7064`, B `#E1A691`; A chosen).
- Evidence: screenshots/ports/web/index-html.png (before), index-html-v20.2.png (identical to variant A).

## v20.3 — constants are constants in Java, C# and C/C++
Reading problem (the new showcase ports, sandbox audit with each language's usual server): periwinkle should mean
"a constant", as Pylance's `readonly` does in Python, but three servers say something else.
- **Java** (jdtls): every `final` field and local arrives `readonly`, and `static final` ones `readonly.static`
  (`System.out` too), so `final List<Response> broken` was periwinkle. As for TS (v19.1): `variable/property.readonly`
  are foreground for `java`, and extension.js runs its constants pass on Java (ALL-CAPS readonly names: `LINK`,
  `TIMEOUT`, `MAX_CONCURRENCY`, `HTML.Tag.A`), no lookups.
- **C#** (Roslyn): sends its own `constant` type, for `const` only. With no rule it fell back to
  `variable.other.constant`, which the theme keeps foreground for TS `const`, so `const int MaxConcurrency` was plain
  text. New rule `constant:csharp` `#8792D8`. C# names constants in PascalCase, so the server's type is the signal.
- **C/C++** (cpptools): sends no `readonly` at all: a `constexpr` global and a mutable one are both `variable.global`.
  extension.js marks the ALL-CAPS ones constant by name (`MAX_CONCURRENCY`). Macros keep their own purple.
- Not changed, recorded: Rust's underlined mutable bindings are rust-analyzer's default `*.mutable` style; Go import
  quotes stay string cyan (the path is grey-teal, but the grammar gives the quotes no import scope); cpptools and
  gopls mark no library or project names, so C/C++ and Go have no ownership steps (known gap).
- Evidence: screenshots/ports/java/first-run/Check.png (before) and ports/java/Check.png;
  ports/csharp/before-constant/ and ports/csharp/; ports/cpp/before-tokens/ and ports/cpp/.

## v20.4 — ownership in every language; module paths are modules everywhere
Reading problem (user, after the port review): the brightness ladder (this file › your project › external) worked
in Python and TS only; in the other ten languages a call into `os`, `java.util` or your own other file read like one
defined here. And module paths were grey-teal in Python, TS and Go but string cyan for C/C++ `#include` and Go's
import quotes.
- **Servers that mark little** (rust-analyzer: only other crates; gopls, Roslyn: only builtins; jdtls, cpptools:
  nothing): extension.js looks up every call and type token they don't mark, as for TS (`declaredElsewhere`). The
  lookup's answer decides: a file in the workspace is the project step, anything else (JDK `jdt://` classes, Roslyn
  metadata, `/usr/include`, GOROOT and the module cache, dependency folders: `vendor`, `deps`, `_build`, `target`)
  external.
- **Servers with no tokens** (Intelephense, ElixirLS) or almost none (Ruby LSP): names are found in the text, with
  strings and comments masked (`maskedLines`), and looked up the same way (PHP, Ruby).
- **Elixir** is resolved from the source, no server: ElixirLS crashes on start in the sandbox and can't place the
  standard library anyway (it ships no Elixir sources). A module defined in this file is this file's, one any
  workspace `.ex` defines is the project's, any other (Enum, File, deps) external; aliases and nesting resolve names;
  a bare call is this file's function, an imported project module's, or Kernel's. Modules stay grey-teal, as
  Python's: an Elixir module is the namespace. The type is its struct: `%Report{}` now takes the type ladder.
- **An unanswered lookup** stays unpainted outside Python and TS (cpptools answers nothing while parsing, and one
  request at a time), and when most are unanswered the paint retries.
- **C/C++ include paths** (`<vector>`, `"fetch.hpp"`) and their delimiters: grey-teal (the rule was cyan). **Go
  import quotes**: grey-teal like the path (the grammar gives them no import scope, so extension.js paints them).
- Ruby: classes and modules both stay salmon (in Ruby both are constants; the grammar can't tell them apart).
- Verified (sandbox, stats hook on every port): Rust, Go, Java, C#, C, C++, PHP, Ruby, Elixir verdicts per name;
  Python corpus 0 paint differences.
- Evidence: screenshots/ports/<lang>/ (v20.4), earlier runs in each folder's `v20.3/`, `v20.4-pre/`.

## v20.5 — CUDA reads as C++
Reading problem (user): in a `.cu`/`.cuh` file, `#include "convert.cuh"` showed `include` in control-flow magenta
(the `return` colour) and the path in string cyan, where a `.cpp` file shows furniture slate and a grey-teal module.
- Cause: VS Code's CUDA grammar (language `cuda-cpp`, built into its C++ extension) is a copy of the C++ grammar with
  every scope suffixed `.cuda-cpp`. The C/C++ rules named `.c` and `.cpp` scopes only, so CUDA fell through to the
  generic rules (`keyword.control` is control flow, `string` a literal). Every C++-specific rule missed it, not just
  includes: `#define`, template brackets and parameters, `typename`, macro names, `this`, namespaces, member
  calls (`host.size()` showed the definition step).
- Each of the 41 `.cpp` scopes now has a `.cuda-cpp` twin, plus `angle-brackets.start.template.definition` (the CUDA
  copy predates C++'s rename to `begin`). No new colours: inventory unchanged. `scripts/build.js` now fails on a
  `.cpp` scope without its twin.
- extension.js runs on `cuda-cpp` as on `cpp` (cpptools serves both): CUDA files get the ownership ladder too.
- Not changed, recorded: `#pragma`, `#if`/`#ifdef`/`#else`/`#endif`, `#undef`, `#error`, `#line` stay control-flow
  magenta in C++ and CUDA (the preprocessor rule matches only the C grammar's scopes): fixed in v20.6.
  `__global__`/`__shared__`/`__device__` are storage modifiers (furniture slate, like `static`).
  The grammar scopes `threadIdx`/`blockIdx`/`blockDim` exactly like `int`, so they take the dim type step until a
  semantic token replaces it; the theme can't tell them apart. Where the two grammars parse differently, colours
  follow the parse: the C++ grammar misreads a `__global__` signature as a call (CUDA's is right), and the older CUDA
  copy reads `Span<float> span{...}` as two comparisons.
- Verified: `textmate.js` on `scripts/audit/fixtures/cuda/convert.cu` against the same text as `.cpp`: every token
  both grammars parse alike resolves to the same colour. Sandbox, stats hook: the `.cu` file and the same text as
  `.cpp` give the same verdicts name for name (`Span` project, `fprintf` external, `BLOCK_SIZE` constant).
  Ownership harness passes; Python corpus 0 paint differences (same lookup counts).
- Evidence: screenshots/history/v20.5/cuda-before.png, cuda-after.png (TextMate), cuda-ownership.png (with
  extension.js); control screenshots/probes/cuda-as-cpp.png.

## v20.6 — preprocessor directives are furniture; `#pragma` says what it asks
Reading problem (user, in CUDA): `#pragma unroll` showed `pragma` in control-flow magenta, the `return` colour. So
did every directive but `#define` and `#include` in C++, CUDA and Objective-C, and `#pragma`/`#undef`/`#error`/
`#warning`/`#line` in C. A loop hint and a header guard read like a branch.
- Cause: the C/C++ preprocessor rule named the C grammar's scopes, where every conditional is
  `keyword.control.directive.conditional.c`. C++ (and CUDA's copy, and Objective-C) gives each directive its own
  (`directive.endif.cpp`, `directive.elif.cpp`), and `pragma`, `undef`, `diagnostic`, `line` have their own in C too.
  Missed ones fell to `keyword.control`.
- **Directive keywords** (`#if`/`#ifdef`/`#ifndef`/`#elif`/`#else`/`#endif`, `defined`, `#pragma`, `#undef`,
  `#error`/`#warning`, `#line`): slate furniture, the `#define` step, through one generic `keyword.control.directive`
  rule in base.json, so a directive the grammar names later can't fall through. Same rule, same meaning, in
  Objective-C (whose `#import`/`#include` take it too: no import step there) and F# (`#if`, `#nowarn`, `#light`).
  `#include` keeps its import step.
- **What a pragma asks** (`once`, `unroll`, `omp parallel for`, `GCC diagnostic push`, `nv_diag_suppress`): the meta
  purple of annotations, as C++ `[[nodiscard]]` and Rust `#[inline]`: a hint to the compiler (user chose this over
  leaving them foreground).
- Swift's regex backtracking verbs `(*ACCEPT)` (`keyword.control.directive.regexp`, the one non-directive use of the
  scope) join the regex anchors: operator grey (were magenta).
- Not changed, recorded: `#elif !defined(X)` parses `defined` as a function call (C++ and CUDA grammars): mint.
  Predefined macros (`__CUDACC__`, `NDEBUG`) stay foreground where your macros are purple (their own grammar scope).
  CUDA's grammar leaves the number in `#pragma unroll 4` unscoped. `_Pragma("unroll")` is a call with a string.
- Verified: `textmate.js` before/after on C, C++ (`.h`), CUDA, Objective-C, F#, Swift: only the tokens above change.
  No other grammar uses the scopes (built-in, installed and sandbox extensions). Inventory: no new colours.
- Evidence: screenshots/history/v20.6/directives-before.png, directives-after.png, directives-before-after.png
  (scripts/audit/fixtures/cuda/directives.cuh).

## v20.7 — audit fixes across theme rules, ownership script, workbench icons, and tooling
Codebase review across `src/`, `extension.js`, `package.json`, `scripts/`, and docs caught several rule leaks,
language-server edge cases, and stale palette entries (0 new syntax colours; inventory remains 36 foregrounds).

**Theme rules (`src/`):**
- **Global `invalid.deprecated` leak**: `src/python.json` (merged last) listed unscoped `invalid.deprecated` in its
  red `"Invalid"` rule, overriding `src/base.json`'s `#8E8F90` + `strikethrough` `"Deprecated"` rule in every language.
  Now Python's rule scopes only `keyword.illegal.name.python`.
- **Shell literals & keywords**: `constant.numeric.integer.shell` was inside `"Shell operators"` (`#949490`), turning
  numeric arguments like `echo 42` / `exit 1` operator grey instead of periwinkle (R4; file descriptors like `2>&1` use
  `keyword.operator.redirect.stderr.shell`). `storage.type.function.shell` and `keyword.other.shell` moved from
  control-flow magenta to furniture slate `#747A87` (R2).
- **Python class constants & pre-Pylance parameter declarations**: added `variable.classMember(.declaration).readonly:python`
  and `variable.declaration.readonly:python` (`#8792D8`) so `class C: MAX_SIZE = 100` and `C.MAX_SIZE` keep constant
  periwinkle instead of falling to `variable.classMember` foreground. Split `variable.parameter.function.language.python`
  onto declaration gold `#D3BE67` (matching `parameter.declaration:python`), keeping `variable.parameter.function-call.python`
  at `#AFA46A`.
- **Ruby `self`**: Ruby LSP emits `self` as `variable.defaultLibrary`, which hit `base.json`'s `#949490`; now mapped to
  dim gold `#8F8A66` (`variable.defaultLibrary:ruby`).
- **Rust `logical`**: semantic `logical` moved from import slate `#6A707C` to operator grey `#949490`.
- **C# brackets, generic angles & `extensionMethod`**: removed the global semantic `"punctuation": "#8E8F90"` rule
  (only Roslyn emits it, flattening `( ) [ ] { }`), added C# TextMate rules for `[ ]` (`#75787E`), `{ }` (`#707379`),
  and `< >` (`#9D86C4`), and added `extensionMethod:csharp` (`#71D1A8`) for LINQ and extension calls.
- Removed shadowed duplicate scopes (`punctuation.accessor`, `variable.scss`, `variable.other.less`,
  `keyword.other.crate.rust`) and redundant cross-file duplicates.

**Ownership script (`extension.js`):**
- **Java `var`**: jdtls emits `var` as a `class`/`interface` token of the inferred type, so `declaredElsewhere` painted
  it salmon and shared one cache key (`name\0class\0var`) across every class-typed `var` in the file. Now painted
  declaration-keyword slate (`serpentine.ownership.declarationKeyword` `#747A87`), no lookup, matching TextMate.
- **C# `extensionMethod`**: added to `SERVER_LADDERS` so LINQ and extension calls step down by ownership.
- **Modifier bitmask > 31**: replaced `modifierBits & (1 << bit)` (which wraps mod 32 in JS) with
  `Math.floor(modifierBits / 2 ** bit) % 2`, matching `scripts/audit/semdump/extension.js`.
- **Elixir**: `elixirIndex()` now splits lines once per file (was O(N²)), prefers open unsaved buffers, and clears its
  cached promise on error; `elixirNames()` paints `Mod.t()` on `@type`/`@spec`/`@callback`/`@typep`/`@opaque` lines on
  the type ladder (`alias`/`type`) instead of mint calls; disk create/change/delete and edits to `.ex`/`.exs` files
  repaint visible Elixir editors (while ignoring `deps/`/`_build/`).
- **`maskedLines`**: handles Elixir/Ruby character literals (`?"`, `?'`, `?#`), Ruby `/regex/` literals, and PHP/Ruby
  heredocs so they no longer desynchronize masking.
- **TS/JS**: `callableValues` no longer mistakes parameters with arrow defaults (`cb = () => {}`) for real functions or
  multi-line destructured `const { onClick } = props` for parameters; `esImportBindings` preserves URL imports
  (`"https://..."`), joins multi-line `}\nfrom "..."`, and skips painting `default` in `import { default as Foo }`.
- **Go import quotes**: handles dot imports (`import . "fmt"`), trailing comments on `import (`, and comment lines
  inside `import (...)`.
- **Reliability & scoping**: removed bare `env` from `INSTALLED` (`site-packages`/`dist-packages` already catch `env/`
  virtualenvs, while `src/env/` stays project) and scoped `vendor`/`deps`/`_build`/`target` to their ecosystems;
  `declaredElsewhere` preserves qualifiers on qualified types (`std::io::Error` vs `crate::Error`); `SETTLING` runs once
  per opened document instead of after every edit; transient provider rejections are evicted from `cache`; timers clear
  on extension disposal; `paint()` drops O(N²) `candidates.indexOf`.

**Workbench, manifest, build & tests:**
- Aligned `symbolIcon.*`, `debugTokenExpression.*`, and stale git/SCM accents in `src/workbench.json` from pre-v9
  colours to the current v20 palette; synced `package.json` `localType` dark default (`#CB9581` → `#E1A691`) and
  descriptions; updated `README.md`.
- `scripts/build.js` now fails on conflicting duplicate TextMate scopes and any `package.json`↔`src/workbench.json`
  `serpentine.ownership.*` drift; `package.json` adds `npm test` and `npm run check`; `.github/workflows/check.yml`
  runs `npm run check` in CI.
- Fixed `scripts/ownership-harness.js` decoration-name mapping (reads `ThemeColor.id` directly), added assertions and
  11 new unit/integration tests (25 total); fixed `scripts/recolor.py` shebang.
- **Check & audit performance**: `scripts/capture-ports.sh` now captures each port in a single warm VS Code session
  (via `semdump/extension.js` `shots`, skipping `.css`/`.scss`/`.md`/`.php`/`.ex`/`.exs` for token dumps, adding
  `"delay": 120` for Rust, and running multiple ports in parallel via `JOBS=4`); `scripts/shot.sh` and
  `scripts/audit/ownership/run.sh` use unique temp profiles, parameterized `DISPLAY_NUM`, readiness polling instead of
  fixed sleeps, and early-exit once painted; `corpus.sh` and `samples/run-all.sh` run workspaces/ports concurrently;
  `extension.js` keeps audit stats in memory and debounces `.requests` writes with atomic renames; `@vscode/vsce` is
  pinned in `devDependencies` for offline packaging.

## v20.8 — Ruby keywords say what they are
Reading problem (README capture of `samples/ruby/lib/linkcheck/check.rb`): `def`, `do` and `end` were control-flow
magenta, so the frame of every method and block was as loud as `unless`; `raise` was furniture slate, quieter than
the `unless` beside it; and `UsageError` after `raise` was constant periwinkle while `Report` two lines down was a
type.
- Cause: the grammar, not the server (it was loaded: the ownership stats show `UsageError` looked up and found in
  this file). VS Code's Ruby grammar scopes every keyword `keyword.control.*`; `end`/`then` share one scope with
  `if`/`unless`/`case`. `raise` shares `keyword.other.special-method.ruby` with `new` and `attr_reader`. A bare
  capitalised name is `variable.other.constant.ruby`, class or constant; only before `.`, `::` or `[` is it
  `support.class.ruby`. The theme had no Ruby rules, so all of it fell to the generic ones.
- **`def` / `class` / `module` / `do` / `end` / `then`**: declaration slate `#747A87`, the step Elixir's
  `def`/`do`/`end` have (R2). The first four have scopes of their own; `end`/`then` are split out by a new injection
  grammar, `syntaxes/ruby-keywords.injection.json` (`keyword.control.ruby.block`). `begin` stays control flow, as
  `try` is elsewhere.
- **`raise` / `fail` / `throw` / `catch` / `loop`**: control-flow magenta (`keyword.other.special-method.ruby.flow`).
  extension.js no longer looks `fail`/`throw`/`catch` up as calls (`raise` and `loop` were already skipped).
- **Bare CamelCase names** (`raise UsageError`, `rescue StandardError`, `Response = Data.define`): the type family
  (`variable.other.constant.ruby.class`, `#E1A691`). ALL-CAPS names stay constants. The ownership steps paint over it
  as before, so a this-file class is the bright step and a library's the dim one.
- The injected scopes are children of the scope the grammar gave (`keyword.control.ruby.block`, not
  `keyword.control.block.ruby`): another theme's rule for the parent still matches, so with Serpentine installed but
  not active Ruby looks as it did. Method calls (`range.end`), hash keys (`end:`), symbols, `@end`/`$end`, strings,
  comments and other languages in heredocs are left alone; code inside `#{}` is covered, one level deep.
- Not changed, recorded: `alias`, `undef`, `super`, `yield`, `return` share `keyword.control.pseudo-method.ruby` and
  stay magenta. The last name of a path (`Linkcheck::Parse`) gets the bright type step whoever owns it: extension.js
  looks up only the first. Acronym classes (`URI(url)`) are ALL-CAPS, so constants, unless the lookup paints them.
- Verified: `textmate.js --range` on a probe covering each case above; real-editor captures of `check.rb` and
  `fetch.rb`. About 1,700 Ruby files (the standard library and installed gems) tokenised with and without the
  injection: 302,942 characters change scope, every one to a child of the scope it had, none anywhere else (so no
  grammar rule loses its start or end). That run caught two leaks, since closed: a string inside `#{}` inside a
  string, and HTML in a heredoc. `npm run check` passes (25 tests). Inventory: no new colours.
- Evidence: screenshots/history/v20.8/ruby-check-before.png, ruby-check-after.png, ruby-fetch.png.

## v20.9 — ready for a Marketplace listing: Restricted Mode, changelog, icon, release workflow
Not a colour change. Gaps found while checking the package for publishing.
- **Restricted Mode**: the package has a `main` script and declared nothing about Workspace Trust, so VS Code
  disabled the whole extension in an untrusted folder, theme included (the Workspace Trust guide: an extension with
  a `main` and no declaration "will be disabled when a workspace is in Restricted Mode"). `package.json` now declares
  `capabilities.untrustedWorkspaces.supported: true`. That is accurate: extension.js runs nothing from the workspace.
  It reads semantic tokens, asks the language server for definitions, reads `.ex`/`.exs` files, and has one boolean
  setting. `virtualWorkspaces` is left undeclared: enabled is already the default, and it is untested there.
- **CHANGELOG.md** (ships in the package; the Marketplace and Open VSX show it on the listing): what changed for
  users per version from 0.18, one line for everything before. Kept short on purpose; the reasons stay here.
- **Releases** were made by hand (`gh release create`), and stopped after v20.4. `.github/workflows/release.yml` now
  runs on a pushed `v*` tag: checks the tag against `package.json` and CHANGELOG.md, runs `npm run check`, packages,
  creates the GitHub release, and publishes to the Marketplace and Open VSX when their tokens are set as secrets.
- **Icon** (`images/icon.svg` → `images/icon.png`, 256 px; `galleryBanner` `#1F1F1F`): one winding line that reads as
  an S, in three runs. Each run is a family's own ladder, brightest on the left: mint `#8BF0C6`→`#4D9376`, salmon
  `#FFBDAA`→`#9E7064`, gold `#D3BE67`→`#8F8A66`. So it shows both rules: hue is the kind, brightness the step. The
  colour changes with a clean cut halfway round each turn: hues never blend (one hue, one meaning). Chosen by the
  user from three sheets: six ideas (picked D, the winding line in three kinds), then gradients (picked D6: mirrored
  so it reads as an S, not a 2, every run bright on the left), then all nine families along the line (rejected: the
  quiet families make a grey bottom run, and per-family steps are noise at 42 px).
  Evidence: screenshots/comparisons/icon/sheet.png, d-gradients/sheet.png, nine-hues/sheet.png, d6-final/sheet.png.

## v20.10 — Python under basedpyright (Open VSX editors); `True`/`None` with the C# extension installed
**Problem.** Pylance is not published on Open VSX, so VSCodium, Cursor and Windsurf run the Python extension with
basedpyright (or a fork). Its legend has no `library` modifier and no `typeHint`: an imported name arrives as a plain
`function`/`class`, exactly like one defined in the file. The ownership script keyed everything on `library`, so it
painted nothing, and every call and type sat on the brightest step: the theme's main idea was missing for anyone
installing from Open VSX. Measured before the change (pixels of real captures, same files under each server): 427 of
626 tokens drawn as under Pylance.

**Ownership script.** `LANGUAGES.python` picks by the legend: `library` present → `pylance` (the old body, unchanged),
absent → `pyright`. The Pyright path works as TypeScript's does: every call and type use not marked
`declaration`/`definition`/`builtin`/`defaultLibrary` and not declared in this file is looked up and painted project
or external. It also restores what Pylance's tokens say and basedpyright's don't:
- a plain-assignment alias and a class made by assignment (`Number = int | float`, `type Pair = ...`,
  `Point = namedtuple(...)`) get the type-declaration colour where they are assigned (no `declaration` is sent);
- dunder names (`__name__`, a called `__init__`) → `serpentine.ownership.dunder` (the theme's dunder purple), unless
  the file assigns or imports them (`__version__`);
- a variable holding a lambda arrives as `function` at every use → variable colour (v17.5's rule: a callable object
  is a variable);
- ALL-CAPS variables and attributes that aren't `readonly` (reassigned somewhere) → constant, by name, as for TS;
- a decorator's `@` → `serpentine.ownership.punctuation`; the soft keyword `type` → declaration-keyword slate;
- `None` in a type hint → the dim type step. There is no token and no `typeHint`, so `hintedNones` reads the text
  (strings and comments masked): after `->`, or after the `:` of a parameter or of a variable that starts a
  statement, with no `=` or operator between. Misses a few forms (after a `lambda` default on the same line); a miss
  leaves the constant colour.
An unanswered lookup stays unpainted under Pyright builds (and the paint retries), as for every language but Pylance
Python and TS: there, "no answer" really means external; here it would dim your own code while the server indexes.

**Theme rules** (`src/python.json`), for combinations only basedpyright sends: `property.readonly` (a `@property`:
foreground, not constant periwinkle), `property.readonly.static` (a class constant: periwinkle), `function.parameter`
/ `function.declaration.parameter` (a parameter or keyword argument holding a function: the parameter golds),
`function.classMember` (an attribute holding one: foreground), `function.readonly` (an ALL-CAPS one: constant),
`decorator` (use-step mint; without a rule the type falls back to `entity.name.function`, the declaration step).

**A Pylance bug found on the way.** In the sandbox `True`, `False` and `None` were dunder purple under Pylance. Token
types are one registry across all installed extensions: Pylance declares `builtinConstant` with supertype `constant`,
which nothing defines, until the C# extension declares `constant` with supertype `variable`. Then `builtinConstant` is
a variable too, and `variable.builtin:python` outscored `builtinConstant:python`. New rules name Pylance's full
combination (`builtinConstant.builtin.readonly`, and with `typeHint`), which outscores it. An editor with Pylance
alone never showed this; the sandbox (and anyone with both extensions) did. 19 tokens changed on the fixtures, and
the README's Python pictures were re-rendered (previous ones kept in `screenshots/readme/before-v20.10/`).

**Two new colours**, `serpentine.ownership.dunder` (`#9D86C4`) and `.punctuation` (`#8E8F90`): the values the theme's
own rules already use for those roles, so nothing new enters the palette.

**Measured** (sandbox; basedpyright 1.40.2 pinned in the image, in its own extensions directory):
- Pixels, Pylance vs basedpyright (`scripts/audit/pyright/capture.sh`, `pixels.py`): 620 of 626 tokens on the
  showcase files and `coverage.py` drawn the same; 204 of 205 on the probe project (`fixtures/pyright/`). Left:
  `NotImplemented` (no token: plain), a library's `__init__` called through `super()` (purple; Pylance: external
  mint), an alias's name on an import line (type colour; Pylance: plain), `metaclass=` (grammar). Not the theme's:
  basedpyright strikes through deprecated names and doesn't fade an unused `**extra`.
- Pylance corpus (79 files, 10,253 names), v20.9 script vs this one: 0 paint differences, same lookup counts.
- The same corpus under basedpyright: owners agree with Pylance on 10,160 of 10,161 names both look up (the one:
  `proxy_bypass` in requests, defined in an `if` and imported in its `else`). About a quarter more lookups
  (86/988/597/3680 vs 77/764/477/3105); first-paint medians 67/76/14/54 ms vs 106/84/30/81 ms; 14 lookups unanswered
  (optional imports that don't resolve), left unpainted.
- Harness: a Pyright-legend test (26 tests).
Captures: `screenshots/ports/python/servers/`, `screenshots/ports/python/openvsx-audit/` (before and after).

Not audited: Cursor's and Windsurf's own Pyright forks. They take the `pyright` path if their legend has no `library`.
