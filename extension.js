// Serpentine Dark ownership: brightness = who owns a name, at three steps — this file, this project, external.
// Pylance only says `library` ("declared in another file"), so it can't tell your other modules from the stdlib or
// site-packages. A definition lookup can: this script asks where each `library` name is defined and, when that is
// inside the workspace (and not an installed environment), paints it with the project step over the theme's colour.
// It also gives plain-assignment type aliases the type colours Pylance doesn't (see `pylance` below). basedpyright and
// the other Pyright builds have no `library` (see `pyright`), and TypeScript and JavaScript say even less (see
// `ecmascript`): there both the project and external steps are painted.
// It only paints while Serpentine Dark is the active theme and `serpentineDark.ownership.enabled` is on.
const vscode = require("vscode");
const fs = require("fs");

const THEME = "Serpentine Dark";

// Token kinds a language table can return, and how each is painted once its owner is known
// ("local" = defined in this file, "project" = another workspace file, "external" = anything else).
//   library          a name the language server already marks as declared elsewhere: only the project step needs paint
//   unmarked         a name the server says nothing about: the theme shows the this-file step, so other owners need paint
//   alias            a type alias the server reports as a plain variable: every owner needs the type colour
//   aliasDeclaration a type alias's definition: the type-declaration colour, no lookup
//   constant         an ALL-CAPS name the server marks readonly: the constant colour, no lookup
//   role             a name the server gives the wrong kind: the colour of its real role (the ladder), no lookup
const PAINT = {
  library: { call: { project: "projectCall" }, type: { project: "projectType" } },
  unmarked: {
    call: { project: "projectCall", external: "externalCall" },
    type: { project: "projectType", external: "externalType" },
  },
  alias: { type: { local: "localType", project: "projectType", external: "externalType" } },
  aliasDeclaration: { type: { local: "typeDeclaration" } },
  constant: { value: { local: "constant" } },
  role: {
    module: { local: "module" },
    parameterDeclaration: { local: "parameterDeclaration" },
    parameter: { local: "parameter" },
    variable: { local: "variable" },
    keyword: { local: "keyword" },
    declarationKeyword: { local: "declarationKeyword" },
    dunder: { local: "dunder" },
    punctuation: { local: "punctuation" },
    hint: { local: "externalType" },
  },
};

// Per language: which semantic tokens name something whose owner matters, with their kind and ladder. A candidate may
// also share its lookup: `key` (one lookup per key, not per occurrence) and `module` (a receiver module to resolve
// first: an external module's members are external, with no lookup of their own).
const LANGUAGES = {
  // Pylance marks a name declared in another file `library`. The other Pyright builds (basedpyright, and the forks
  // editors ship where Pylance isn't licensed) have no such modifier in their legend.
  python: (tokens, textOf, lineOf, lineCount, legend) =>
    marksLibrary(legend) ? pylance(tokens, textOf, lineOf, lineCount) : pyright(tokens, textOf, lineOf, lineCount),
  typescript: (...context) => ecmascript(...context, { jsx: false }),
  typescriptreact: (...context) => ecmascript(...context, { jsx: true }),
  javascript: (...context) => ecmascript(...context, { jsx: true }),
  javascriptreact: (...context) => ecmascript(...context, { jsx: true }),
  // The HTML server runs the TS service on <script> blocks: constants only (it can't see other script files, so a
  // lookup would call their functions external).
  html: (tokens, textOf) => constants(tokens, textOf),
  // The servers below mark nothing as yours or not (rust-analyzer only other crates, gopls and Roslyn only builtins):
  // see `declaredElsewhere`. jdtls marks every `final` field and local readonly; the ALL-CAPS ones are Java's
  // constants. cpptools marks none readonly, so in C and C++ the name alone decides.
  rust: (tokens, textOf, lineOf) => declaredElsewhere(tokens, textOf, lineOf),
  go: (tokens, textOf, lineOf, lineCount) => [
    ...declaredElsewhere(tokens, textOf, lineOf),
    ...goImportQuotes(lineOf, lineCount),
  ],
  java: (tokens, textOf, lineOf) => {
    // jdtls emits Java's `var` keyword as the inferred class/interface token; restore its declaration-keyword colour
    // directly so it never reads as a type or shares a cache key across variables.
    const vars = new Set(tokens.filter((token) => SERVER_LADDERS[token.type] === "type" && textOf(token) === "var"));
    const rest = vars.size ? tokens.filter((token) => !vars.has(token)) : tokens;
    return [
      ...[...vars].map((token) => ({ token, kind: "role", ladder: "declarationKeyword" })),
      ...declaredElsewhere(rest, textOf, lineOf),
      ...constants(tokens, textOf),
    ];
  },
  csharp: (tokens, textOf, lineOf) => declaredElsewhere(tokens, textOf, lineOf),
  c: (tokens, textOf, lineOf) => [
    ...declaredElsewhere(tokens, textOf, lineOf),
    ...constants(tokens, textOf, { readonly: false }),
  ],
  cpp: (tokens, textOf, lineOf) => [
    ...declaredElsewhere(tokens, textOf, lineOf),
    ...constants(tokens, textOf, { readonly: false }),
  ],
};
// CUDA (`.cu`, `.cuh`): cpptools serves it as C++.
LANGUAGES["cuda-cpp"] = LANGUAGES.cpp;

const marksLibrary = (legend) => legend.tokenModifiers.includes("library");

// The lookup a Python name can share with its other occurrences. A bare name the imports bind one way means the same
// thing everywhere in the file; a module's member is the same member wherever it's written. The binding is part of the
// key, so editing an import changes the key.
const pythonShared = (tokens, textOf, lineOf, bindings, importLines) => (token, index) => {
  // In `from m import x as y`, x is m's name, not this file's: names in import statements aren't shared.
  if (importLines.has(token.line)) return {};
  if (lineOf(token.line)[token.char - 1] !== ".") {
    const source = bindings.get(textOf(token));
    return source ? { key: `name\u0000${textOf(token)}\u0000${source}` } : {};
  }
  // The receiver, if it is a chain of module tokens right before the dot: `torch.nn.functional` in `....relu`.
  // (Pylance's type for a module is `module`, Pyright's `namespace`.)
  const chain = [];
  for (let i = index - 1; i >= 0; i--) {
    const next = chain[0] ?? token;
    if (tokens[i].line !== token.line || !["module", "namespace"].includes(tokens[i].type)) break;
    if (tokens[i].char + tokens[i].length !== next.char - 1) break;
    chain.unshift(tokens[i]);
  }
  const source = chain.length && bindings.get(textOf(chain[0]));
  if (!source) return {};
  const path = chain.map(textOf).join(".");
  return {
    key: `member\u0000${path}.${textOf(token)}\u0000${source}`,
    module: { token: chain.at(-1), key: `module\u0000${path}\u0000${source}` },
  };
};

// Pylance: a `library` name is declared in another file, yours or not, so only those are looked up.
function pylance(tokens, textOf, lineOf, lineCount) {
  const { bindings, importLines } = importBindings(lineOf, lineCount);
  const shared = pythonShared(tokens, textOf, lineOf, bindings, importLines);
  // Plain-assignment aliases (`Response = Success | Error`) are variables to Pylance: `variable` at the import,
  // `variable.typeHint` in annotations, and no `library` even when imported. A name used as a type hint anywhere in
  // the file, or assigned nothing but types, is an alias, and all of its occurrences take the type ladder.
  // (`type X = ...` and `X: TypeAlias = ...` already arrive as classes.)
  const aliases = new Set();
  const declarations = new Set();
  tokens.forEach((token, index) => {
    if (token.type !== "variable" || token.modifiers.includes("readonly")) return;
    if (token.modifiers.includes("typeHint")) aliases.add(textOf(token));
    if (token.modifiers.includes("declaration") && assignsOnlyTypes(tokens, index, lineOf)) {
      aliases.add(textOf(token));
      declarations.add(token);
    }
  });
  return tokens.flatMap((token, index) => {
    if (declarations.has(token)) return [{ token, kind: "aliasDeclaration", ladder: "type" }];
    if (token.type === "variable" && !token.modifiers.includes("readonly") && aliases.has(textOf(token))) {
      return [{ token, kind: "alias", ladder: "type", ...shared(token, index) }];
    }
    if (!token.modifiers.includes("library")) return [];
    if (token.type === "function" || token.type === "method") {
      return [{ token, kind: "library", ladder: "call", ...shared(token, index) }];
    }
    if (token.type === "class" || token.type === "enum" || token.type === "type") {
      return [{ token, kind: "library", ladder: "type", ...shared(token, index) }];
    }
    return [];
  });
}

