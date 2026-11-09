#!/usr/bin/env python3
"""Resolve each semantic token combo to the theme rule VS Code would pick (selector scoring as in
tokenClassificationRegistry: language +10, type match +100-depth, each modifier +100; all selector modifiers required).

    resolve.py THEME TOKENS [PROVIDER_PACKAGE_JSON] [--lang python]

The provider's package.json (Pylance, rust-analyzer, ...) supplies its custom token types' supertypes and its
semanticTokenScopes fallbacks; without it only VS Code's standard types are known (enough for TypeScript)."""
import collections, json, sys

args = sys.argv[1:]
LANG = args.pop(args.index("--lang") + 1) if "--lang" in args else "python"
if "--lang" in args:
    args.remove("--lang")
THEME, TOKENS, *PROVIDER = args
theme = json.load(open(THEME))
rules = theme["semanticTokenColors"]
provider = json.load(open(PROVIDER[0]))["contributes"] if PROVIDER else {}
SUPER = {t["id"]: t.get("superType") for t in provider.get("semanticTokenTypes", [])}
PY_SCOPES = {}
for entry in provider.get("semanticTokenScopes", []):
    if entry.get("language") in (None, LANG):
        PY_SCOPES.update(entry["scopes"])
DEFAULT_SCOPES = {"namespace": "entity.name.namespace", "type": "entity.name.type", "class": "entity.name.type.class",
                  "enum": "entity.name.type.enum", "typeParameter": "entity.name.type.parameter",
                  "function": "entity.name.function", "method": "entity.name.function.member",
                  "variable": "variable.other.readwrite", "parameter": "variable.parameter",
                  "property": "variable.other.property", "enumMember": "variable.other.enummember",
                  "decorator": "entity.name.decorator"}


def hierarchy(t):
    out = [t]
    while SUPER.get(out[-1]):
        out.append(SUPER[out[-1]])
    return out


def parse(sel):
    lang = None
    if ":" in sel:
        sel, lang = sel.split(":")
    t, *mods = sel.split(".")
    return t, mods, lang


def score(sel, t, mods):
    st, smods, lang = parse(sel)
    s = 0
    if lang is not None:
        if lang != LANG:
            return -1
        s += 10
    if st != "*":
        h = hierarchy(t)
        if st not in h:
            return -1
        s += 100 - h.index(st)
    if any(m not in mods for m in smods):
        return -1
    return s + 100 * len(smods)


def best(table, t, mods):
    scored = [(score(sel, t, mods), sel) for sel in table]
    scored = [x for x in scored if x[0] >= 0]
    return max(scored) if scored else None


def textmate_colour(scope):
    """Most specific single-scope tokenColors match (prefix on dot boundaries)."""
    found = None
    for rule in theme["tokenColors"]:
        fg = rule["settings"].get("foreground")
        if not fg:
            continue
        for sel in (rule["scope"] if isinstance(rule["scope"], list) else [rule["scope"]]):
            if " " in sel:
                continue
            if scope == sel or scope.startswith(sel + "."):
                if found is None or len(sel) >= len(found[0]):
                    found = (sel, fg)
    return found


tokens = json.load(open(TOKENS))
combos = collections.OrderedDict()
for toks in tokens.values():
    for tok in toks or []:
        key = (tok["type"], tuple(sorted(tok["modifiers"])))
        entry = combos.setdefault(key, {"n": 0, "ex": []})
        entry["n"] += 1
        if tok["text"] not in entry["ex"] and len(entry["ex"]) < 4:
            entry["ex"].append(tok["text"])

for (t, mods), e in sorted(combos.items()):
    combo = t + "".join("." + m for m in mods)
    win = best(rules, t, mods)
    if win:
        v = rules[win[1]]
        how = f"rule  {win[1]:46} {v if isinstance(v, str) else v.get('foreground', v)}"
    else:
        mapped = best(PY_SCOPES, t, mods)
        scope = PY_SCOPES[mapped[1]][0] if mapped else next((DEFAULT_SCOPES[h] for h in hierarchy(t) if h in DEFAULT_SCOPES), None)
        tm = textmate_colour(scope) if scope else None
        how = f"FALLBACK -> {scope} -> {tm}" if tm else f"NONE (keeps TextMate colour; mapped scope {scope})"
    print(f"{e['n']:3} {combo:44} {how}   {e['ex']}")
