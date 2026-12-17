#!/usr/bin/env python3
"""Flaky-rate table over integration runs, from the JUnit files bin/run-integration-tests.sh writes.

    python scripts/summarize_integration_junit.py test-logs/junit_*.xml [--since YYYYMMDD]

Prints a Markdown table of the tests with at least one non-pass. Standard library only, so CI can run it
without installing the project. Always exits 0: a missing or unreadable file is reported on stderr and skipped.
"""

import argparse
import sys
import xml.etree.ElementTree as ET
from dataclasses import dataclass, field
from pathlib import Path


@dataclass
class TestStats:
    __test__ = False  # not a pytest test class

    test_id: str
    runs: int = 0
    failed: int = 0
    errored: int = 0
    skipped: int = 0
    failed_in: list[str] = field(default_factory=list)

    @property
    def non_pass(self) -> int:
        return self.failed + self.errored + self.skipped


def run_id(path: Path) -> str:
    return path.stem.removeprefix("junit_")


def node_id(classname: str, name: str) -> str:
    """pytest node id from a JUnit classname (``tests.test_x.TestY``) and name (``test_z[p]``)."""
    parts = classname.split(".") if classname else []
    # test classes start with an uppercase letter, modules and packages do not
    split = next((i for i, part in enumerate(parts) if part[:1].isupper()), len(parts))
    module, classes = parts[:split], parts[split:]
    head = "/".join(module) + ".py" if module else ""
    return "::".join([p for p in [head, *classes] if p] + [name])


def _parse(path: Path) -> ET.Element:
    # junit files written by our own test runs, not untrusted input
    # nosemgrep: python.lang.security.use-defused-xml-parse.use-defused-xml-parse
    return ET.parse(path).getroot()


def summarize(paths: list[Path]) -> list[TestStats]:
    stats: dict[str, TestStats] = {}
    for path in paths:
        root = _parse(path)
        rid = run_id(path)
        for case in root.iter("testcase"):
            test_id = node_id(case.get("classname", ""), case.get("name", ""))
            entry = stats.setdefault(test_id, TestStats(test_id))
            entry.runs += 1
            if case.find("failure") is not None:
                entry.failed += 1
                entry.failed_in.append(rid)
            elif case.find("error") is not None:
                entry.errored += 1
                entry.failed_in.append(rid)
            elif case.find("skipped") is not None:
                entry.skipped += 1
    return list(stats.values())


def clean_runs(paths: list[Path]) -> int:
    clean = 0
    for path in paths:
        root = _parse(path)
        if not any(c.find("failure") is not None or c.find("error") is not None for c in root.iter("testcase")):
            clean += 1
    return clean


def render_markdown(stats: list[TestStats], runs: int, clean: int | None = None) -> str:
    header = f"{runs} runs" if clean is None else f"{runs} runs, {clean} clean"
    rows = sorted(
        (s for s in stats if s.non_pass),
        key=lambda s: (-(s.failed + s.errored), -s.skipped, s.test_id),
    )
    if not rows:
        return f"{header}\n\nNo failed, errored or skipped tests.\n"
    lines = [
        header,
        "",
        "| Test | Runs | Failed | Errored | Skipped | Fail rate | Failed in |",
        "| --- | ---: | ---: | ---: | ---: | ---: | --- |",
    ]
    for s in rows:
        rate = (s.failed + s.errored) / s.runs if s.runs else 0.0
        failed_in = ", ".join(s.failed_in)
        lines.append(
            f"| `{s.test_id}` | {s.runs} | {s.failed} | {s.errored} | {s.skipped} | {rate:.0%} | {failed_in} |"
        )
    return "\n".join(lines) + "\n"


def readable(paths: list[Path], since: str | None) -> list[Path]:
    kept = []
    for path in sorted(paths, key=run_id):
        if since and run_id(path)[:8] < since:
            continue
        try:
            _parse(path)
        except (OSError, ET.ParseError) as e:
            print(f"skipping {path}: {e}", file=sys.stderr)
            continue
        kept.append(path)
    return kept


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("paths", nargs="*", type=Path, help="junit_<run id>.xml files")
    parser.add_argument("--since", help="only runs whose id starts on or after this date (YYYYMMDD)")
    args = parser.parse_args(argv)

    paths = readable(args.paths, args.since)
    print(render_markdown(summarize(paths), len(paths), clean_runs(paths)), end="")
    return 0


if __name__ == "__main__":
    sys.exit(main())
