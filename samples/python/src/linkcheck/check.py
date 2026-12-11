"""Check every link in a folder of Markdown files."""

import asyncio
import logging
import sys
from collections import Counter
from dataclasses import dataclass, field
from pathlib import Path

from linkcheck.fetch import Fetcher, Prober, Response
from linkcheck.parse import find_links, html_links, markdown_files, unique

MAX_CONCURRENCY = 8
log = logging.getLogger(__name__)


@dataclass
class Report:
    checked: int = 0
    broken: list[Response] = field(default_factory=list)

    def add(self, response: Response) -> None:
        self.checked += 1
        if response.failed:
            self.broken.append(response)


async def check(root: Path, prober: Prober) -> Report:
    if not root.is_dir():
        raise NotADirectoryError(root)

    report = Report()
    for path in markdown_files(root):
        text = path.read_text(encoding="utf-8")
        links = unique([*find_links(text), *html_links(text)])

        # one request per unique link; the prober limits how many run at once
        requests = [prober.head(url) for url in links]
        for response in await asyncio.gather(*requests):
            report.add(response)

        log.info("%s: %d links", path.name, len(links))

    return report


def summary(report: Report) -> str:
    statuses = Counter(response.status.value for response in report.broken)
    lines = [f"{report.checked} links, {len(report.broken)} broken"]
    lines += [f"  {status}: {count}" for status, count in statuses.items()]

    for response in sorted(report.broken, key=lambda r: r.url):
        lines.append(f"  {response.code or '---'} {response.url}")

    return "\n".join(lines)


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(message)s")

    root = Path(sys.argv[1] if len(sys.argv) > 1 else "docs")
    report = asyncio.run(check(root, Fetcher(MAX_CONCURRENCY)))

    print(summary(report))
    sys.exit(1 if report.broken else 0)