// basedpyright and the other Pyright builds say which names are builtins and which tokens are declarations, nothing
// more: an imported name arrives like one defined here. So every call and type use this file doesn't declare is looked
// up, as in TS, and both the project and external steps are painted. They also say more than Pylance in places (a
// plain-assignment alias is a `type`, a parameter holding a function is `function.parameter`), which the theme's rules
// colour; what no rule can tell apart is given its role here:
//   - a variable assigned a function (`shout = lambda ...`) arrives as `function` at every use: a variable, as
//     Pylance has it
//   - `__name__`, `__dict__` and a called `__init__` arrive as plain variables, properties and methods: dunder purple
//     (not the ones this file assigns or imports, `__all__`, `__version__`: Pylance leaves those plain too)
//   - an alias or class made by assignment (`Number = int | float`, `type Pair = ...`, `Point = namedtuple(...)`) has
//     no `declaration` on its name: the type-declaration colour
//   - an ALL-CAPS name that is assigned twice isn't `readonly`: a constant by its name, as Pylance has it
//   - a decorator's `@` is a `decorator` token like the name after it: punctuation grey
//   - the soft keyword `type` (`type Pair = ...`) is a `keyword`, which VS Code maps to control flow: declaration slate
//   - `None` gets no token, so the grammar's constant colour shows: in a type hint it is a builtin type (`hintedNones`)
const PYRIGHT_LADDERS = {
  function: "call",
  method: "call",
  decorator: "call",
  class: "type",
  enum: "type",
  type: "type",
};
const PYRIGHT_MARKED = ["declaration", "definition", "builtin", "defaultLibrary"];
const DUNDER = /^__\w+__$/;
function pyright(tokens, textOf, lineOf, lineCount) {
  const { bindings, importLines } = importBindings(lineOf, lineCount);
  const shared = pythonShared(tokens, textOf, lineOf, bindings, importLines);
  const member = (token) => lineOf(token.line)[token.char - 1] === ".";
  // The name a statement assigns: first on its line (after `type`), then `=`, `: T =` or `[T] =`.
  const assigned = (token) =>
    /^\s*(type\s+)?$/.test(lineOf(token.line).slice(0, token.char)) &&
    /^\s*(\[[^\]]*\]\s*)?(:[^=]*)?=(?!=)/.test(lineOf(token.line).slice(token.char + token.length));
  const declared = new Set(
    tokens
      .filter((token) => token.modifiers.includes("declaration") && ["function", "class", "enum"].includes(token.type))
      .map(textOf)
  );
  const assignedNames = (types) =>
    new Set(tokens.filter((token) => types.includes(token.type) && assigned(token)).map(textOf));
  // (a name this file also defines with `def` stays a function everywhere: the two can't be told apart by name)
  const callableVariables = new Set([...assignedNames(["function"])].filter((name) => !declared.has(name)));
  const assignedDunders = assignedNames(["variable", "property"]);
  const names = tokens.flatMap((token, index) => {
    const text = textOf(token);
    if (token.type === "keyword") {
      return text === "type" ? [{ token, kind: "role", ladder: "declarationKeyword" }] : [];
    }
    if (["declaration", "definition", "parameter"].some((modifier) => token.modifiers.includes(modifier))) return [];
    if (DUNDER.test(text)) {
      const called = ["function", "method"].includes(token.type);
      const builtin = ["variable", "property"].includes(token.type) && !assignedDunders.has(text) && !bindings.has(text);
      return called || builtin ? [{ token, kind: "role", ladder: "dunder" }] : [];
    }
    if (["variable", "property"].includes(token.type)) {
      const constant = !token.modifiers.includes("readonly") && ALL_CAPS.test(text);
      return constant ? [{ token, kind: "constant", ladder: "value" }] : [];
    }
    if (token.type === "decorator" && text === "@") return [{ token, kind: "role", ladder: "punctuation" }];
    const ladder = PYRIGHT_LADDERS[token.type];
    if (!ladder || PYRIGHT_MARKED.some((modifier) => token.modifiers.includes(modifier))) return [];
    if (ladder === "type" && assigned(token)) return [{ token, kind: "aliasDeclaration", ladder: "type" }];
    if (token.type === "function") {
      // An attribute holding a function (`self.on_done`) and an ALL-CAPS name holding one: the theme's
      // `function.classMember` and `function.readonly` rules, nothing to look up.
      if (token.modifiers.includes("classMember") || token.modifiers.includes("readonly")) return [];
      if (!member(token) && callableVariables.has(text)) return [{ token, kind: "role", ladder: "variable" }];
    }
    if (member(token) || importLines.has(token.line)) {
      return [{ token, kind: "unmarked", ladder, ...shared(token, index) }];
    }
    // A bare name: this file's own, an import's (shared by its binding), or something else in scope.
    if (declared.has(text)) return [];
    const key = bindings.has(text) ? shared(token, index).key : `global\u0000${ladder}\u0000${text}`;
    return [{ token, kind: "unmarked", ladder, key }];
  });
  return [...names, ...hintedNones(tokens, lineOf, lineCount)];
}

// Every `None` written in a type hint: after `->`, or in the annotation of a parameter or of a variable a statement
// declares (`name: int | None = None`: the first `None`, not the second). Each is read leftwards through the rest of
// the annotation (names, dots, `|`, subscripts) to what introduces it. A `=` or any other operator means a value. A
// `:` means a hint only if the name before it is a parameter being declared, or a variable that starts a statement:
// not a dict key, a slice bound or a lambda's parameter.
const PYTHON_SYNTAX = { lineComments: ["#"], blockComments: [], quotes: ['"""', "'''", '"', "'"] };
function hintedNones(tokens, lineOf, lineCount) {
  const lines = maskedLines(lineOf, lineCount, PYTHON_SYNTAX);
  const tokenAt = new Map(tokens.map((token) => [`${token.line}:${token.char}`, token]));
  const hints = [];
  let open = 0; // brackets still open from earlier lines: inside them a line doesn't start a statement
  lines.forEach((text, line) => {
    const statement = open === 0;
    for (const char of text) open = Math.max(0, open + ("([{".includes(char) ? 1 : ")]}".includes(char) ? -1 : 0));
    const annotates = (colon) => {
      if (/\blambda\b/.test(text.slice(0, colon))) return false;
      const name = text.slice(0, colon).match(/\b[A-Za-z_]\w*(?=\s*$)/);
      const token = name && tokenAt.get(`${line}:${name.index}`);
      if (!token) return false;
      if (token.modifiers.includes("declaration") && token.modifiers.includes("parameter")) return true;
      const starts = /^\s*(self\.)?$/.test(text.slice(0, name.index));
      return statement && starts && ["variable", "property"].includes(token.type);
    };
    const hinted = (start) => {
      let depth = 0; // closed brackets passed on the way left
      for (let i = start - 1; i >= 0; i--) {
        const char = text[i];
        if (")]}".includes(char)) depth++;
        else if ("([{".includes(char)) {
          if (depth > 0) depth--;
          else if (char !== "[") return false; // an argument or a literal's element; a subscript reads on
        } else if (depth > 0) continue;
        else if (char === ":") return annotates(i);
        else if (char === ">" && text[i - 1] === "-") return true;
        else if (!/[\w\s.,|]/.test(char)) return false;
      }
      return false;
    };
    for (const none of text.matchAll(/(?<![\w.])None\b/g)) {
      if (!hinted(none.index)) continue;
      const token = { line, char: none.index, length: 4, type: "hint", modifiers: [] };
      hints.push({ token, kind: "role", ladder: "hint" });
    }
  });
  return hints;
}

// Servers that send no semantic tokens (Intelephense, ElixirLS) or almost none (Ruby LSP): the names are found in the
// text, with strings and comments blanked out, and looked up like any other (Elixir's from the source instead: see
// `elixirNames`). A name nothing defines keeps its colour.
const TEXT_LANGUAGES = {
  php: (lineOf, lineCount) => phpNames(maskedLines(lineOf, lineCount, PHP_SYNTAX)),
  ruby: (lineOf, lineCount) => rubyNames(maskedLines(lineOf, lineCount, RUBY_SYNTAX)),
  elixir: (lineOf, lineCount) => elixirNames(maskedLines(lineOf, lineCount, ELIXIR_SYNTAX)),
};

// TS (and the HTML server) mark every `const` binding readonly, so the theme can't tell `MAX_RETRIES` from `node`;
// the name can. ALL-CAPS readonly names are constants by convention, as Pylance marks them in Python. cpptools sends
// no readonly at all (`variable.global` for a `constexpr` and a mutable global alike), so there the name alone decides.
const ALL_CAPS = /^_*[A-Z][A-Z0-9_]*$/;
const constants = (tokens, textOf, { readonly = true } = {}) =>
  tokens
    .filter(
      (token) =>
        ["variable", "property"].includes(token.type) &&
        (!readonly || token.modifiers.includes("readonly")) &&
        ALL_CAPS.test(textOf(token))
    )
    .map((token) => ({ token, kind: "constant", ladder: "value" }));

