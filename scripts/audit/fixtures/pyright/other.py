"""A sibling module: everything here is "your project" to probe.py."""
from enum import Enum


class Shade(Enum):
    RED = 1


class Helper:
    value: int = 0

    def work(self) -> int:
        return self.value


Result = Helper | None


def helper(count: int) -> int:
    return count


def make() -> Helper:
    return Helper()


def register(fn):
    return fn
