"""Find the links in Markdown text and in the HTML inside it."""

import re
from collections.abc import Iterable, Iterator
from html.parser import HTMLParser
from pathlib import Path

LINK = re.compile(r"\[[^\]]*\]\((https?://[^)\s]+)\)")

type Attributes = list[tuple[str, str | None]]


def find_links(text: str) -> Iterator[str]:
    """Yield the target of every Markdown link to an http(s) URL."""
    for match in LINK.finditer(text):
        yield match.group(1)


def html_links(text: str) -> list[str]:
    parser = LinkParser()
    parser.feed(text)
    return parser.links


def markdown_files(root: Path) -> list[Path]:
    return sorted(root.rglob("*.md"))


def unique[T](items: Iterable[T]) -> list[T]:
    """The items in first-seen order, without repeats."""
    return list(dict.fromkeys(items))


class LinkParser(HTMLParser):
    """Collects the http(s) target of every <a href> tag."""

    def __init__(self) -> None:
        super().__init__()
        self.links: list[str] = []

    def handle_starttag(self, tag: str, attrs: Attributes) -> None:
        href = dict(attrs).get("href")
        if tag == "a" and href and href.startswith(("http://", "https://")):
            self.links.append(href)
