"""Probe: what a server sends for the constructs the ownership script cares about."""
from __future__ import annotations

import json
import os.path as osp
from collections.abc import Callable
from dataclasses import dataclass, field
from functools import partial, wraps
from typing import Final, TypeAlias

import other
from other import Helper, Shade, helper, make as build, Result as OtherResult

Number = int | float
Outcome = Helper | None
Named: TypeAlias = dict[str, int]
type Pair = tuple[int, int]
LIMIT: Final = 3
MAX_SIZE = 100
counter = 0


class Config:
    MAX_DEPTH = 4
    name: str = "x"

    def __init__(self, on_done: Callable[[int], None], depth: int = MAX_SIZE) -> None:
        self.on_done = on_done
        self.depth = depth
        self.__dict__["x"] = 1

    @property
    def size(self) -> int:
        return self.depth

    @staticmethod
    def make() -> Config: ...

    @classmethod
    def default(cls) -> "Config":
        return cls(print)

    def run(self, callback: Callable[[], Number], *, key=len) -> Outcome:
        callback()
        self.on_done(self.size)
        self.run(callback)
        helper(1)
        other.helper(2)
        osp.join("a", "b")
        json.dumps({})
        h = Helper()
        h.work()
        print(h.value, Config.make(), Config.default())
        build()
        sorted([], key=len)
        return None


def decorate(fn):
    @wraps(fn)
    def inner(*args):
        return fn(*args)

    return inner


@decorate
def local() -> Pair:
    apply = partial(helper, 1)
    apply()
    shout = lambda text: text.upper()
    shout("x")
    print(Config.MAX_DEPTH, LIMIT, MAX_SIZE, Shade.RED, __name__, __file__, counter)
    x: OtherResult = None
    y: Named = {}
    return (1, 2)


@dataclass(frozen=True)
class Item:
    tags: list[str] = field(default_factory=list)


@other.register
def registered(): ...