// Server tokens for calls and types, by token type (each server names its own: cpptools `templateType`, Roslyn
// `recordClass`, rust-analyzer `trait`).
const SERVER_LADDERS = {
  function: "call",
  method: "call",
  extensionMethod: "call",
  class: "type",
  struct: "type",
  enum: "type",
  interface: "type",
  type: "type",
  typeAlias: "type",
  trait: "type",
  union: "type",
  templateType: "type",
  record: "type",
  recordClass: "type",
  recordStruct: "type",
  delegate: "type",
};
// A declaration needs no lookup, and `library`/`defaultLibrary` names already have the theme's external step.
const MARKED = ["declaration", "definition", "library", "defaultLibrary"];

// Every other call and type use is looked up, as in TS. A called member (`obj.name()`, `Type::name`, `p->name`) means
// what its receiver makes it, so it is looked up where it is; a bare call or unqualified type means one thing
// throughout the file, while a qualified type (`std::fmt::Error` vs `crate::Error`) keeps its qualifier in the key so
// two different modules' types don't collide (import-line types still share the unqualified name below).
function declaredElsewhere(tokens, textOf, lineOf) {
  // A shared lookup is made where its name first comes up; jdtls answers nothing on an import line, so those go last.
  const imported = (token) => /^\s*(import|using|use)\b/.test(lineOf(token.line));
  const ordered = [...tokens.filter((token) => !imported(token)), ...tokens.filter(imported)];
  return ordered.flatMap((token) => {
    const ladder = SERVER_LADDERS[token.type];
    if (!ladder || MARKED.some((modifier) => token.modifiers.includes(modifier))) return [];
    const prefix = lineOf(token.line).slice(0, token.char);
    const member = ladder === "call" && /(\.|::|->)\s*$/.test(prefix);
    const qualifier =
      ladder === "type" && !imported(token)
        ? prefix.match(/([A-Za-z_]\w*(?:(?:\.|::)[A-Za-z_]\w*)*)(?:\.|::)\s*$/)?.[1] ?? ""
        : "";
    const key = member ? undefined : `name\u0000${token.type}\u0000${qualifier ? `${qualifier}.` : ""}${textOf(token)}`;
    return [{ token, kind: "unmarked", ladder, key }];
  });
}

