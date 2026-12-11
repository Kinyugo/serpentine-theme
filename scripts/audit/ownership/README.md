# Ownership script audit (extension.js)

Measures what the ownership script decides and what it costs, in a real headless VS Code with real Pylance
(Xvfb `:9`, isolated profile; never the desktop). Every run writes:

- `OUT` — the stats hook: per file, every candidate name with its owner and paint, and each paint's duration
- `OUT.requests` — language-server requests by command (definition lookups, outlines, token fetches)
- `OUT.done` — the helper's report (walker: ms from showing each file to its first paint)

## Tools

- `run.sh` — one session. `FOLDER=<workspace> FILES="a.py b.py" OUT=<stats.json> run.sh`; `EXTENSION=<extension.js>`
  measures another version (e.g. `git show v19.1:extension.js > /tmp/old.js`); `HELPER=scenario` runs the editing session instead
  of the walker.
- `walker/` — opens each file in turn, waits for its first paint, then quits (no fixed sleeps).
- `scenario/` — editing session on `<main> <hidden>`: type + save ×10, switch tabs, edit the hidden file ×5; reports
  the requests each phase cost. **It saves files**: run it on a copy.
- `project.sh <source> <workspace> [venv]` — copies a project (or one installed package, opened as "your project")
  and points Pylance at a venv.
- `setup.sh [venv]` — creates the corpus venv (default `scripts/audit/ownership/.venv`, not tracked): click, requests and
  huggingface_hub at pinned versions. Run it once before `corpus.sh`.
- `corpus.sh <out-dir>` — the standard corpus (showcase incl. `cases.py`, click, requests, 40
  huggingface_hub files); one JSON per workspace. `VENV=<venv>` uses another venv than setup.sh's.
- `compare.py <a.json> <b.json>` — paint differences name by name, plus lookups and first-paint times for each.

## Checking a change to extension.js

```sh
scripts/audit/ownership/corpus.sh /tmp/own/before   # with EXTENSION=/tmp/old.js (git show vN:extension.js > /tmp/old.js)
scripts/audit/ownership/corpus.sh /tmp/own/after
for w in showcase click requests huggingface_hub; do
  python3 -I scripts/audit/ownership/compare.py /tmp/own/before/$w.json /tmp/own/after/$w.json
done
node scripts/ownership-harness.js extension.js     # behaviour: retries, saves, undo, invalidation
```

A change that should not alter colours must show 0 paint differences on every workspace.

The same corpus under basedpyright (the server without `library`: every call and type is looked up):

```sh
EXTRA_ARGS="--extensions-dir /home/dev/.vscode-openvsx/extensions" SETTINGS='"python.languageServer": "None",' \
  scripts/audit/ownership/corpus.sh /tmp/own/basedpyright
```

Its verdicts should agree with Pylance's wherever both look a name up (v20.10: 10,160 of 10,161 names; about a
quarter more lookups, first paints no slower).

TypeScript/JavaScript (v19) has no standing corpus: walk a real project's copy with `run.sh` (copy `src` and the
tsconfigs, symlink `node_modules`, so nothing is written to the original) and read the verdicts in `OUT` name by name
(`compare.py` works between two such runs). The Python corpus still has to show 0 differences.
