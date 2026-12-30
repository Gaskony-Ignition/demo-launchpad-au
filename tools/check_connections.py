#!/usr/bin/env python3
"""Fail the build if anything leans on Project Properties for its database, tag provider or historian.

The shipped ignition/global-props names no default database, tag provider or historian, so whatever
does not name its own works only on the gateway it was written on.

    python3 tools/check_connections.py final/OEE final/KPI
"""
import ast
import json
import os
import re
import sys

# The 0-based position each call takes its database (or transaction) at when it is not a keyword.
DB_CALLS = {"runQuery": 1, "runScalarQuery": 1, "runUpdateQuery": 1, "runPrepQuery": 2, "runScalarPrepQuery": 2,
            "runPrepUpdate": 2, "beginTransaction": 0, "createSProcCall": 1}
TAG_CALLS = ("readBlocking", "writeBlocking", "readAsync", "writeAsync", "browse", "exists", "configure", "getConfiguration")


def calls(tree, group):
    for node in ast.walk(tree):
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute) and isinstance(node.func.value, ast.Attribute):
            owner = node.func.value
            if owner.attr == group and isinstance(owner.value, ast.Name) and owner.value.id == "system":
                yield node


def script(where, text, bad):
    text = re.sub(r"^(\s*)print (.*)$", r"\1print(\2)", text, flags=re.M)
    try:
        tree = ast.parse(text)
    except SyntaxError as e:
        bad.append("%s: cannot be parsed (%s)" % (where, e))
        return
    for c in calls(tree, "db"):
        at = DB_CALLS.get(c.func.attr)
        if at is not None and len(c.args) <= at and not {k.arg for k in c.keywords} & {"database", "tx"}:
            bad.append("%s:%d: system.db.%s names no database" % (where, c.lineno, c.func.attr))
    for c in calls(tree, "tag"):
        if c.func.attr in TAG_CALLS:
            for s in ast.walk(c.args[0] if c.args else c):
                if isinstance(s, ast.Constant) and isinstance(s.value, str) and "/" in s.value and not re.match(r"\[|%s|/", s.value):
                    bad.append("%s:%d: tag path %r names no provider" % (where, c.lineno, s.value))


def scripts_in(node, where, bad):
    if isinstance(node, dict):
        for key, val in node.items():
            if key in ("script", "code") and isinstance(val, str) and val.strip():
                # Perspective stores a handler as the indented body of a function it writes itself.
                script(where, "def f():\n%s\n" % val if val.lstrip("\r\n")[:1].isspace() else val, bad)
            else:
                scripts_in(val, where, bad)
        if node.get("type") == "ia.display.tag-browse-tree" and not str(((node.get("props") or {}).get("root") or {}).get("path", "")).startswith("["):
            bad.append("%s: the tag tree names no provider to browse" % where)
        cfg = node.get("config")
        if node.get("type") == "tag" and isinstance(cfg, dict) and cfg.get("mode") != "expression":
            path = str(cfg.get("tagPath", ""))
            if path and not re.match(r"\[|\{", path):
                bad.append("%s: tag binding %r names no provider" % (where, path))
    elif isinstance(node, list):
        for val in node:
            scripts_in(val, where, bad)


def check(root):
    bad = []
    for folder, _, files in os.walk(root):
        for name in files:
            path = os.path.join(folder, name)
            if "named-query" in folder and name == "resource.json":
                if not json.load(open(path)).get("attributes", {}).get("database"):
                    bad.append("%s: the named query names no database" % path)
            elif name.endswith(".py"):
                script(path, open(path, encoding="utf-8").read(), bad)
            elif name in ("view.json", "props.json"):
                scripts_in(json.load(open(path, encoding="utf-8")), path, bad)
    return bad


if __name__ == "__main__":
    found = [b for r in sys.argv[1:] for b in check(r)]
    for b in found:
        print("  " + b)
    if found:
        sys.exit("check_connections: %d reference(s) rely on Project Properties" % len(found))
    print("check_connections: every query and tag path names its own connection")
