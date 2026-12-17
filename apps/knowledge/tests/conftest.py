"""Shared fixtures for integration and benchmark tests."""

import logging
import os
import re
from collections.abc import Generator
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from unittest.mock import MagicMock, patch

import pytest
from dotenv import load_dotenv
from loguru import logger
from pydantic_settings import BaseSettings, PydanticBaseSettingsSource
from pytest import Config

from app.core.config import Config as AppConfig
from app.core.config import S3YamlSettings
from app.core.hub_config import HubConfig
from app.core.llm_config import LLMConfig
from app.core.settings import Settings
from app.services.config_service import HubSettings
from tests.integration_fixtures import (  # noqa: F401
    neo4j_driver,
    prepare_badminton_pt_data,
    prepare_contribution_correction_data,
    prepare_ferry_ridership_data,
    prepare_forged_tag_data,
    prepare_harbor_shuttle_data,
    prepare_html_laden_data,
    prepare_kg_rels_deletion_data,
    prepare_no_suwali_hub_data,
    prepare_prioritized_conflict_data,
    prepare_rag_injection_data,
    prepare_roman_empire_data,
    prepare_scoped_synthesis_data,
    prepare_summarizer_injection_data,
    prepare_test_data,
    teardown_test_data,
)
from tests.integration_outcomes import outcome_label, outcome_line


@pytest.fixture(autouse=True)
def mock_publish_metric() -> Generator[MagicMock, None, None]:
    with patch("app.core.logging.publish_metric") as mock:
        yield mock


def _from_kwargs_only[T: S3YamlSettings](settings_cls: type[T]) -> type[T]:
    """Subclass of ``settings_cls`` that ignores env vars and .env, so kwargs are the only source."""

    class FromKwargs(settings_cls):  # type: ignore[valid-type,misc]
        @classmethod
        def settings_customise_sources(
            cls,
            settings_cls: type[BaseSettings],
            init_settings: PydanticBaseSettingsSource,
            env_settings: PydanticBaseSettingsSource,
            dotenv_settings: PydanticBaseSettingsSource,
            file_secret_settings: PydanticBaseSettingsSource,
        ) -> tuple[PydanticBaseSettingsSource, ...]:
            return (init_settings,)

    return FromKwargs


_LLMConfigFromKwargs = _from_kwargs_only(LLMConfig)
_HubConfigFromKwargs = _from_kwargs_only(HubConfig)


def make_llm_config(**values: Any) -> LLMConfig:
    """LLMConfig with exactly these values over the defaults, whatever the environment or .env says.

    LLMConfig(**values) won't do: its kwargs (the YAML) outrank env vars, but env vars and a local .env still fill
    every field the kwargs leave unset.
    """
    return _LLMConfigFromKwargs(**values)


def make_hub_config(**values: Any) -> HubConfig:
    """HubConfig with exactly these values over the defaults; see make_llm_config."""
    return _HubConfigFromKwargs(**values)


def make_settings(app: AppConfig | None = None, hub: HubConfig | None = None, llm: LLMConfig | None = None) -> Settings:
    """Settings from these parts; missing ones are the environment's Config and default HubConfig / LLMConfig."""
    return Settings(app=app or AppConfig(), hub=hub or make_hub_config(), llm=llm or make_llm_config())


@pytest.fixture(autouse=True)
def config_from_env_only() -> Generator[None, None, None]:
    """Per-hub settings come from env only: no S3, even if .env sets CONFIG_S3_BUCKET.

    Tests of the config service itself import hub_settings by name, so they still get the real one.
    """
    with patch(
        "app.services.config_service.hub_settings",
        side_effect=lambda hub_id: HubSettings(hub=HubConfig(), llm=LLMConfig()),
    ):
        yield


@pytest.fixture(autouse=True)
def bypass_directive_gate(request: pytest.FixtureRequest) -> Generator[None, None, None]:
    """Replace the directive gate with a passthrough outside integration tests.

    The gate runs on every generation path; unmocked it would attempt a real LLM call from
    any unit test that reaches a gated path. tests/test_directive_gate.py still exercises
    the real function: it binds it by direct import, which this module-attribute patch
    does not touch.
    """
    if request.node.get_closest_marker("integration"):
        yield
        return

    async def _passthrough(
        answer: str,
        profile_texts: list[str],
        *,
        what: str,
        llm_config: object = None,
        marked: object = None,
    ) -> str:
        return answer

    with patch("app.services.directive_gate.enforce_profile_directives", _passthrough):
        yield


_LOG_DIR = Path(__file__).resolve().parent.parent / "test-logs"
_RUNNER_LOG: dict[str, bool] = {"active": False}


def pytest_configure(config: Config) -> None:
    markexpr = (config.getoption("-m", default="") or "").strip()
    running_unit_only = bool(re.search(r"\bnot\s+integration\b", markexpr, re.IGNORECASE))

    # Unset vars only (e.g. AWS_BEARER_TOKEN_BEDROCK from bind-mounted .env). Do not
    # override compose-injected .env.integration — knowledge/rq_worker get both files.
    # Also runs when -m is omitted (targeted file) so in-process Retriever.search works.
    if not running_unit_only:
        load_dotenv()

    # Save test runner logs when running integration tests
    if running_unit_only:
        return
    if not re.search(r"\bintegration\b", markexpr, re.IGNORECASE):
        return
    _LOG_DIR.mkdir(exist_ok=True)
    # bin/run-integration-tests.sh sets TEST_RUN_ID so the server log, this log and the JUnit file share one id
    run_id = os.environ.get("TEST_RUN_ID") or datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    log_path = _LOG_DIR / f"test_runner_{run_id}.log"
    logger.add(
        log_path,
        format="{time:YYYY-MM-DD HH:mm:ss} | {level:<8} | {name}:{line} - {message}",
        level=logging.DEBUG,
    )
    _RUNNER_LOG["active"] = True


def pytest_runtest_logreport(report: pytest.TestReport) -> None:
    if not _RUNNER_LOG["active"]:
        return
    label = outcome_label(report)
    if label is None:
        return
    log = logger.error if report.failed else logger.info
    log(outcome_line(report, label))


def pytest_sessionfinish(session: pytest.Session, exitstatus: int) -> None:
    if _RUNNER_LOG["active"]:
        logger.info(
            f"TEST SESSION collected={session.testscollected} failed={session.testsfailed} exitstatus={int(exitstatus)}"
        )
