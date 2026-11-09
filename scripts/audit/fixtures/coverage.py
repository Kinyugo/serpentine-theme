#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Module docstring: coverage corpus for the Serpentine Python audit."""
from __future__ import annotations

import os.path as osp
import math, sys
from abc import ABC, abstractmethod
from collections import namedtuple
from typing import TYPE_CHECKING, ClassVar, Literal, NamedTuple, Optional, Protocol, TypedDict, cast, overload
from . import sibling  # relative import  # noqa: F401

if TYPE_CHECKING:
    from collections.abc import Iterator

__all__ = ["Shape", "area"]
__version__ = "1.0.0"
PI_ISH: float = 3.14_159
FLAGS = 0b1010 | 0o17 | 0xFF | 1_000_000 | int(1e-3) | 2j.imag  # TODO: tidy  FIXME NOTE XXX
NOTHING = None; YES, NO = True, False; DOTS = ...; NI = NotImplemented
Point = namedtuple("Point", "x y")


class Mode(NamedTuple):
    name: str
    level: Literal["low", "high"] = "low"


class Shape(ABC, metaclass=type):
    """Abstract shape."""

    sides: ClassVar[int] = 0
    __slots__ = ("_name",)

    def __init__(self, name: str, /, *, scale: float = 1.0, **extra: object) -> None:
        super().__init__()
        self._name = name
        self.scale = scale

    @property
    def name(self) -> str:
        return self._name

    @name.setter
    def name(self, value: str) -> None:
        self._name = value

    @abstractmethod
    def area(self) -> float: ...

    def __repr__(self) -> str:
        return f"{type(self).__name__}({self._name!r}, scale={self.scale:.2f})"

    def __eq__(self, other: object) -> bool:
        if not isinstance(other, Shape):
            return NotImplemented
        return self._name == other._name


class Square[T: (int, float)](Shape):
    def __init__(self, side: T) -> None:
        super().__init__("square")
        self.side = side

    def area(self) -> float:
        return self.side ** 2

    @classmethod
    def unit(cls) -> Square[int]:
        return cls(1)


type Pair[K, V] = tuple[K, V]


def first[T](items: list[T], default: T | None = None) -> T | None:
    return items[0] if items else default


def stats(*values: float, precise: bool = False) -> dict[str, float]:
    global FLAGS
    total = sum(values)
    mean = total / len(values) if values else 0.0
    del total
    assert mean >= 0, "negative"
    return {"mean": round(mean, 4 if precise else 2), "max": max(values, default=0)}


def gen(n: int) -> Iterator[int]:
    counter = 0

    def bump() -> int:
        nonlocal counter
        counter += 1
        return counter

    yield from range(n)
    yield bump()


async def fetch(urls: list[str]) -> list[bytes]:
    results = [await read(u) async for u in agen(urls)]
    async with open_conn() as conn, open_conn() as other:
        await conn.send(b"\x00\xff" + rb"\d+" + bytes(2))
    return results


def matrix(a, b):
    c = a @ b
    lam = lambda x, y=1, *r, **kw: x + y
    matched = [v for v in (1, 2, 3) if 0 < v < 3 and v is not None and v not in {9}]
    *head, tail = matched or [0]
    pct = "%s is %d%%" % ("x", 5)
    fmt = "{0:>{1}} {name}".format("a", 4, name="n")
    raw = r"C:\path\n" + u"unicode" + """triple
    quoted""" + 'single'
    try:
        osp.join("a", "b")
    except* (ValueError, KeyError) as eg:
        raise RuntimeError("boom") from eg
    finally:
        pass
    while True:
        break
    for i in range(3):
        continue
    match tail:
        case Point(x=0, y=yy) if yy > 0:
            return lam(yy)
        case [1, 2, *rest]:
            return rest
        case {"k": v, **others}:
            return others
        case str() | bytes():
            return None
        case _:
            return math.pi, sys.argv[1:], c, pct, fmt, raw, head, cast(int, 1), Mode("m"), print(sep="")


class Row(TypedDict, total=False):
    id: int


class Greeter(Protocol):
    def greet(self, who: str) -> str: ...


@overload
def area(s: Square[int]) -> int: ...
@overload
def area(s: Shape) -> float: ...
def area(s):  # type: ignore[no-untyped-def]
    return s.area()


if __name__ == "__main__":
    print(__file__, __name__, stats(1, 2), Optional, sibling, gen, fetch, matrix, first)
