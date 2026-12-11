# Serpentine Dark

A dark theme for reading code. Colour tells you what a name is. Brightness tells you how much it matters and whose
it is.

<img src="images/hero.png" width="900" alt="Python code in Serpentine Dark: a dataclass and an async function. The names being defined are the brightest text, keywords are grey, and library calls are dimmer than the project's own.">

Most time in an editor goes to reading: finding where something is defined, following a call, working out which
parts are yours. Serpentine Dark is built for that. It keeps the interface of VS Code's Dark Modern and changes the
colours of the code.

> **Early release.** Python and TypeScript have had the most testing; the other languages less. If a name shows in
> the wrong colour, please [open an issue](https://github.com/Kinyugo/serpentine-dark/issues) with the language and
> a few lines that show it.

## How it reads

**Colour is the kind of thing.** Functions are mint, types salmon, parameters gold, strings cyan, and so on. A kind
keeps its colour in every language, so you learn it once.

<img src="images/families.png" width="900" alt="The nine colour families with an example of each: functions and methods, classes and types, parameters, strings, numbers and constants, control flow, dunders and macros, modules, and declaration keywords.">

**The brightest names are definitions.** The name after `def` or `class` is the brightest text in a file, so
scrolling through one shows you its outline. Calls come next, and ordinary text after that.

**Dimmer means further from you.** A function or type defined in the file you are reading is bright. One from
another file of your project is a step dimmer. One from the standard library or an installed package is dimmer
again. You can see which code is yours without hovering over anything.

<img src="images/ownership.png" width="900" alt="Lines from the picture above with labels. Among the types, Path is marked standard library, Prober your project and Report this file, each brighter than the last. Among the calls, read_text is marked standard library, markdown_files your project and add this file.">

The rest follows from those three. Keywords such as `def`, `class` and `import` are a quiet grey. Control flow
(`if`, `for`, `return`, `await`) keeps a strong colour, because it decides where the code goes. Type annotations are
dimmer than the code they describe. Nothing is bold or italic.

## Next to Dark Modern

The same lines in VS Code's default dark theme and in Serpentine Dark:

<img src="images/compare.png" width="900" alt="Two Python functions shown twice. In Default Dark Modern every token is about equally bright. In Serpentine Dark the two function names being defined stand out, and calls to the file's own functions are brighter than calls into the standard library.">

## Languages

To tell your code from a library's, Serpentine Dark asks the language server where each name is defined, so the three
brightness steps need the usual extension for your language. Each line below names the one it was checked with. Open
a line to see that language.

<details>
<summary><b>Python</b> · Pylance, or basedpyright</summary>
<br>
<img src="images/python-fetch.png" width="900" alt="A Python class in Serpentine Dark with try and except blocks. Calls into urllib are dimmer than calls to the file's own functions.">
</details>

<details>
<summary><b>TypeScript</b> · built into VS Code</summary>
<br>
<img src="images/typescript.png" width="900" alt="A TypeScript async function in Serpentine Dark. Functions imported from the project are a step dimmer than the file's own, and Node's are dimmer again.">
</details>

<details>
<summary><b>TypeScript with JSX</b> · built into VS Code</summary>
<br>
<img src="images/tsx.png" width="900" alt="A React component in Serpentine Dark. Components defined in this file are brightest, the project's own a step dimmer, and React's components and plain HTML tags dimmest.">
</details>

<details>
<summary><b>JavaScript</b> · built into VS Code</summary>
<br>
<img src="images/javascript.png" width="900" alt="A JavaScript async function with a JSDoc comment in Serpentine Dark.">
</details>

<details>
<summary><b>Rust</b> · rust-analyzer</summary>
<br>
<img src="images/rust.png" width="900" alt="A Rust struct, impl block and enum in Serpentine Dark.">
</details>

<details>
<summary><b>Go</b> · Go</summary>
<br>
<img src="images/go.png" width="900" alt="A Go function in Serpentine Dark. Calls into the project's own packages are brighter than calls into the standard library.">
</details>

<details>
<summary><b>Java</b> · Language Support for Java by Red Hat</summary>
<br>
<img src="images/java.png" width="900" alt="A Java method in Serpentine Dark.">
</details>

<details>
<summary><b>C#</b> · C#</summary>
<br>
<img src="images/csharp.png" width="900" alt="A C# async method in Serpentine Dark.">
</details>

<details>
<summary><b>C</b> · C/C++</summary>
<br>
<img src="images/c.png" width="900" alt="A C function in Serpentine Dark.">
</details>

<details>
<summary><b>C++ and CUDA</b> · C/C++</summary>
<br>
<img src="images/cpp.png" width="900" alt="A C++ function in Serpentine Dark.">
</details>

<details>
<summary><b>PHP</b> · Intelephense</summary>
<br>
<img src="images/php.png" width="900" alt="A PHP class in Serpentine Dark.">
</details>

<details>
<summary><b>Ruby</b> · Ruby LSP</summary>
<br>
<img src="images/ruby.png" width="900" alt="A Ruby method in Serpentine Dark.">
</details>

<details>
<summary><b>Elixir</b> · no extension needed</summary>
<br>
<img src="images/elixir.png" width="900" alt="Two Elixir functions and a typespec in Serpentine Dark.">
</details>

Python has had the most attention. The PHP, Ruby and Elixir extensions describe less of the code than the others, so
the colouring there is coarser.

HTML, CSS, SCSS, Less, shell, SQL, JSON, YAML, TOML and Markdown use the same colour families.

## Setup

Install the extension, then choose **Serpentine Dark** under *Preferences: Color Theme*.

- Leave `editor.semanticHighlighting.enabled` at its default. The theme turns semantic highlighting on for itself.
- To turn the project and library steps off, set `"serpentineDark.ownership.enabled": false`.
- Each of those steps is a theme colour named `serpentineDark.ownership.*`, so you can change one like any other:

  ```json
  "workbench.colorCustomizations": {
    "serpentineDark.ownership.externalCall": "#5FA98A"
  }
  ```

## Good to know

- There is no light version.
- The project and library steps appear a moment after a file opens, once the language server has read it.
- Serpentine Dark is a theme and a small script. The script runs only while it is the active theme, asks the
  language server where names are defined, and makes no network requests.
- In a diff, the old side usually has no project and library steps: language servers don't analyse it.

Seen a name in the wrong colour? [Open an issue](https://github.com/Kinyugo/serpentine-dark/issues) with the
language and a few lines that show it.

## Credits

Colouring by meaning and dimming by ownership are ideas from
[eppz_Code](https://github.com/Geri-Borbas/VSCode.Extension.eppz_Code). Other themes taught Serpentine Dark the rest:

- [Alabaster](https://github.com/tonsky/vscode-theme-alabaster): highlight definitions, not every use.
- [Vesper](https://github.com/raunofreiberg/vesper) and [Min](https://github.com/miguelsolorio/min-theme): keywords
  can almost disappear and the code still reads.
- [Nord](https://github.com/nordtheme/visual-studio-code), [Kanagawa](https://github.com/rebelot/kanagawa.nvim) and
  [Everforest](https://github.com/sainnhe/everforest): low saturation stays comfortable for hours.
- [Tokyo Night](https://github.com/tokyo-night/tokyo-night-vscode-theme) and Kanagawa: parameters get a colour of
  their own.
- [One Dark Pro](https://github.com/Binaryify/OneDark-Pro), [Night Owl](https://github.com/sdras/night-owl-vscode-theme),
  [Ayu](https://github.com/ayu-theme/vscode-ayu) and [Dracula](https://github.com/dracula/visual-studio-code): the
  small rules, such as a separate colour for `self`, decorators and f-string braces, and dim docstrings.

These are ideas only. No colours or files were taken from any of them.

The palette and the decisions behind it are written down in [docs/DESIGN.md](docs/DESIGN.md), and the rules they
follow in [docs/RULES.md](docs/RULES.md). MIT licence.
