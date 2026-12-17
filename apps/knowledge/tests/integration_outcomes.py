"""Per-test outcome lines for the integration runner log, so a failure sits next to the requests that caused it."""

import pytest


def outcome_label(report: pytest.TestReport) -> str | None:
    """The outcome to record for this report, or None for phases that add nothing."""
    xfail = hasattr(report, "wasxfail")
    if report.when == "call":
        if xfail:
            return "XFAILED" if report.skipped else "XPASSED"
        return report.outcome.upper()
    # setup and teardown only matter when they did not pass, a setup skip is how skip marks surface
    if report.failed:
        return "ERROR"
    if report.skipped:
        return "SKIPPED"
    return None


def outcome_line(report: pytest.TestReport, label: str, *, tail_lines: int = 30) -> str:
    line = f"TEST {label} {report.nodeid} [{report.when}] {report.duration:.1f}s"
    if report.failed:
        tail = "\n".join(report.longreprtext.splitlines()[-tail_lines:])
        return f"{line}\n{tail}"
    return line
