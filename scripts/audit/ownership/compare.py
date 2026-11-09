#!/usr/bin/env python3
"""Compare two ownership runs (run.sh OUT files): do the verdicts match name for name, and what did each cost?

Usage: compare.py <a.json> <b.json>
"""
import json
import pathlib
import statistics
import sys


def load(path):
    path = pathlib.Path(path)
    stats = json.loads(path.read_text())
    requests_file = path.with_name(path.name + ".requests")
    done_file = path.with_name(path.name + ".done")
    requests = json.loads(requests_file.read_text()) if requests_file.exists() else {}
    done = json.loads(done_file.read_text()) if done_file.exists() else {}
    return stats, requests, done


def verdict(name):
    return f"{name['owner']}/{name['paint']}"


def main(a_path, b_path):
    a, a_requests, a_done = load(a_path)
    b, b_requests, b_done = load(b_path)
    files = [file for file in a if file in b]
    names = differences = 0
    for file in files:
        a_names, b_names = a[file]["names"], b[file]["names"]
        names += len(a_names)
        if [(n["line"], n["text"]) for n in a_names] != [(n["line"], n["text"]) for n in b_names]:
            print(f"{file}: different candidate names ({len(a_names)} vs {len(b_names)})")
            differences += 1
            continue
        for x, y in zip(a_names, b_names):
            if x["paint"] != y["paint"]:
                differences += 1
                print(f"{file}:{x['line']} {x['text']} ({x['type']}): {verdict(x)} -> {verdict(y)}")
    missing = sorted(set(a) ^ set(b))
    print(f"\n{len(files)} files, {names} names, {differences} paint differences"
          + (f"; only in one run: {missing}" if missing else ""))
    for label, stats, requests, done in (("a", a, a_requests, a_done), ("b", b, b_requests, b_done)):
        first = [stats[file]["paints"][0] for file in files]
        shown = [done[file] for file in files if done.get(file) is not None]
        print(f"{label}: {requests.get('vscode.executeDefinitionProvider', 0)} definition lookups, "
              f"{requests.get('vscode.executeDocumentSymbolProvider', 0)} outlines; first paint per file "
              f"median {statistics.median(first):.0f} ms, max {max(first)} ms, total {sum(first) / 1000:.1f} s"
              + (f"; shown→painted median {statistics.median(shown):.0f} ms" if shown else ""))


if __name__ == "__main__":
    main(*sys.argv[1:3])
