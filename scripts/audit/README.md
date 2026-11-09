# Token audit

Run every step that opens VS Code inside the sandbox (`scripts/sandbox/run.sh <command>`): it has the pinned
language servers and none of your extensions. Commands below are shown bare; prefix them with the wrapper.

Ground truth for what language servers emit and which theme rule wins. Re-run after Pylance (or another
server) updates. Python first; other languages below.

1. Write `scripts/audit/semdump/config.json`:
   `{"files": ["<abs>/scripts/audit/fixtures/coverage.py", "<abs>/samples/python/src/linkcheck/check.py"], "out": "/tmp/tokens.json"}`
2. Capture (loads the dump extension next to the theme in the nested VS Code):
   `EXTRA_ARGS="--extensionDevelopmentPath=$PWD/scripts/audit/semdump" WAIT=80 scripts/shot.sh audit scripts/audit/fixtures/coverage.py`
3. Resolve every emitted type+modifier combo with VS Code's selector scoring:
   `python3 -I scripts/audit/resolve.py themes/serpentine-dark-color-theme.json /tmp/tokens.json ~/.vscode/extensions/ms-python.vscode-pylance-*/package.json`
   (`/tmp/tokens.json.legend.json` holds the provider's legend, for checking the decoding.)
   List only files a semantic-token provider covers (not CSS, SCSS, Markdown): the dump waits up to 90 s per file
   for tokens, and the capture closes VS Code after `WAIT`.
4. Delete `config.json` afterwards so the extension stays inert.

## TextMate layer (no editor needed)
`npm install` once, then:
- `node scripts/audit/textmate.js --line 'def f[T](x) -> T: ...'` — one line: text, resolved colour, family, scopes.
  `--lang <id>` for other languages (`--lang rust --line 'fn f() {}'`).
- `node scripts/audit/textmate.js --summary samples/go/main.go` — whole file grouped by family and innermost scope;
  scan for a token on the wrong family (a call on `mint decl`, a keyword on `magenta control`).
- `node scripts/audit/textmate.js --range file.py 400-420` — those lines, tokenised in whole-file context (multi-line constructs).
The language comes from the file extension. Grammars are every one VS Code knows: the install's built-in extensions
(`VSCODE_BUILTIN_EXTENSIONS` overrides) and `~/.vscode/extensions` (ElixirLS, Even Better TOML...), injections included.
Hovers are coloured by this layer only (no semantic tokens): to check one, tokenise the hover's code block.

## Other languages' semantic tokens
TypeScript/JavaScript: the built-in server; run the dump as above on `samples/typescript/src/*.ts` (`FOLDER=samples/typescript`), `--lang typescript`.
Every other port: the sandbox image has each language's usual server, pinned (rust-analyzer, gopls, Red Hat Java,
C#, C/C++, Intelephense, Ruby LSP, ElixirLS; see scripts/sandbox/Dockerfile). Open the port as the workspace so the
server loads the project: `FOLDER=$PWD/samples/<lang>` with the dump as above, files from that port.
- Give slow servers time: rust-analyzer ~150 s and `"delay": 120` in config.json (it answers before the project
  loads, and the dump keeps the first answer), Java and C# ~120 s (a dump taken while a server indexes has wrong or
  missing types, so check the capture agrees). The first run of a port needs its packages in `.cache/sandbox`: build
  it once with `NETWORK=1 scripts/sandbox/run.sh ...` (see `samples/run-all.sh`).
- Intelephense (PHP) and ElixirLS send no semantic tokens: those languages are TextMate only.
- `resolve.py ... <the extension's package.json> --lang <id>` (inside the image: `/home/dev/.vscode/extensions/`);
  Go needs no package.json (`--lang go`).
