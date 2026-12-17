from typing import Literal

import pytest

from tests.integration_outcomes import outcome_label, outcome_line

When = Literal["setup", "call", "teardown"]
Outcome = Literal["passed", "failed", "skipped"]


def _report(when: When, outcome: Outcome, longrepr: str | None = None, wasxfail: bool = False) -> pytest.TestReport:
    report = pytest.TestReport(
        nodeid="tests/test_x.py::test_y[a]",
        location=("tests/test_x.py", 1, "test_y[a]"),
        keywords={},
        outcome=outcome,
        longrepr=longrepr,
        when=when,
        duration=1.25,
    )
    if wasxfail:
        report.wasxfail = ""
    return report


@pytest.mark.parametrize(
    ("when", "outcome", "wasxfail", "expected"),
    [
        ("call", "passed", False, "PASSED"),
        ("call", "failed", False, "FAILED"),
        ("call", "skipped", False, "SKIPPED"),
        ("setup", "skipped", False, "SKIPPED"),
        ("setup", "failed", False, "ERROR"),
        ("teardown", "failed", False, "ERROR"),
        ("setup", "passed", False, None),
        ("teardown", "passed", False, None),
        ("call", "skipped", True, "XFAILED"),
        ("call", "passed", True, "XPASSED"),
    ],
)
def test_outcome_label(when: When, outcome: Outcome, wasxfail: bool, expected: str | None) -> None:
    longrepr = "boom" if outcome == "failed" else None
    assert outcome_label(_report(when, outcome, longrepr, wasxfail)) == expected


def test_outcome_line_for_pass_has_no_tail() -> None:
    assert outcome_line(_report("call", "passed"), "PASSED") == "TEST PASSED tests/test_x.py::test_y[a] [call] 1.2s"


def test_outcome_line_for_failure_keeps_only_the_tail() -> None:
    longrepr = "\n".join(f"line {i}" for i in range(50))

    line = outcome_line(_report("call", "failed", longrepr), "FAILED", tail_lines=3)

    assert line == "TEST FAILED tests/test_x.py::test_y[a] [call] 1.2s\nline 47\nline 48\nline 49"
