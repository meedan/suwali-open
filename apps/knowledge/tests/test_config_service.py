from collections.abc import Generator
from io import BytesIO
from unittest.mock import MagicMock, patch

import pytest
from botocore.exceptions import ClientError, EndpointConnectionError

from app.services import config_service
from app.services.config_service import CACHE_TTL_SECONDS, hub_settings

_NO_SUCH_KEY = ClientError({"Error": {"Code": "NoSuchKey", "Message": "missing"}}, "GetObject")


@pytest.fixture(autouse=True)
def bucket(monkeypatch: pytest.MonkeyPatch) -> Generator[None]:
    monkeypatch.setenv("CONFIG_S3_BUCKET", "config")
    monkeypatch.setenv("RETRIEVER_TOP_K", "7")
    monkeypatch.setenv("OPENAI_MODEL", "env-model")
    config_service._cache.clear()
    yield
    config_service._cache.clear()


def _s3(body: str | Exception) -> MagicMock:
    """A boto3 Session whose S3 client serves ``body`` (or raises it) for every get_object."""
    session = MagicMock()
    get_object = session.client.return_value.get_object
    if isinstance(body, Exception):
        get_object.side_effect = body
    else:
        get_object.side_effect = lambda **_: {"Body": BytesIO(body.encode())}
    return session


def test_hub_file_overrides_the_environment_for_both_models() -> None:
    session = _s3("retriever_top_k: 12\nllm_synthesizer:\n  model: gpt-5-mini\n")
    with patch("app.services.config_service.boto3.Session", return_value=session):
        settings = hub_settings(5)

    assert settings.hub.retriever_top_k == 12
    assert settings.llm.llm_synthesizer.model == "gpt-5-mini"
    assert settings.llm.openai_model == "env-model"  # left out of the file, so the environment's
    session.client.return_value.get_object.assert_called_once_with(Bucket="config", Key="knowledge/5/config.yaml")


def test_hub_without_a_file_uses_the_environment_silently() -> None:
    with (
        patch("app.services.config_service.boto3.Session", return_value=_s3(_NO_SUCH_KEY)),
        patch("app.services.config_service.logger") as logger,
    ):
        settings = hub_settings(5)

    assert settings.hub.retriever_top_k == 7
    logger.opt.assert_not_called()


@pytest.mark.parametrize(
    "body",
    [
        "retriever_top_k: 12\nretriever_top_kk: 3\n",  # a typo: the whole file is ignored
        "llm_synthesizer:\n  modle: gpt-5-mini\n",  # a typo inside a profile
        "retriever_top_k: 0\n",  # invalid value
        "- retriever_top_k\n",  # not a mapping
        "5: x\n",  # non-string key
        "retriever_top_k: [\n",  # unparseable
        ClientError({"Error": {"Code": "AccessDenied", "Message": "no"}}, "GetObject"),
        EndpointConnectionError(endpoint_url="http://silo:9000"),
    ],
)
def test_unusable_file_is_reported_and_the_hub_uses_the_environment(body: str | Exception) -> None:
    with (
        patch("app.services.config_service.boto3.Session", return_value=_s3(body)),
        patch("app.services.config_service.logger") as logger,
    ):
        settings = hub_settings(5)

    assert settings.hub.retriever_top_k == 7
    assert settings.llm.openai_model == "env-model"
    # logged with the exception attached, which is what sends it to Sentry
    assert logger.opt.call_args.kwargs["exception"][0] is not None
    logger.opt.return_value.warning.assert_called_once()


def test_settings_are_cached_per_hub_until_the_ttl() -> None:
    session = _s3("retriever_top_k: 12\n")
    get_object = session.client.return_value.get_object
    with (
        patch("app.services.config_service.boto3.Session", return_value=session),
        patch("app.services.config_service.time.monotonic", return_value=1000.0) as clock,
    ):
        first = hub_settings(5)
        assert hub_settings(5) is first
        hub_settings(6)
        assert get_object.call_count == 2

        clock.return_value = 1000.0 + CACHE_TTL_SECONDS + 1
        hub_settings(5)
        assert get_object.call_count == 3


def test_failures_are_cached_too() -> None:
    session = _s3(EndpointConnectionError(endpoint_url="http://silo:9000"))
    with patch("app.services.config_service.boto3.Session", return_value=session):
        hub_settings(5)
        hub_settings(5)

    session.client.return_value.get_object.assert_called_once()


@pytest.mark.parametrize("hub_id", [None, 0])
def test_no_hub_uses_the_environment_without_s3(hub_id: int | None) -> None:
    with patch("app.services.config_service.boto3.Session") as session:
        settings = hub_settings(hub_id)

    assert settings.hub.retriever_top_k == 7
    session.assert_not_called()


def test_no_bucket_uses_the_environment_without_s3_or_cache(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("CONFIG_S3_BUCKET", "")
    with patch("app.services.config_service.boto3.Session") as session:
        assert hub_settings(5).hub.retriever_top_k == 7
        monkeypatch.setenv("RETRIEVER_TOP_K", "8")
        assert hub_settings(5).hub.retriever_top_k == 8

    session.assert_not_called()


def test_s3_client_uses_the_configured_endpoint_and_credentials(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("CONFIG_S3_ENDPOINT_URL", "http://silo:9000")
    monkeypatch.setenv("S3_ACCESS_KEY_ID", "key")
    monkeypatch.setenv("S3_SECRET_ACCESS_KEY", "secret")
    session = _s3(_NO_SUCH_KEY)
    with patch("app.services.config_service.boto3.Session", return_value=session):
        hub_settings(5)

    kwargs = session.client.call_args.kwargs
    assert kwargs["endpoint_url"] == "http://silo:9000"
    assert (kwargs["aws_access_key_id"], kwargs["aws_secret_access_key"]) == ("key", "secret")
