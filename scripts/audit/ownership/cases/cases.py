"""Ownership edge cases for the lookup shortcuts: each comment says what the name is.

corpus.sh copies this file into samples/python's `src`, beside the `linkcheck` package.
"""

import json
import os
import os.path
import xml.etree.ElementTree
import xml.etree.ElementTree as ET

import linkcheck.fetch as f
from linkcheck import parse
from linkcheck.parse import find_links


def members() -> None:
    parse.find_links("")  # project module, project function
    parse.Path  # project module re-exporting pathlib's Path: external
    f.Fetcher(limit=4)  # aliased project module, project class
    json.dumps([])  # external module
    xml.etree.ElementTree.Element("a")  # chained external modules
    ET.Element("a")  # aliased external module
    os.path.join("a", "b")  # chained stdlib modules


def shadowed() -> None:
    from re import findall as find_links  # same bare name, external here

    find_links("a", "b")  # external


def project_scope() -> None:
    find_links("")  # project (module-level import)


def module_shadowed() -> None:
    import linkcheck.parse as ET  # same module alias, a project module here

    ET.find_links("")  # project
