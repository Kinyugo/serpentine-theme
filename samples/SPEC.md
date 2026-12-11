# Showcase projects

Every language gets the same small program, `linkcheck`, written the way that language's developers write it. The
same ideas in every language make the theme comparable across them, and real projects give the language servers
something real to analyse: cross-file names, a standard library, a build file.

## The program

`linkcheck [dir]` finds every Markdown file under `dir` (default `docs`), extracts its http(s) links (Markdown
`[text](url)` links and HTML `<a href>` tags), checks each unique link with an HTTP HEAD request (at most
`MAX_CONCURRENCY` at a time, `TIMEOUT` each), and prints a summary of the broken ones. Exit code 1 if any link is
broken. Run every port against [`docs/`](docs/).

Three units (modules, packages, namespaces or classes, whatever the language uses):

- **parse**: the `LINK` pattern, `find_links(text)`, `html_links(text)`, `markdown_files(root)`, a generic
  `unique(items)`. Where the standard library has an HTML parser to extend, `html_links` overrides its start-tag hook.
- **fetch**: a `LinkStatus` enum (ok, redirect, broken, error), a `Response` record (url, code, status), a `Prober`
  interface with `head(url)`, and `Fetcher`, which implements it with a concurrency limit and a timeout.
- **check**: the entry point. A `Report` (checked count, broken responses, `add`), `check(root, prober)`,
  `summary(report)`, `main`. **This is the file screenshots show**: its first 45 lines must fit 80 columns and show
  every colour family.

## Rules

1. **Scaffold with the language's own tool** and keep the layout it creates (table below). Keep the `.gitignore` it
   writes; when it writes none, use the ecosystem's usual entries (build output, dependencies, virtualenvs).
2. **Standard library first.** Add a dependency only when the standard library can't do the job (Rust has no HTTP
   client; C needs libcurl). External names then come from the standard library, which every language server treats
   as not your code.
3. **Idiomatic and clean**: formatted with the language's formatter, builds and type-checks with no warnings using
   the canonical command.
4. **Lines of 80 columns or fewer** where the formatter allows, so captures don't clip.
5. **Small**: about 150–250 lines per port. Cover the checklist, not the whole language.
6. **Room to breathe**: a blank line between the steps of a function (guard, setup, loop, result) and braces
   around a loop or branch body instead of a one-liner. Formatters leave this to you, and a dense block reads badly
   in a capture.

## Checklist (every port)

- Names at all three ownership steps: defined in this file, in another file of the project, and in the standard
  library (or a dependency). At least one type and one function at each step.
- Constant, enum, record/struct/data class, class or struct with methods, interface/trait/protocol, generic function
  or type.
- Concurrency: async/await where the language has it built in, otherwise its usual threads or tasks.
- Error handling the language's way (exceptions, `Result`, error values).
- A decorator, attribute or annotation, where everyday code in that language uses one.
- String interpolation, a regex, a lambda/closure, a doc comment and a line comment.
- Inheritance where the language has it: override a standard-library method (an HTML parser hook, an `Error`
  subclass, `toString`).
- Literals: integer, float, string, boolean, null/None/nil.

## Ports

| Folder | Language | Scaffolded with | Check | Format | Status |
|---|---|---|---|---|---|
| `python/` | Python 3.12 | `uv init --package` | `uv run linkcheck ../docs`, `uvx ruff check` | `uvx ruff format` | done |
| `typescript/` | TypeScript (Node) | `npm init`, `tsc --init` | `npm run build && npm start` | `npx prettier` | done |
| `web/` | TSX, HTML, CSS, SCSS | `npm create vite` (react-ts) | `npm run build`, `npm run lint` | `npx prettier` | done |
| `javascript/` | JavaScript (Node, ESM, JSDoc types) | `npm init` | `npm start`, `npm run check` | `npx prettier` | done |
| `rust/` | Rust (`ureq`, `regex`) | `cargo new` | `cargo clippy -- -D warnings` | `cargo fmt` (80 columns) | done |
| `go/` | Go | `go mod init` | `go vet ./...` | `gofmt` | done |
| `java/` | Java 21 | Maven quickstart archetype | `mvn -q package` (runs the tests) | google-java-format (`fmt-maven-plugin`; 100 columns) | done |
| `csharp/` | C# (.NET 9) | `dotnet new console` | `dotnet build -warnaserror` | `dotnet format` | done |
| `c/`, `cpp/` | C23, C++23 (libcurl) | CMake (hand-written `CMakeLists.txt`) | `cmake --build build` (`-Wall -Wextra -Wpedantic`) | `clang-format` | done |
| `php/` | PHP 8.3 (curl, DOM) | `composer init` | `php -l` | PHP-CS-Fixer (`@PER-CS`) | done |
| `ruby/` | Ruby 3.2 | `bundle gem --exe` | `bundle exec rake` (tests + RuboCop) | RuboCop | done |
| `elixir/` | Elixir 1.18 (OTP `:httpc`) | `mix new` | `mix compile --warnings-as-errors`, `mix test` | `mix format` | done |

Data formats come from the projects themselves rather than standalone files: TOML (`pyproject.toml`, `Cargo.toml`),
JSON (`package.json`, `tsconfig.json`), Markdown (`docs/`, each port's README), YAML (a CI workflow), SQL (a results
schema in one port) and shell (a script that runs every port).

`run-all.sh [port...]` builds and runs the ports and prints each summary; `.github/workflows/samples.yml` (YAML) runs it
for every port in CI. Every port prints the same summary for `docs/`: 7 links, 2 broken (a 404 and an unknown host).
