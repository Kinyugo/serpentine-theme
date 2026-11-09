"""Method calls by receiver: this file, project, external, overrides, untyped.

corpus.sh copies this file into samples/python's `src`, beside the `linkcheck` package.
"""

from pathlib import Path

from linkcheck.fetch import Fetcher
from linkcheck.parse import LinkParser


class Local:
    def run(self) -> int:
        return 1

    def twice(self) -> int:
        return self.run() + self.run()


def demo(
    local: Local, fetcher: Fetcher, parser: LinkParser, anything, path: Path
) -> None:
    local.run()  # this file
    Local().run()  # this file
    fetcher.head("https://example.com")  # project
    parser.handle_starttag("a", [])  # project override of HTMLParser's hook
    anything.run()  # untyped receiver: no token
    path.exists()  # external


class StrictParser(LinkParser):
    def handle_starttag(
        self, tag: str, attrs: list[tuple[str, str | None]]
    ) -> None:
        return None


def demo2(strict: StrictParser) -> None:
    strict.handle_starttag("a", [])  # this-file override: plain method
