# Changelog

What changed for people using the theme, newest first. The palette and the decisions behind it are in
[docs/DESIGN.md](docs/DESIGN.md).

## 0.20.14 (2026-12-12)

- The listing is titled "Serpentine Dark Theme": the Marketplace keeps the title "Serpentine Dark" reserved for the
  listing this one replaced. In the colour theme picker the theme is still Serpentine Dark.

## 0.20.13 (2026-12-12)

One name everywhere: Serpentine Dark.

- The extension is now `kinyugo.serpentine-dark` (it was `kinyugo.serpentine-theme`) and its repository
  `serpentine-dark`. Nothing changes in the editor.
- The setting and the colour names now start with `serpentineDark.` (they started with `serpentine.`). If you set
  `serpentine.ownership.enabled` or customised a `serpentine.ownership.*` colour, rename it in your settings.

## 0.20.12 (2026-12-12)

- Listed as "Serpentine Dark": the Marketplace already has an extension named Serpentine. The theme's name in the
  colour theme picker was Serpentine Dark already, so nothing changes in the editor.

## 0.20.11 (2026-12-12)

- Marked as a preview on its listing page: this is an early release. Nothing changes in the editor.

## 0.20.10 (2026-12-12)

Python without Pylance.

- The three brightness steps now work with basedpyright, the Python server of editors that install from Open VSX
  (VSCodium, Cursor, Windsurf), where Pylance isn't available. Before, every imported name looked like one defined
  in the file you were reading.
- With basedpyright, properties, keyword arguments, dunder names, decorators and `None` in type hints get the
  colours they have with Pylance.
- With Pylance and the C# extension both installed, `True`, `False` and `None` were purple. They are the constant
  colour again, and `None` in a type hint is dim.

## 0.20.9 (2026-12-11)

- The theme stays on in a folder you haven't trusted (Restricted Mode). Before, VS Code turned the whole extension
  off there and fell back to another theme.
- An icon, and this changelog.

## 0.20.8 (2026-12-11)

Ruby keywords say what they are.

- `def`, `class`, `module`, `do`, `end` and `then` are the quiet grey of other declaration keywords. They were as
  loud as `if` and `unless`.
- `raise`, `fail`, `throw`, `catch` and `loop` are control flow.
- Capitalised names such as `UsageError` are types. ALL-CAPS names stay constants.

## 0.20.7 (2026-12-09)

Fixes from a review of every rule.

- Deprecated names are grey and struck through in every language. A Python rule had been turning them red.
- Shell: numbers have the number colour, and `function` is a quiet keyword.
- Python: a constant defined in a class (`MAX_SIZE = 100`) keeps the constant colour.
- Ruby: `self` has the colour it has in Python.
- C#: brackets show their depth, and extension methods such as LINQ's follow the project and library steps.
- Java: `var` is a keyword, not the colour of the type it stands for.
- Elixir: `String.t()` in a typespec is a type, and a change in another file repaints the open ones.
- TypeScript and JavaScript: parameters with a function as their default, imports split over several lines and
  imports from a URL are coloured correctly.
- Go: dot imports and comments inside an `import (...)` block no longer confuse the import colours.
- PHP, Ruby and Elixir: regular expressions, character literals and heredocs no longer hide the names after them.
- Symbol icons and debugger values use the current palette.

## 0.20.6 (2026-11-17)

- Preprocessor directives (`#if`, `#ifdef`, `#endif`, `#pragma`, `#undef`, `#error`) are quiet grey in C, C++, CUDA
  and Objective-C. Most of them had the colour of `return`.
- What a pragma asks for (`once`, `unroll`, `omp parallel for`) has the purple of other annotations.

## 0.20.5 (2026-11-16)

- CUDA files (`.cu`, `.cuh`) read like C++, including the project and library steps.

## 0.20.4 (2026-11-09)

- The three brightness steps (this file, your project, a library) work in Rust, Go, Java, C#, C, C++, PHP, Ruby and
  Elixir, as they did in Python and TypeScript.
- C and C++ include paths and Go import paths have the module colour, as imports do elsewhere.

## 0.20.3 (2026-10-31)

- Java, C#, C and C++: only real constants (ALL-CAPS names, C# `const`) have the constant colour. Every `final`
  variable used to.

## 0.20.2 (2026-10-31)

- HTML and XML tag names are dim, so attributes and their values lead. They had been the brightest thing on the
  line.

## 0.20.1 (2026-10-31)

- TypeScript: the `const` in `as const` is a keyword, not a type.

## 0.20.0 (2026-10-31)

TypeScript and JavaScript read like Python.

- Names on import lines have the colour and step they have where they are used.
- Module paths (`from "./fetch.js"`) have the module colour, not the string colour.
- A variable or parameter that holds a function is coloured as a variable or parameter.
- Objects used as modules (`console`, `Math`, `process`, `import * as path`) have the module colour.

## 0.19.1 (2026-10-28)

- TypeScript, JavaScript and scripts in HTML: ALL-CAPS `const` names are constants. Other `const` names are
  ordinary variables.

## 0.19.0 (2026-10-28)

- TypeScript and JavaScript get the project and library steps, including JSX component tags.
- Object keys and interface fields have a colour of their own.
- Elixir: `case`, `if`, `with` and the other control words are control flow, while `def`, `do` and `end` stay quiet.

## 0.18.0 (2026-10-28)

- Every language other than Python checked against what its grammar and language server really report, and its
  rules corrected.
- Python: hovering a class no longer shows its parameters in the type colour.

## 0.17 and earlier (2026-10)

The Python theme: one colour per kind of name, definitions brightest, keywords quiet, and the three brightness
steps for this file, your project and libraries.
