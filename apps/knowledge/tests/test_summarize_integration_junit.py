import importlib.util
from pathlib import Path
from types import ModuleType

import pytest

_SCRIPT = Path(__file__).resolve().parent.parent / "scripts" / "summarize_integration_junit.py"


@pytest.fixture(scope="module")
def junit() -> ModuleType:
    spec = importlib.util.spec_from_file_location("summarize_integration_junit", _SCRIPT)
    assert spec and spec.loader
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _write(directory: Path, run: str, cases: str) -> Path:
    path = directory / f"junit_{run}.xml"
    path.write_text(f'<?xml version="1.0"?><testsuites><testsuite name="pytest">{cases}</testsuite></testsuites>')
    return path


_PASS_A = '<testcase classname="tests.test_a" name="test_one[x]" time="1"/>'
_PASS_B = '<testcase classname="tests.test_b.TestGroup" name="test_two" time="1"/>'
_PASS_C = '<testcase classname="tests.test_a" name="test_three" time="1"/>'


@pytest.fixture
def runs(tmp_path: Path) -> list[Path]:
    return [
        _write(tmp_path, "20261214_100000", _PASS_A + _PASS_B + _PASS_C),
        _write(
            tmp_path,
            "20261214_110000",
            '<testcase classname="tests.test_a" name="test_one[x]"><failure message="assert">boom</failure></testcase>'
            + _PASS_B
            + _PASS_C,
        ),
        _write(
            tmp_path,
            "20261215_090000",
            _PASS_A
            + '<testcase classname="tests.test_b.TestGroup" name="test_two"><error message="setup">x</error></testcase>'
            + '<testcase classname="tests.test_a" name="test_three"><skipped message="skip"/></testcase>',
        ),
    ]


def test_node_id(junit: ModuleType) -> None:
    assert junit.node_id("tests.test_a", "test_one[x.y]") == "tests/test_a.py::test_one[x.y]"
    assert junit.node_id("tests.test_b.TestGroup", "test_two") == "tests/test_b.py::TestGroup::test_two"


def test_summarize_counts_outcomes_per_test(junit: ModuleType, runs: list[Path]) -> None:
    stats = {s.test_id: s for s in junit.summarize(runs)}

    one = stats["tests/test_a.py::test_one[x]"]
    assert (one.runs, one.failed, one.errored, one.skipped, one.failed_in) == (3, 1, 0, 0, ["20261214_110000"])
    two = stats["tests/test_b.py::TestGroup::test_two"]
    assert (two.runs, two.failed, two.errored, two.skipped, two.failed_in) == (3, 0, 1, 0, ["20261215_090000"])
    three = stats["tests/test_a.py::test_three"]
    assert (three.runs, three.failed, three.errored, three.skipped, three.failed_in) == (3, 0, 0, 1, [])


def test_render_markdown_lists_only_non_passes(junit: ModuleType, runs: list[Path]) -> None:
    table = junit.render_markdown(junit.summarize(runs), len(runs), junit.clean_runs(runs))

    assert table.splitlines() == [
        "3 runs, 1 clean",
        "",
        "| Test | Runs | Failed | Errored | Skipped | Fail rate | Failed in |",
        "| --- | ---: | ---: | ---: | ---: | ---: | --- |",
        "| `tests/test_a.py::test_one[x]` | 3 | 1 | 0 | 0 | 33% | 20261214_110000 |",
        "| `tests/test_b.py::TestGroup::test_two` | 3 | 0 | 1 | 0 | 33% | 20261215_090000 |",
        "| `tests/test_a.py::test_three` | 3 | 0 | 0 | 1 | 0% |  |",
    ]


def test_main_skips_unreadable_files_and_filters_by_date(
    junit: ModuleType, runs: list[Path], tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    broken = tmp_path / "junit_20261215_100000.xml"
    broken.write_text("<testsuites>")

    assert junit.main([*map(str, runs), str(broken), str(tmp_path / "junit_missing.xml"), "--since", "20261215"]) == 0

    out, err = capsys.readouterr()
    assert out.startswith("1 runs, 0 clean\n")
    assert "test_two" in out and "test_one" not in out
    assert "skipping" in err and "junit_missing.xml" in err


def test_main_with_no_files_prints_an_empty_summary(junit: ModuleType, capsys: pytest.CaptureFixture[str]) -> None:
    assert junit.main([]) == 0
    assert capsys.readouterr().out == "0 runs, 0 clean\n\nNo failed, errored or skipped tests.\n"