// Go import paths are grey-teal in the grammar, but their quotes are plain string quotes: paint them as the path.
function goImportQuotes(lineOf, lineCount) {
  const quotes = [];
  let block = false;
  for (let line = 0; line < lineCount; line++) {
    const text = lineOf(line);
    const trimmed = text.trim();
    if (/^import\s*\(\s*(\/\/.*)?$/.test(trimmed)) {
      block = true;
      continue;
    }
    if (block && /^\)/.test(trimmed)) {
      block = false;
      continue;
    }
    if (block) {
      if (/^\/\//.test(trimmed)) continue;
    } else if (!/^import\s+(?:[.\w]+\s+)?"/.test(trimmed)) {
      continue;
    }
    const open = text.indexOf('"');
    const close = open < 0 ? -1 : text.indexOf('"', open + 1);
    if (close < 0) continue;
    for (const char of [open, close]) {
      quotes.push({ token: { line, char, length: 1, type: "import", modifiers: [] }, kind: "role", ladder: "module" });
    }
  }
  return quotes;
}

// Each line with its comments, strings, heredocs and regexes blanked to spaces (same length, so columns still match),
// keeping the code inside interpolation (`#{...}`, `{$...}`).
const DELIMITER_PAIRS = { "(": ")", "[": "]", "{": "}", "<": ">" };
const REGEX_BEFORE = /(?:^|[([{,;=!&:?\~^+\-*%<>]|\b(?:when|if|unless|while|until|and|or|not|return|match|scan|sub|gsub|split|grep))\s*$/;
function hasClosingSlash(text, start) {
  for (let i = start; i < text.length; i++) {
    if (text[i] === "\\") i++;
    else if (text[i] === "/") return true;
  }
  return false;
}
function maskedLines(lineOf, lineCount, syntax) {
  const masked = [];
  let inside = null; // { close, string } while in a block comment or a string
  const heredocs = []; // pending heredoc closing tags in order
  for (let line = 0; line < lineCount; line++) {
    const text = lineOf(line);
    if (heredocs.length) {
      if (new RegExp(`^\\s*${heredocs[0]};?\\s*$`).test(text)) heredocs.shift();
      masked.push(" ".repeat(text.length));
      continue;
    }
    let out = "";
    let i = 0;
    while (i < text.length) {
      const rest = text.slice(i);
      if (inside) {
        if (inside.string && syntax.interpolation && rest.startsWith(syntax.interpolation)) {
          let depth = 0;
          let end = i + syntax.interpolation.indexOf("{");
          for (; end < text.length; end++) {
            if (text[end] === "{") depth++;
            else if (text[end] === "}" && --depth === 0) break;
          }
          out += text.slice(i, end + 1);
          i = end + 1;
        } else if (inside.string && text[i] === "\\") {
          out += text.length - i > 1 ? "  " : " ";
          i += 2;
        } else if (rest.startsWith(inside.close)) {
          out += " ".repeat(inside.close.length);
          i += inside.close.length;
          inside = null;
        } else {
          out += " ";
          i++;
        }
        continue;
      }
      if (syntax.lineComments.some((opener) => rest.startsWith(opener) && !rest.startsWith("#{") && !rest.startsWith("#["))) {
        out += " ".repeat(rest.length);
        break;
      }
      // Elixir/Ruby character literals (`?"`, `?'`, `?#`, `?\n`): never open a string or comment.
      if (
        syntax.charLiteral &&
        text[i] === "?" &&
        (i === 0 || !/[\w?!)}\]]/.test(text[i - 1])) &&
        i + 1 < text.length &&
        !/\s/.test(text[i + 1])
      ) {
        const len = text[i + 1] === "\\" && i + 2 < text.length ? 3 : 2;
        out += " ".repeat(len);
        i += len;
        continue;
      }
      const heredoc = syntax.heredoc && rest.match(syntax.heredoc);
      if (heredoc) {
        heredocs.push(heredoc[1]);
        out += " ".repeat(heredoc[0].length);
        i += heredoc[0].length;
        continue;
      }
      if (syntax.regex && text[i] === "/" && REGEX_BEFORE.test(text.slice(0, i)) && hasClosingSlash(text, i + 1)) {
        inside = { close: "/", string: true };
        out += " ";
        i++;
        continue;
      }
      const block = syntax.blockComments.find(([open]) => rest.startsWith(open));
      const literal = syntax.literal && (i === 0 || !/\w/.test(text[i - 1])) && rest.match(syntax.literal);
      const quote = syntax.quotes.find((q) => rest.startsWith(q));
      const opener = block?.[0] ?? literal?.[0] ?? quote;
      if (opener) {
        const last = opener.at(-1);
        inside = block
          ? { close: block[1], string: false }
          : { close: literal ? (DELIMITER_PAIRS[last] ?? last) : quote, string: true };
        out += " ".repeat(opener.length);
        i += opener.length;
      } else {
        out += text[i];
        i++;
      }
    }
    masked.push(out);
  }
  return masked;
}

const PHP_SYNTAX = {
  lineComments: ["//", "#"],
  blockComments: [["/*", "*/"]],
  quotes: ['"', "'"],
  interpolation: "{$",
  heredoc: /^<<<\s*['"]?([A-Za-z_]\w*)['"]?/,
};
const RUBY_SYNTAX = {
  lineComments: ["#"],
  blockComments: [["=begin", "=end"]],
  quotes: ['"', "'", "`"],
  interpolation: "#{",
  literal: /^%[qQwWiIrsx]?[([{<|!/]/,
  charLiteral: true,
  regex: true,
  heredoc: /^<<[-~]?['"]?([A-Za-z_]\w*)['"]?/,
};
const ELIXIR_SYNTAX = {
  lineComments: ["#"],
  blockComments: [],
  quotes: ['"""', "'''", '"', "'"],
  interpolation: "#{",
  literal: /^~[a-zA-Z]+[([{<|"'/]/,
  charLiteral: true,
};

// A candidate found in the text: the name starts at `char` on `line`.
const named = (line, char, name, kind, ladder, key) => ({
  token: { line, char, length: name.length, type: "text", modifiers: [] },
  kind,
  ladder,
  key,
});

const PHP_WORDS = new Set(
  ("if elseif else foreach for while do switch match fn function array isset empty list return echo print require " +
    "require_once include include_once catch declare exit die unset new clone use namespace static self parent").split(" ")
);
// PHP: calls (`f(`, `$x->m(`, `C::m(`) and class names (CamelCase, wherever they stand: hints, `new`, `C::`).
function phpNames(lines) {
  const names = [];
  lines.forEach((text, line) => {
    if (/^\s*(namespace|use)\s/.test(text)) return;
    for (const m of text.matchAll(/(->|::)?(\s*)\b([A-Za-z_]\w*)\s*\(/g)) {
      const name = m[3];
      const before = text.slice(0, m.index).trimEnd();
      if (PHP_WORDS.has(name.toLowerCase()) || /[A-Z]/.test(name[0]) || /(\$|\bfunction|\bfn)$/.test(before)) continue;
      const char = m.index + (m[1]?.length ?? 0) + m[2].length;
      names.push(named(line, char, name, "unmarked", "call", m[1] === "->" ? undefined : `call\u0000${m[1] ?? ""}${name}`));
    }
    for (const m of text.matchAll(/(?<![$\w>:\\])[A-Z][A-Za-z0-9_]*[a-z][A-Za-z0-9_]*\b/g)) {
      if (/(->|::|\b(class|interface|enum|trait)\s+)$/.test(text.slice(0, m.index))) continue;
      names.push(named(line, m.index, m[0], "unmarked", "type", `type\u0000${m[0]}`));
    }
  });
  return names;
}

const RUBY_WORDS = new Set(
  ("if unless elsif else case when while until for in do end def class module return yield begin rescue ensure " +
    "raise fail throw catch loop then and or not super self nil true false puts warn require require_relative " +
    "include extend private protected public attr_reader attr_writer attr_accessor module_function lambda proc " +
    "new").split(" ")
);
// Ruby: calls (`recv.m`, `Const.m`, `m(`) and constants (CamelCase classes and modules; ALL-CAPS ones are values).
function rubyNames(lines) {
  const names = [];
  lines.forEach((text, line) => {
    if (/^\s*(require|require_relative)\b/.test(text)) return;
    for (const m of text.matchAll(/(?<![:\w@$])[A-Z][A-Za-z0-9_]*[a-z][A-Za-z0-9_]*\b/g)) {
      if (/\b(class|module)\s+$/.test(text.slice(0, m.index))) continue;
      names.push(named(line, m.index, m[0], "unmarked", "type", `type\u0000${m[0]}`));
    }
    for (const m of text.matchAll(/(&?\.)([a-z_]\w*[!?]?)|(?<![.:\w@$])([a-z_]\w*[!?]?)(?=\()/g)) {
      const name = m[2] ?? m[3];
      if (RUBY_WORDS.has(name) || /\bdef\s+(self\.)?$/.test(text.slice(0, m.index))) continue;
      const receiver = m[1] && text.slice(0, m.index).match(/(?<![\w:])([A-Z][\w:]*)$/);
      const key = m[1] ? (receiver ? `call\u0000${receiver[1]}.${name}` : undefined) : `call\u0000${name}`;
      names.push(named(line, m.index + (m[1]?.length ?? 0), name, "unmarked", "call", key));
    }
  });
  return names;
}

const ELIXIR_WORDS = new Set(
  ("def defp defmacro defmacrop defmodule defstruct defimpl defprotocol defexception defdelegate defguard if unless " +
    "case cond with for fn do end else receive try rescue catch after raise quote unquote import alias require use " +
    "when in not and or").split(" ")
);

// The modules an Elixir source defines (nested ones by their full name: `Linkcheck.Report`), with each one's public
// functions, and every function the source defines (`def` and `defp`).
function elixirDefinitions(lines) {
  const modules = new Map();
  const functions = new Set();
  const stack = []; // [indent, full name] of the enclosing defmodules
  lines.forEach((text) => {
    const indent = text.search(/\S/);
    if (indent < 0) return;
    // a module closes at the first line no deeper than its `defmodule` (its `end`)
    while (stack.length && stack.at(-1)[0] >= indent) stack.pop();
    const module = text.match(/^\s*defmodule\s+([A-Z][\w.]*)/);
    if (module) {
      const full = stack.length ? `${stack.at(-1)[1]}.${module[1]}` : module[1];
      modules.set(full, new Set());
      stack.push([indent, full]);
      return;
    }
    const definition = text.match(/^\s*(def|defp|defmacro|defdelegate|defguard)\s+([a-z_]\w*[!?]?)/);
    if (definition) {
      functions.add(definition[2]);
      if (stack.length && definition[1] !== "defp") modules.get(stack.at(-1)[1]).add(definition[2]);
    }
  });
  return { modules, functions };
}

// Every module the workspace defines (dependencies and builds aside), read once and dropped when an Elixir file
// changes. Prefers open unsaved buffers over disk. ElixirLS can place neither the standard library (it ships no
// sources) nor anything before its first build.
let elixirWorkspace = null;
function elixirIndex() {
  elixirWorkspace ??= (async () => {
    const index = new Map();
    const openDocs = new Map(
      vscode.workspace.textDocuments
        .filter((d) => d.uri.scheme === "file" && /\.exs?$/.test(d.uri.fsPath))
        .map((d) => [d.uri.toString(), d])
    );
    const files = await vscode.workspace.findFiles("**/*.{ex,exs}", "**/{deps,_build,node_modules,.elixir_ls}/**");
    for (const uri of files) {
      const open = openDocs.get(uri.toString());
      let lines;
      if (open) {
        lines = maskedLines((line) => open.lineAt(line).text, open.lineCount, ELIXIR_SYNTAX);
      } else {
        let text;
        try {
          text = new TextDecoder().decode(await vscode.workspace.fs.readFile(uri));
        } catch {
          continue;
        }
        const raw = text.split(/\r?\n/);
        lines = maskedLines((line) => raw[line], raw.length, ELIXIR_SYNTAX);
      }
      for (const [name, functions] of elixirDefinitions(lines).modules) index.set(name, functions);
    }
    return index;
  })().catch(() => {
    elixirWorkspace = null;
    return new Map();
  });
  return elixirWorkspace;
}

// Elixir: calls (`Mod.f(`, `f(`) and struct literals (`%Mod{`), owned without lookups. A module name means what the
// file's aliases and nesting make it; a bare call is this file's function, an imported module's, or Kernel's.
// Modules stay grey-teal: a module is the namespace (as in Python), and the type is its struct.
async function elixirNames(lines) {
  const index = await elixirIndex();
  const here = elixirDefinitions(lines);
  const aliases = new Map();
  const imports = [];
  for (const text of lines) {
    const alias = text.match(/^\s*alias\s+([A-Z][\w.]*)(?:\.\{([^}]*)\})?(?:\s*,\s*as:\s*([A-Z]\w*))?/);
    if (alias) {
      const names = alias[2] ? alias[2].split(",").map((name) => `${alias[1]}.${name.trim()}`) : [alias[1]];
      for (const full of names) aliases.set(alias[3] ?? full.split(".").at(-1), full);
    }
    const imported = text.match(/^\s*import\s+([A-Z][\w.]*)/);
    if (imported) imports.push(imported[1]);
  }
  const enclosing = [...here.modules.keys()];
  // `Report` inside `defmodule Linkcheck` may be `Linkcheck.Report`: aliases first, then the enclosing modules.
  const resolve = (name) => {
    const [head, ...rest] = name.split(".");
    if (aliases.has(head)) return [aliases.get(head), ...rest].join(".");
    const nested = enclosing.map((module) => `${module}.${name}`).find((full) => here.modules.has(full) || index.has(full));
    return nested ?? name;
  };
  const moduleOwner = (full) => (here.modules.has(full) ? "local" : index.has(full) ? "project" : "external");
  const names = [];
  lines.forEach((text, line) => {
    if (/^\s*(alias|import|require|use)\s/.test(text)) return;
    const typespec = /^\s*@(spec|callback|type|typep|opaque)\b/.test(text);
    for (const m of text.matchAll(/\b([A-Z]\w*(?:\.[A-Z]\w*)*)\.([a-z_]\w*[!?]?)/g)) {
      const candidate = named(
        line,
        m.index + m[1].length + 1,
        m[2],
        typespec ? "alias" : "unmarked",
        typespec ? "type" : "call"
      );
      names.push({ ...candidate, owner: moduleOwner(resolve(m[1])) });
    }
    for (const m of text.matchAll(/(?<![.\w:@%])([a-z_]\w*[!?]?)(?=\()/g)) {
      const before = text.slice(0, m.index);
      if (ELIXIR_WORDS.has(m[1]) || /\b(def|defp|defmacro|defmacrop|defguard)\s+$/.test(before)) continue;
      if (typespec && /(::\s*|^\s*@\w+\s+)$/.test(before)) continue;
      const from = imports.map(resolve).find((module) => index.get(module)?.has(m[1]));
      const owner = here.functions.has(m[1]) ? "local" : from ? moduleOwner(from) : "external";
      names.push({ ...named(line, m.index, m[1], "unmarked", "call"), owner });
    }
    for (const m of text.matchAll(/%([A-Z]\w*(?:\.[A-Z]\w*)*)\{/g)) {
      const name = m[1].split(".").at(-1);
      const candidate = named(line, m.index + 1 + m[1].length - name.length, name, "alias", "type");
      names.push({ ...candidate, owner: moduleOwner(resolve(m[1])) });
    }
  });
  return names;
}

// Is the name at `char` a member (`obj.name`)? A spread (`...name`) is not.
const memberAt = (text, char) => text[char - 1] === "." && text.slice(char - 3, char) !== "...";

// Names a declaration binds in scope (a member declaration doesn't: `obj.save` is not the `save` declared here).
const LEXICAL = new Set(["function", "class", "interface", "type", "enum", "namespace", "variable", "parameter"]);
const ES_LADDERS = { function: "call", method: "call", class: "type", interface: "type", type: "type", enum: "type" };

// TypeScript and JavaScript (one server) send no ownership modifiers: only `defaultLibrary` for lib.d.ts names (the
// theme's external step already) and `local` for names declared inside a function. Every other call or type use is
// looked up, unless this file declares it. A name the imports bind means the same thing everywhere in the file, and so
// does a member of one (`z.object`: an external import's members are external, with no lookup of their own). JSX tag
// names get no tokens at all, so imported components are found in the text; nor do names on import lines, which take
// the colour of their uses. Some names get the wrong kind and are given their real role: see `callableValues` and
// `moduleObjects`.
function ecmascript(tokens, textOf, lineOf, lineCount, { jsx }) {
  const { bindings, importLines, importNames } = esImportBindings(lineOf, lineCount);
  const declared = new Set(
    tokens.filter((token) => token.modifiers.includes("declaration") && LEXICAL.has(token.type)).map(textOf)
  );
  const head = (name, line, char) => ({
    key: `name\u0000${name}\u0000${bindings.get(name)}`,
    token: { line, char, length: name.length, type: "import", modifiers: [] },
  });
  // Shared lookup for a name at `char`, null when it is this file's (no lookup needed).
  const shared = (name, line, char) => {
    const receiver = lineOf(line).slice(0, char).match(/(?<![\w$.])([A-Za-z_$][\w$]*)((?:\.[A-Za-z_$][\w$]*)*)\.$/);
    if (receiver) {
      if (!bindings.has(receiver[1])) return {};
      return {
        key: `member\u0000${receiver[1]}${receiver[2]}.${name}\u0000${bindings.get(receiver[1])}`,
        module: head(receiver[1], line, char - receiver[0].length),
      };
    }
    if (memberAt(lineOf(line), char) || lineOf(line)[char - 1] === "#") return {};
    if (bindings.has(name)) return { key: head(name, line, char).key };
    return declared.has(name) ? null : { key: `global\u0000${name}` };
  };
  const candidates = tokens.flatMap((token) => {
    // `as const` arrives as a type named `const`, a reserved word no type can have
    if (token.type === "type" && textOf(token) === "const") return [{ token, kind: "role", ladder: "keyword" }];
    const ladder = ES_LADDERS[token.type];
    if (!ladder || importLines.has(token.line)) return [];
    if (["declaration", "defaultLibrary", "local"].some((modifier) => token.modifiers.includes(modifier))) return [];
    const share = shared(textOf(token), token.line, token.char);
    return share ? [{ token, kind: "unmarked", ladder, ...share }] : [];
  });
  candidates.push(
    ...constants(tokens, textOf),
    ...callableValues(tokens, textOf, lineOf, lineCount),
    ...moduleObjects(tokens, textOf, lineOf, bindings, declared)
  );
  // `<Button`, `</Card.Header`: an imported component, where `<` can't be a comparison or a type argument.
  for (let line = 0; jsx && line < lineCount; line++) {
    if (importLines.has(line) || /^\s*(\/\/|\/?\*)/.test(lineOf(line))) continue;
    for (const tag of lineOf(line).matchAll(/<(\/?)([A-Z][\w$]*)((?:\.[\w$]+)*)(?=[\s/>]|$)/g)) {
      const before = lineOf(line).slice(0, tag.index).trimEnd();
      if (!bindings.has(tag[2])) continue;
      if (before && !/[([{,;:?!&|=>}]$/.test(before) && !/\b(return|yield|default|await)$/.test(before)) continue;
      const { key, token } = head(tag[2], line, tag.index + 1 + tag[1].length);
      token.length = tag[2].length + tag[3].length;
      candidates.push({ token, kind: "unmarked", ladder: "type", key });
    }
  }
  // A name on an import line takes the colour of its uses: the same lookup for a call or type, the module colour for
  // a namespace, the constant colour for a constant. An unused one stays as it is (VS Code fades it).
  for (const { line, char, length, local } of importNames) {
    const token = { line, char, length, type: "import", modifiers: [] };
    const { key } = head(local, line, char);
    const use = candidates.find((c) => c.key === key && c.kind === "unmarked");
    const usedAs = (kind, ladder) => candidates.some((c) => c.kind === kind && c.ladder === ladder && textOf(c.token) === local);
    if (use) candidates.push({ token, kind: "unmarked", ladder: use.ladder, key });
    else if (usedAs("role", "module") || tokens.some((t) => t.type === "namespace" && textOf(t) === local)) {
      candidates.push({ token, kind: "role", ladder: "module" });
    } else if (usedAs("constant", "value")) candidates.push({ token, kind: "constant", ladder: "value" });
  }
  return candidates;
}

// The server calls anything with a call signature a function, so a parameter or variable that holds one (`callback`,
// `const report = console.log`) looks like a function definition. In Python they are parameters and variables, and so
// they are here: every name whose declarations are all callable values takes its parameter or variable colour. A
// declaration is a function when it says `function`, or assigns an arrow or function expression.
const FUNCTION_VALUE = /^\s*(?::.*?)?(?<![=!<>])=(?![=>])\s*(?:async\s+)?(?:function\b|\(|<|[A-Za-z_$][\w$]*\s*=>)/;
function isVariableBinding(lineOf, token) {
  const before = lineOf(token.line).slice(0, token.char);
  if (/\b(const|let|var)\s+[^=]*$/.test(before)) return true;
  if (!/^\s*$/.test(before)) return false;
  for (let line = token.line - 1; line >= Math.max(0, token.line - 20); line--) {
    const text = lineOf(line);
    if (/\b(const|let|var)\s*[{[]/.test(text)) return true;
    if (/[;)=>]|\bfunction\b/.test(text)) return false;
  }
  return false;
}
function callableValues(tokens, textOf, lineOf, lineCount) {
  const roles = new Map();
  for (const token of tokens) {
    if (token.type !== "function" || !token.modifiers.includes("declaration")) continue;
    const before = lineOf(token.line).slice(0, token.char);
    // `const f =` with the value on the next line
    const nextLine = token.line + 1 < lineCount ? lineOf(token.line + 1) : "";
    const after = `${lineOf(token.line).slice(token.char + token.length)} ${nextLine}`;
    const variable = isVariableBinding(lineOf, token);
    const role =
      /\bfunction\*?\s*$/.test(before) || (variable && FUNCTION_VALUE.test(after))
        ? null
        : variable ? "variable" : "parameter";
    roles.set(textOf(token), roles.has(textOf(token)) && roles.get(textOf(token)) !== role ? null : role);
  }
  return tokens.flatMap((token) => {
    const role = token.type === "function" && roles.get(textOf(token));
    if (!role || memberAt(lineOf(token.line), token.char)) return [];
    const declaration = role === "parameter" && token.modifiers.includes("declaration");
    return [{ token, kind: "role", ladder: declaration ? "parameterDeclaration" : role }];
  });
}

// Objects used as modules, as Python's are: a namespace import (`import * as path`: the server reports a plain
// variable) and, where it is the receiver of a member, a global the file neither declares nor imports (`process.argv`;
// lib.d.ts globals like `console` arrive as `variable.defaultLibrary`, which the theme colours itself).
function moduleObjects(tokens, textOf, lineOf, bindings, declared) {
  return tokens
    .filter((token) => {
      if (token.type !== "variable") return false;
      if (["declaration", "local", "defaultLibrary"].some((modifier) => token.modifiers.includes(modifier))) return false;
      const name = textOf(token);
      if (bindings.has(name)) return bindings.get(name).endsWith("#*");
      return !declared.has(name) && lineOf(token.line)[token.char + token.length] === ".";
    })
    .map((token) => ({ token, kind: "role", ladder: "module" }));
}

// What a JS/TS file's import statements bind (and the lines they take): `import X from "m"` → X: "m#default",
// `import { a as b } from "m"` → b: "m#a", `import * as ns from "m"` → ns: "m#*" (`type` imports alike). Also where
// each bound name is written (`importNames`, with the name it binds: both `a` and `b` in `a as b`).
// Strip a trailing `//` comment outside string quotes (preserves URL imports like `"https://..."`).
function stripLineComment(text) {
  let quote = null;
  for (let i = 0; i < text.length; i++) {
    if (quote) {
      if (text[i] === "\\") i++;
      else if (text[i] === quote) quote = null;
    } else if (text[i] === '"' || text[i] === "'") {
      quote = text[i];
    } else if (text[i] === "/" && text[i + 1] === "/") {
      return text.slice(0, i);
    }
  }
  return text;
}

const IMPORT_WORDS = new Set(["import", "type", "typeof", "as", "from", "default"]);
function esImportBindings(lineOf, lineCount) {
  const bindings = new Map();
  const importLines = new Set();
  for (let line = 0; line < lineCount; line++) {
    if (!/^\s*import[\s{*]/.test(lineOf(line))) continue;
    importLines.add(line);
    let statement = stripLineComment(lineOf(line));
    while (
      line + 1 < lineCount &&
      !/^\s*import\s*["']/.test(statement) &&
      !/=/.test(statement) &&
      (/\{[^}]*$/.test(statement) ||
        (!/\bfrom\s*["']/.test(statement) &&
          (/^\s*from\s*["']/.test(lineOf(line + 1)) || /^\s*import(?:\s+type)?\s*$/.test(statement))))
    ) {
      statement = `${statement} ${stripLineComment(lineOf(++line))}`;
      importLines.add(line);
    }
    const from = statement.match(/^\s*import\s+(?:type\s+)?(.*?)\s*\bfrom\s*["']([^"']*)["']/);
    if (!from) continue;
    const [, clause, source] = from;
    for (const part of clause.match(/\{([^}]*)\}/)?.[1].split(",") ?? []) {
      const [name, alias] = part.trim().replace(/^type\s+/, "").split(/\s+as\s+/);
      if (name) bindings.set(alias ?? name, `${source}#${name}`);
    }
    for (const part of clause.replace(/\{[^}]*\}/, "").split(",")) {
      const namespace = part.trim().match(/^\*\s+as\s+([\w$]+)$/);
      if (namespace) bindings.set(namespace[1], `${source}#*`);
      else if (/^[\w$]+$/.test(part.trim())) bindings.set(part.trim(), `${source}#default`);
    }
  }
  const importNames = [];
  for (const line of importLines) {
    const clause = stripLineComment(lineOf(line)).split(/\bfrom\s*["']/)[0];
    for (const word of clause.matchAll(/([A-Za-z_$][\w$]*)(\s+as\s+)([A-Za-z_$][\w$]*)|[A-Za-z_$][\w$]*/g)) {
      const names = word[1]
        ? [
            ...(IMPORT_WORDS.has(word[1]) ? [] : [{ char: word.index, name: word[1], local: word[3] }]),
            { char: word.index + word[1].length + word[2].length, name: word[3], local: word[3] },
          ]
        : IMPORT_WORDS.has(word[0]) ? [] : [{ char: word.index, name: word[0], local: word[0] }];
      for (const { char, name, local } of names) {
        if (bindings.has(local)) importNames.push({ line, char, length: name.length, local });
      }
    }
  }
  return { bindings, importLines, importNames };
}

// What a Python file's import statements bind (and the lines they take): name → what it's bound to (`import a.b as c` → c: "a.b",
// `import a.b` → a: "a", `from .m import x as y` → y: ".m.x"), or null when two statements bind it differently (a
// local import shadowing a module-level one): then the name means different things in different places.
function importBindings(lineOf, lineCount) {
  const bindings = new Map();
  const importLines = new Set();
  const bind = (name, source) =>
    bindings.set(name, bindings.has(name) && bindings.get(name) !== source ? null : source);
  for (let line = 0; line < lineCount; line++) {
    if (!/^\s*(from\s+\S+\s+)?import\s/.test(lineOf(line))) continue;
    importLines.add(line);
    let statement = lineOf(line).replace(/#.*/, "");
    const continued = () => /\\\s*$/.test(statement) || (statement.includes("(") && !statement.includes(")"));
    while (continued() && line + 1 < lineCount) {
      statement = `${statement.replace(/\\\s*$/, "")} ${lineOf(++line).replace(/#.*/, "")}`;
      importLines.add(line);
    }
    const from = statement.match(/^\s*from\s+(\S+)\s+import\s+(.*)$/);
    for (const part of (from ? from[2] : statement.replace(/^\s*import\s+/, "")).replace(/[()]/g, "").split(",")) {
      const [path, alias] = part.trim().split(/\s+as\s+/);
      if (!path) continue;
      if (from) bind(alias ?? path, `${from[1]}${from[1].endsWith(".") ? "" : "."}${path}`);
      else bind(alias ?? path.split(".")[0], alias ? path : path.split(".")[0]);
    }
  }
  return { bindings, importLines };
}

// `Name = A | B[C, None]` on one line: the right-hand side holds only type names (at least one) and type punctuation.
function assignsOnlyTypes(tokens, index, lineOf) {
  const declared = tokens[index];
  const rest = lineOf(declared.line).slice(declared.char + declared.length);
  if (!/^\s*=\s*[\w\s|.\[\],]+?\s*(#.*)?$/.test(rest)) return false;
  const right = tokens.filter((token) => token.line === declared.line && token.char > declared.char);
  const isType = (token) =>
    ["class", "enum", "type"].includes(token.type) || (token.type === "variable" && token.modifiers.includes("typeHint"));
  return right.some(isType) && right.every((token) => isType(token) || ["module", "builtinConstant"].includes(token.type));
}

// Path segments that mean "installed here, not written here", even inside a workspace folder.
// Virtualenvs named `env/` are already caught by `site-packages`/`dist-packages`; ecosystem build/dep folders
// (`vendor`, `deps`, `_build`, `target`) are scoped to their languages so a project's own `src/env/` or `target/`
// isn't hidden in other languages.
const INSTALLED = /[\\/](\.?venv|site-packages|dist-packages|node_modules|typeshed[^\\/]*|\.tox|\.nox|\.bundle)[\\/]/;
const ECOSYSTEM_INSTALLED = {
  go: /[\\/]vendor[\\/]/,
  php: /[\\/]vendor[\\/]/,
  ruby: /[\\/]vendor[\\/]/,
  elixir: /[\\/](deps|_build)[\\/]/,
  rust: /[\\/]target[\\/]/,
  java: /[\\/]target[\\/]/,
};
const EXT_ECOSYSTEM = { go: "go", php: "php", rb: "ruby", ex: "elixir", exs: "elixir", rs: "rust", java: "java" };
function isInstalled(fsPath, languageId) {
  const eco = languageId ?? EXT_ECOSYSTEM[fsPath.split(".").at(-1)];
  return INSTALLED.test(fsPath) || Boolean(ECOSYSTEM_INSTALLED[eco]?.test(fsPath));
}

const decorations = Object.fromEntries(
  [
    "projectCall",
    "externalCall",
    "projectType",
    "externalType",
    "localType",
    "typeDeclaration",
    "constant",
    "module",
    "parameterDeclaration",
    "parameter",
    "variable",
    "keyword",
    "declarationKeyword",
    "dunder",
    "punctuation",
  ].map((name) => [
    name,
    vscode.window.createTextEditorDecorationType({ color: new vscode.ThemeColor(`serpentineDark.ownership.${name}`) }),
  ])
);

const UNKNOWN_IS_EXTERNAL = new Set(["python", "typescript", "typescriptreact", "javascript", "javascriptreact", "html"]);

// Per document, keyed by its URI string; all dropped when the document closes:
//   lookups     definition lookups by the token's line text and column, so unchanged lines stay cached across edits;
//               least recently used first, capped at the latest paint's names + LOOKUP_SLACK, so undo is still a hit
//   painted     the last decoration ranges and the document version they were computed for
//   generations bumped by every paint, so an older paint (or its retry loop) stops instead of running alongside
//   outlines    the names the document defines; when they change, lookups pointing into it are dropped
const LOOKUP_SLACK = 1000;
const lookups = new Map();
const painted = new Map();
const generations = new Map();
const outlines = new Map();
const pending = new Map();
const settled = new Set();
const log = vscode.window.createOutputChannel("Serpentine Dark Ownership");

// Every language server request goes through here, counted for the stats hook. Writes are debounced (50 ms) and
// flushed alongside `writeStats` and on disposal so audits don't pay thousands of synchronous disk writes while still
// capturing non-painting work (like hidden outline checks).
const requests = {};
let requestsTimer;
let statsCache = null;
let statsCacheFile = null;
function writeAtomic(file, content) {
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, content);
  fs.renameSync(tmp, file);
}
function flushRequests() {
  clearTimeout(requestsTimer);
  requestsTimer = undefined;
  const file = process.env.SERPENTINE_DARK_OWNERSHIP_STATS;
  if (file) writeAtomic(`${file}.requests`, JSON.stringify(requests));
}
function request(command, ...args) {
  requests[command] = (requests[command] ?? 0) + 1;
  if (process.env.SERPENTINE_DARK_OWNERSHIP_STATS && !requestsTimer) {
    requestsTimer = setTimeout(flushRequests, 50);
  }
  return vscode.commands.executeCommand(command, ...args);
}

// The theme in use: with auto-detect on, VS Code picks the preferred theme for the OS colour scheme.
function serpentineDarkActive() {
  const workbench = vscode.workspace.getConfiguration("workbench");
  if (vscode.workspace.getConfiguration("window").get("autoDetectColorScheme")) {
    const kind = vscode.window.activeColorTheme.kind;
    const dark = kind === vscode.ColorThemeKind.Dark || kind === vscode.ColorThemeKind.HighContrast;
    return workbench.get(dark ? "preferredDarkColorTheme" : "preferredLightColorTheme") === THEME;
  }
  return workbench.get("colorTheme") === THEME;
}

function enabled() {
  return serpentineDarkActive() && vscode.workspace.getConfiguration("serpentineDark.ownership").get("enabled", true);
}

function ownerOfUri(target, document) {
  if (target.toString() === document.uri.toString()) return "local";
  const project =
    target.scheme === "file" &&
    !isInstalled(target.fsPath, document.languageId) &&
    vscode.workspace.getWorkspaceFolder(target) !== undefined;
  return project ? "project" : "external";
}

async function semanticTokens(uri) {
  const legend = await request("vscode.provideDocumentSemanticTokensLegend", uri);
  const tokens = await request("vscode.provideDocumentSemanticTokens", uri);
  if (!legend || !tokens?.data?.length) return null;
  const decoded = [];
  let line = 0;
  let char = 0;
  for (let i = 0; i < tokens.data.length; i += 5) {
    const [dLine, dChar, length, typeIndex, modifierBits] = tokens.data.subarray(i, i + 5);
    line += dLine;
    char = dLine ? dChar : char + dChar;
    decoded.push({
      line,
      char,
      length,
      type: legend.tokenTypes[typeIndex],
      modifiers: legend.tokenModifiers.filter((_, bit) => Math.floor(modifierBits / 2 ** bit) % 2),
    });
  }
  return { legend, tokens: decoded };
}

// Pylance can return several definitions: an override comes after the base it overrides (`clf.forward` → torch's
// `nn.Module.forward`, then yours). The nearest owner wins: if any definition is yours, so is the call.
const NEAREST = ["local", "project", "external"];

// The owner of `token` (null when nothing defines it), from the document's `cache` or a new lookup, which then moves to the cache's recent end.
// An entry keeps the files its definitions are in (`targets`, empty while in flight) so a change to one drops it.
// Unless the candidate shares its lookup, the key is the token's line text and column.
function ownerOf(document, token, cache, key = `${document.lineAt(token.line).text}\u0000${token.char}`) {
  let entry = cache.get(key);
  if (entry) {
    cache.delete(key);
  } else {
    entry = { targets: [] };
    const position = new vscode.Position(token.line, token.char);
    entry.owner = request("vscode.executeDefinitionProvider", document.uri, position).then(
      (found) => {
        const targets = (found ?? []).map((location) => location.targetUri ?? location.uri);
        entry.targets = targets.map(String);
        const verdicts = targets.map((target) => ownerOfUri(target, document));
        return NEAREST.find((owner) => verdicts.includes(owner)) ?? null;
      },
      () => {
        if (cache.get(key) === entry) cache.delete(key);
        return null;
      }
    );
  }
  cache.set(key, entry);
  return entry.owner;
}

// Names other files can reach: module level and class members, not a function's locals (typing in a body is no change).
const outlineOf = (symbols, prefix = "") =>
  (symbols ?? []).flatMap((symbol) => [
    `${prefix}${symbol.name}:${symbol.kind}`,
    ...(symbol.kind === vscode.SymbolKind.Class ? outlineOf(symbol.children, `${prefix}${symbol.name}.`) : []),
  ]);

// Has `document` started or stopped defining a name (or changed one's kind) since last asked? The first answer is a
// baseline when taken before any edit (`firstIsChange` false: a paint); after an edit nothing says what the document
// defined before, so it counts as a change. No answer (server not ready) counts as none.
async function definitionsChanged(document, firstIsChange) {
  const symbols = await request("vscode.executeDocumentSymbolProvider", document.uri);
  if (!symbols) return false;
  const uri = document.uri.toString();
  const outline = outlineOf(symbols).join("\n");
  const changed = outlines.has(uri) ? outlines.get(uri) !== outline : firstIsChange;
  outlines.set(uri, outline);
  return changed;
}

// Drop the lookups whose definitions are in one of `uris`; returns the documents that lost any.
function forget(uris) {
  const affected = new Set();
  for (const [uri, cache] of lookups) {
    for (const [key, entry] of cache) {
      if (entry.targets.some((target) => uris.has(target))) {
        cache.delete(key);
        affected.add(uri);
      }
    }
  }
  affected.forEach((uri) => painted.delete(uri));
  return affected;
}

// Run `work` over `items` with at most `limit` in flight; definition lookups queue behind Pylance's analysis.
async function pooled(items, limit, work) {
  const results = new Array(items.length);
  let next = 0;
  const lanes = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await work(items[index]);
    }
  });
  await Promise.all(lanes);
  return results;
}

const editorsOf = (document) => vscode.window.visibleTextEditors.filter((editor) => editor.document === document);

function apply(editor, ranges) {
  for (const name of Object.keys(decorations)) editor.setDecorations(decorations[name], ranges?.[name] ?? []);
}

const rangeOf = (token) => new vscode.Range(token.line, token.char, token.line, token.char + token.length);

// Paints every visible editor of `document`. Returns false when the language server has no tokens yet, so the caller
// retries; `isCurrent()` turns false once a newer paint of the document has started, and this one then stops.
async function paint(document, isCurrent, lastTry) {
  const textual = TEXT_LANGUAGES[document.languageId];
  const candidatesOf = textual ?? LANGUAGES[document.languageId];
  if (!candidatesOf || document.uri.scheme !== "file") return true;
  const uri = document.uri.toString();
  if (!enabled()) {
    painted.delete(uri);
    editorsOf(document).forEach((editor) => apply(editor, null));
    return true;
  }
  const version = document.version;
  const started = Date.now();
  // A text language has no tokens to wait for: whether its server is ready shows in the lookups (below).
  const semantic = textual ? null : await semanticTokens(document.uri);
  // Edited meanwhile: these tokens no longer fit the text, and the edit has scheduled a newer paint.
  if (!isCurrent() || document.version !== version) return true;
  if (!textual && !semantic) return false;
  const lineOf = (line) => document.lineAt(line).text;
  const textOf = (token) => lineOf(token.line).slice(token.char, token.char + token.length);
  const candidates = textual
    ? await textual(lineOf, document.lineCount)
    : candidatesOf(semantic.tokens, textOf, lineOf, document.lineCount, semantic.legend);
  // Its own definitions changed (an alias moved out, an override deleted): unchanged lines' lookups may be stale here,
  // and in other documents that point into this one.
  if (await definitionsChanged(document, false)) {
    const affected = forget(new Set([uri]));
    affected.delete(uri);
    repaint(affected);
  }
  if (!isCurrent()) return true;
  if (!lookups.has(uri)) lookups.set(uri, new Map());
  const cache = lookups.get(uri);
  // A name nothing defines: for Pylance and the TS server, something they know but can't place (external, measured on
  // the corpus); elsewhere a server still parsing (cpptools answers empty until it has), or, found in the text, maybe
  // not a name at all: left as it is. So too for the other Pyright builds, which nothing has measured.
  const placed =
    UNKNOWN_IS_EXTERNAL.has(document.languageId) &&
    (document.languageId !== "python" || marksLibrary(semantic.legend));
  const unknown = placed ? "external" : null;
  const owner = async (token, key) => (await ownerOf(document, token, cache, key)) ?? unknown;
  // cpptools answers a definition request with nothing while another is in flight: one at a time there.
  const lanes = ["c", "cpp", "cuda-cpp"].includes(document.languageId) ? 1 : 8;
  const verdicts = await pooled(candidates, lanes, async (c) => {
    if (!isCurrent()) return null;
    if (["aliasDeclaration", "constant", "role"].includes(c.kind)) return "local";
    if (c.owner !== undefined) return c.owner;
    if (c.module && (await owner(c.module.token, c.module.key)) === "external") return "external";
    return owner(c.token, c.key);
  });
  // Most lookups found nothing: the server is still indexing. Forget the empty answers and try again.
  let lookedUpCount = 0;
  const unanswered = [];
  candidates.forEach((c, index) => {
    if (["aliasDeclaration", "constant", "role"].includes(c.kind) || c.owner !== undefined) return;
    lookedUpCount++;
    if (verdicts[index] === null) unanswered.push(c);
  });
  if (unknown === null && lookedUpCount && unanswered.length > lookedUpCount / 2 && !lastTry) {
    candidates.forEach((c) => cache.delete(c.key ?? `${lineOf(c.token.line)}\u0000${c.token.char}`));
    return false;
  }
  // An unanswered lookup isn't kept: the next paint (servers settling, an edit) asks again.
  if (unknown === null) {
    unanswered.forEach((c) => cache.delete(c.key ?? `${lineOf(c.token.line)}\u0000${c.token.char}`));
  }
  for (const key of cache.keys()) {
    if (cache.size <= candidates.length + LOOKUP_SLACK) break;
    cache.delete(key);
  }
  if (!isCurrent() || document.version !== version || !enabled()) return true;
  const ranges = Object.fromEntries(Object.keys(decorations).map((name) => [name, []]));
  candidates.forEach((c, index) => {
    const decoration = PAINT[c.kind][c.ladder][verdicts[index]];
    if (decoration) ranges[decoration].push(rangeOf(c.token));
  });
  painted.set(uri, { version, ranges });
  editorsOf(document).forEach((editor) => apply(editor, ranges));
  log.appendLine(
    `${vscode.workspace.asRelativePath(document.uri)}: ${candidates.length} names, ` +
      Object.entries(ranges).map(([name, list]) => `${name} ${list.length}`).join(", ") +
      `, ${Date.now() - started} ms`
  );
  const targetsOf = (c) => cache.get(c.key ?? `${lineOf(c.token.line)}\u0000${c.token.char}`)?.targets ?? [];
  writeStats(document, candidates, verdicts, textOf, Date.now() - started, targetsOf);
  return true;
}

// Audit hook: with SERPENTINE_DARK_OWNERSHIP_STATS=<file>, record what was classified and how long it took.
// Keeps the object in memory (seeded from disk once per path) to avoid O(files^2) read-parse-rewrite I/O on walks.
function writeStats(document, candidates, verdicts, textOf, ms, targetsOf) {
  const file = process.env.SERPENTINE_DARK_OWNERSHIP_STATS;
  if (!file) return;
  if (statsCacheFile !== file) {
    statsCacheFile = file;
    statsCache = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
  }
  statsCache[document.uri.fsPath] = {
    ms,
    paints: [...(statsCache[document.uri.fsPath]?.paints ?? []), ms],
    names: candidates.map((c, index) => ({
      line: c.token.line + 1,
      text: textOf(c.token),
      type: [c.token.type, ...c.token.modifiers].join("."),
      kind: c.kind,
      owner: verdicts[index],
      paint: PAINT[c.kind][c.ladder][verdicts[index]] ?? null,
      targets: targetsOf(c).map((target) => target.replace(/^file:\/\/.*\/samples\//, "samples/")),
    })),
  };
  writeAtomic(file, JSON.stringify(statsCache, null, 1));
  flushRequests();
}

// Pylance answers with no tokens until its first analysis finishes, so retry a fresh document for up to a minute.
// Each call takes a new generation; an older loop sees that and stops.
async function paintWhenReady(document) {
  const uri = document.uri.toString();
  const generation = (generations.get(uri) ?? 0) + 1;
  generations.set(uri, generation);
  const isCurrent = () => generations.get(uri) === generation;
  for (let attempt = 0; attempt < 60 && isCurrent(); attempt++) {
    if (await paint(document, isCurrent, attempt === 59)) break;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  // rust-analyzer and Roslyn send tokens before their project has loaded (library names arrive as plain variables
  // or unresolved): paint again as they settle on first open. Subsequent edits skip the settling loop.
  if (!SETTLING.has(document.languageId) || settled.has(uri)) return;
  settled.add(uri);
  for (const delay of [5000, 15000, 40000]) {
    await new Promise((resolve) => setTimeout(resolve, delay));
    if (!isCurrent() || !editorsOf(document).length) return;
    await paint(document, isCurrent, true);
  }
}
const SETTLING = new Set(["rust", "go", "java", "csharp", "c", "cpp", "cuda-cpp"]);

// Paint (or check the outline of) a document after `delay` ms, replacing whatever was scheduled for it.
function schedule(document, delay, work = paintWhenReady) {
  const uri = document.uri.toString();
  clearTimeout(pending.get(uri));
  pending.set(uri, setTimeout(() => work(document), delay));
}

const visibleDocuments = () => new Set(vscode.window.visibleTextEditors.map((editor) => editor.document));

// Repaint the visible documents among `uris`.
function repaint(uris) {
  visibleDocuments().forEach((document) => uris.has(document.uri.toString()) && schedule(document, 0));
}

// Elixir resolves from source rather than `lookups`, so module changes repaint visible Elixir tabs directly.
function repaintElixir(excludeUri) {
  visibleDocuments().forEach((document) => {
    if (document.languageId === "elixir" && document.uri.toString() !== excludeUri) schedule(document, 0);
  });
}

// An edited document nobody is looking at: if its definitions changed, repaint the visible ones that point into it.
async function checkOutline(document) {
  if (await definitionsChanged(document, true)) repaint(forget(new Set([document.uri.toString()])));
}

exports.activate = (context) => {
  const repaintAll = () => visibleDocuments().forEach((document) => schedule(document, 0));
  // Files changed on disk while not open here (git checkout, another tool). Open ones arrive as edits, and a save
  // changes no text, so saving costs nothing.
  const changed = new Set();
  let elixirDirty = false;
  let flush;
  const onDiskChange = (uri) => {
    const key = uri.toString();
    const open = vscode.workspace.textDocuments.some((document) => document.uri.toString() === key);
    if (open || isInstalled(uri.fsPath)) return;
    if (/\.exs?$/.test(uri.fsPath)) {
      elixirWorkspace = null;
      elixirDirty = true;
    }
    changed.add(key);
    clearTimeout(flush);
    flush = setTimeout(() => {
      repaint(forget(changed));
      changed.clear();
      if (elixirDirty) {
        elixirDirty = false;
        repaintElixir();
      }
    }, 1000);
  };
  const watcher = vscode.workspace.createFileSystemWatcher(
    "**/*.{py,pyi,ts,tsx,mts,cts,js,jsx,mjs,cjs,rs,go,java,cs,c,h,cc,cpp,cxx,hpp,hh,hxx,inl,cu,cuh,php,rb,ex,exs}"
  );
  context.subscriptions.push(
    log,
    ...Object.values(decorations),
    watcher,
    watcher.onDidCreate(onDiskChange),
    watcher.onDidChange(onDiskChange),
    watcher.onDidDelete(onDiskChange),
    {
      dispose() {
        flushRequests();
        clearTimeout(flush);
        pending.forEach(clearTimeout);
        pending.clear();
        generations.clear();
        settled.clear();
      },
    },
    // A tab coming back is a new editor without decorations: reapply the last result if the text hasn't changed since.
    vscode.window.onDidChangeVisibleTextEditors((editors) =>
      editors.forEach((editor) => {
        const last = painted.get(editor.document.uri.toString());
        if (last?.version === editor.document.version && enabled()) apply(editor, last.ranges);
        else schedule(editor.document, 100);
      })
    ),
    // A visible document repaints (which checks its outline first); a hidden one only has its outline checked.
    // No content changes means only the dirty flag flipped (a save): nothing to do.
    vscode.workspace.onDidChangeTextDocument(({ document, contentChanges }) => {
      const language = LANGUAGES[document.languageId] ?? TEXT_LANGUAGES[document.languageId];
      if (!contentChanges.length || !language || document.uri.scheme !== "file") return;
      if (document.languageId === "elixir") {
        elixirWorkspace = null;
        if (editorsOf(document).length) {
          schedule(document, 500, async (doc) => {
            await paintWhenReady(doc);
            repaintElixir(doc.uri.toString());
          });
        } else {
          schedule(document, 500, () => repaintElixir());
        }
        return;
      }
      if (editorsOf(document).length) schedule(document, 500);
      else schedule(document, 500, checkOutline);
    }),
    vscode.workspace.onDidCloseTextDocument((document) => {
      const uri = document.uri.toString();
      clearTimeout(pending.get(uri));
      for (const state of [pending, lookups, painted, generations, outlines, settled]) state.delete(uri);
    }),
    vscode.window.onDidChangeActiveColorTheme(repaintAll),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (
        event.affectsConfiguration("serpentineDark.ownership") ||
        event.affectsConfiguration("workbench.colorTheme") ||
        event.affectsConfiguration("workbench.preferredDarkColorTheme") ||
        event.affectsConfiguration("workbench.preferredLightColorTheme") ||
        event.affectsConfiguration("window.autoDetectColorScheme")
      ) {
        repaintAll();
      }
    })
  );
  repaintAll();
};
