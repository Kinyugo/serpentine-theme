"""HEAD requests, a limited number at a time."""

import asyncio
import urllib.error
import urllib.request
from dataclasses import dataclass
from enum import Enum
from http import HTTPStatus
from typing import Protocol

TIMEOUT = 10.0


class LinkStatus(Enum):
    OK = "ok"
    REDIRECT = "redirect"
    BROKEN = "broken"
    ERROR = "error"


@dataclass(frozen=True)
class Response:
    url: str
    code: int | None
    status: LinkStatus

    @property
    def failed(self) -> bool:
        return self.status in (LinkStatus.BROKEN, LinkStatus.ERROR)


class Prober(Protocol):
    async def head(self, url: str) -> Response: ...


def classify(code: int) -> LinkStatus:
    if code < HTTPStatus.MULTIPLE_CHOICES:
        return LinkStatus.OK
    if code < HTTPStatus.BAD_REQUEST:
        return LinkStatus.REDIRECT
    return LinkStatus.BROKEN


class Fetcher:
    """Checks links over HTTP, at most `limit` at a time."""

    def __init__(self, limit: int, timeout: float = TIMEOUT) -> None:
        self.slots = asyncio.Semaphore(limit)
        self.timeout = timeout

    async def head(self, url: str) -> Response:
        async with self.slots:
            return await asyncio.to_thread(self._head, url)

    def _head(self, url: str) -> Response:
        request = urllib.request.Request(url, method="HEAD")

        try:
            with urllib.request.urlopen(request, timeout=self.timeout) as reply:
                return Response(url, reply.status, classify(reply.status))
        except urllib.error.HTTPError as error:
            return Response(url, error.code, classify(error.code))
        except (urllib.error.URLError, TimeoutError):
            return Response(url, None, LinkStatus.ERROR)
