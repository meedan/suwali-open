import asyncio
from unittest.mock import MagicMock, call, patch

import boto3
import httpx
import pytest
from langchain_aws import ChatBedrock
from langchain_core.language_models import LanguageModelInput
from langchain_core.messages import AIMessage, BaseMessage
from langchain_core.outputs import ChatGeneration, ChatResult
from langchain_core.runnables import RunnableBinding, RunnableWithFallbacks
from langchain_openai import ChatOpenAI
from loguru import logger
from openai import APIConnectionError, APITimeoutError, BadRequestError

from app.core.context import current_hub_id, hub_id_context
from app.core.llm_config import (
    KNOWN_MODELS,
    REASONING_TOKEN_RESERVE,
    LLMConfig,
    LLMProfile,
    Reasoning,
    _llm_logging_handler,
    _openai_http_async_client,
    _PerLoopTransport,
    create_chat_model,
    current_llm_config,
    ignored_temperatures,
    is_known_model,
    load_llm_config,
    log_llm_profile_report,
    model_reasoning,
    openai_request_params,
    openai_sampling_params,
    reasoning_enabled,
    reasoning_token_reserve,
    resolve_provider,
    resolved_reasoning_effort,
    unknown_models,
)
from app.services import language
from app.services.config_service import HubSettings
from tests.conftest import make_hub_config, make_llm_config


class TestResolveProvider:
    def test_uses_profile_provider_when_set(self) -> None:
        assert resolve_provider(LLMProfile(provider="BEDROCK"), make_llm_config(llm_provider="OPENAI")) == "BEDROCK"

    def test_falls_back_to_hub_llm_provider(self) -> None:
        assert resolve_provider(LLMProfile(), make_llm_config(llm_provider="BEDROCK")) == "BEDROCK"

    def test_defaults_to_openai(self) -> None:
        assert resolve_provider(LLMProfile(), make_llm_config()) == "OPENAI"

    def test_normalizes_to_uppercase(self) -> None:
        assert resolve_provider(LLMProfile(provider="bedrock"), make_llm_config()) == "BEDROCK"
        assert resolve_provider(LLMProfile(), make_llm_config(llm_provider="bedrock")) == "BEDROCK"


class TestKnownModels:
    @pytest.mark.parametrize("model", ["gpt-6-luna", "GPT-6-Luna", " gpt-5-mini "])
    def test_reasoning_models(self, model: str) -> None:
        assert model_reasoning(model) is not None

    @pytest.mark.parametrize("model", ["gpt-4o-mini", "amazon.nova-micro-v1:0"])
    def test_models_without_reasoning(self, model: str) -> None:
        assert is_known_model(model)
        assert model_reasoning(model) is None

    @pytest.mark.parametrize(
        "model", ["eu.amazon.nova-micro-v1:0", "us.amazon.nova-lite-v1:0", "global.amazon.nova-micro-v1:0"]
    )
    def test_bedrock_region_prefix_is_stripped(self, model: str) -> None:
        assert is_known_model(model)

    def test_unknown_model_runs_without_reasoning(self) -> None:
        assert not is_known_model("gpt-7")
        assert model_reasoning("gpt-7") is None
        config = make_llm_config(openai_model="gpt-7")
        assert openai_sampling_params(LLMProfile(temperature=0.3, reasoning_effort="low"), config) == {
            "temperature": 0.3
        }

    def test_only_the_region_prefix_is_stripped(self) -> None:
        assert not is_known_model("eu.gpt-6-luna.extra")
        assert not is_known_model("openai.gpt-6-luna")


class TestResolvedReasoningEffort:
    def test_profile_overrides_global(self) -> None:
        profile = LLMProfile(reasoning_effort="high")
        config = make_llm_config(openai_model="gpt-5-mini", openai_reasoning_effort="low")
        assert resolved_reasoning_effort(profile, config) == "high"

    def test_falls_back_to_global(self) -> None:
        profile = LLMProfile()
        config = make_llm_config(openai_model="gpt-5-mini", openai_reasoning_effort="minimal")
        assert resolved_reasoning_effort(profile, config) == "minimal"

    def test_falls_back_to_the_model_default(self) -> None:
        config = make_llm_config(openai_model="gpt-6-luna")
        luna = KNOWN_MODELS["gpt-6-luna"]
        assert luna is not None
        assert resolved_reasoning_effort(LLMProfile(), config) == luna.default_effort

    def test_profile_model_decides(self) -> None:
        config = make_llm_config(openai_model="gpt-4o-mini")
        assert resolved_reasoning_effort(LLMProfile(model="gpt-6-luna"), config) == "low"

    def test_none_for_model_without_reasoning_even_when_set(self) -> None:
        # a hub-wide effort must not reach gpt-4.x tasks, which reject it
        config = make_llm_config(openai_model="gpt-5-mini", openai_reasoning_effort="low")
        assert resolved_reasoning_effort(LLMProfile(model="gpt-4o-mini", reasoning_effort="low"), config) is None

    def test_non_openai_provider_runs_at_the_model_default(self) -> None:
        # effort is sent to openai only
        reasoning = Reasoning(default_effort="medium", takes_temperature=False)
        config = make_llm_config(openai_reasoning_effort="low")
        profile = LLMProfile(provider="BEDROCK", model="eu.vendor.thinker-v1:0", reasoning_effort="none")
        with patch.dict(KNOWN_MODELS, {"vendor.thinker-v1:0": reasoning}):
            assert resolved_reasoning_effort(profile, config) == "medium"
            assert reasoning_enabled(profile, config)


class TestReasoningEnabled:
    def test_off_effort_turns_reasoning_off(self) -> None:
        config = make_llm_config(openai_model="gpt-6-luna")
        assert not reasoning_enabled(LLMProfile(reasoning_effort="none"), config)
        assert reasoning_enabled(LLMProfile(reasoning_effort="low"), config)

    def test_always_on_model_has_no_off_effort(self) -> None:
        # gpt-5-mini's lowest effort, minimal, still reasons
        config = make_llm_config(openai_model="gpt-5-mini")
        assert reasoning_enabled(LLMProfile(reasoning_effort="minimal"), config)


class TestOpenAISamplingParams:
    def test_classic_model_sends_temperature_only(self) -> None:
        config = make_llm_config(openai_model="gpt-4o-mini", openai_reasoning_effort="low")
        assert openai_sampling_params(LLMProfile(temperature=0.3), config) == {"temperature": 0.3}

    def test_reasoning_model_sends_effort_only(self) -> None:
        config = make_llm_config(openai_model="gpt-6-luna")
        assert openai_sampling_params(LLMProfile(temperature=0.3), config) == {"reasoning_effort": "low"}

    def test_effort_none_keeps_temperature(self) -> None:
        # luna's none tier is the one effort value that still takes a temperature
        config = make_llm_config(openai_model="gpt-6-luna")
        profile = LLMProfile(temperature=0.3, reasoning_effort="none")
        assert openai_sampling_params(profile, config) == {"reasoning_effort": "none", "temperature": 0.3}

    def test_temperature_defaults_to_zero(self) -> None:
        config = make_llm_config(openai_model="gpt-4o-mini")
        assert openai_sampling_params(LLMProfile(), config) == {"temperature": 0.0}


class TestOpenAIRequestParams:
    @pytest.mark.parametrize(
        ("model", "reasoning_effort", "expected"),
        [
            ("gpt-4o-mini", None, {"temperature": 0.2, "max_tokens": 500}),
            ("gpt-4o-mini", "low", {"temperature": 0.2, "max_tokens": 500}),
            ("gpt-6-luna", None, {"reasoning_effort": "low", "max_tokens": 500 + REASONING_TOKEN_RESERVE}),
            ("gpt-6-luna", "low", {"reasoning_effort": "low", "max_tokens": 500 + REASONING_TOKEN_RESERVE}),
            ("gpt-6-luna", "none", {"reasoning_effort": "none", "temperature": 0.2, "max_tokens": 500}),
        ],
    )
    def test_reserve_only_when_reasoning(
        self, model: str, reasoning_effort: str | None, expected: dict[str, str | float | int]
    ) -> None:
        config = make_llm_config(openai_model=model)
        profile = LLMProfile(temperature=0.2, max_tokens=500, reasoning_effort=reasoning_effort)
        assert openai_request_params(profile, config) == expected

    def test_budget_falls_back_to_global_max_tokens(self) -> None:
        config = make_llm_config(openai_model="gpt-6-luna", max_tokens=3000)
        assert openai_request_params(LLMProfile(), config)["max_tokens"] == 3000 + REASONING_TOKEN_RESERVE

    def test_profile_reserve_overrides_default(self) -> None:
        config = make_llm_config(openai_model="gpt-6-luna")
        profile = LLMProfile(max_tokens=200, reasoning_token_reserve=2000)
        assert reasoning_token_reserve(profile) == 2000
        assert reasoning_token_reserve(LLMProfile()) == REASONING_TOKEN_RESERVE
        assert openai_request_params(profile, config)["max_tokens"] == 2200

    def test_rephraser_profile_runs_without_reasoning(self) -> None:
        config = make_llm_config(openai_model="gpt-6-luna")
        params = openai_request_params(config.llm_rephraser, config)
        assert params["reasoning_effort"] == "none"
        assert params["temperature"] == 0.5


class TestIgnoredTemperatures:
    def test_ignored_temperatures_lists_reasoning_profiles_only(self) -> None:
        config = make_llm_config(
            openai_model="gpt-6-luna",
            llm_hyde=LLMProfile(temperature=0.7),
            llm_classifier=LLMProfile(temperature=0.0, reasoning_effort="none"),
            llm_rewriter=LLMProfile(model="gpt-4o-mini", temperature=0.0),
            llm_summarizer=LLMProfile(provider="BEDROCK", temperature=0.0),
            llm_retriever=LLMProfile(),
        )

        ignored = {name: (temperature, explicit) for name, temperature, explicit in ignored_temperatures(config)}

        assert ignored["llm_hyde"] == (0.7, True)
        assert ignored["llm_answer_judge"] == (0.0, False)
        for name in ("llm_classifier", "llm_rewriter", "llm_summarizer", "llm_retriever", "llm_rephraser"):
            assert name not in ignored

    def test_report_warns_for_explicit_and_summarizes_defaults(self) -> None:
        config = make_llm_config(openai_model="gpt-6-luna", llm_hyde=LLMProfile(temperature=0.7))
        with patch("app.core.llm_config.logger") as mock_logger:
            log_llm_profile_report(config)

        mock_logger.warning.assert_called_once()
        assert mock_logger.warning.call_args.args[1] == "llm_hyde=0.7"
        mock_logger.info.assert_called_once()
        assert "llm_answer_judge=0.0" in mock_logger.info.call_args.args[1]
        assert "llm_hyde" not in mock_logger.info.call_args.args[1]

    def test_classic_default_model_reports_only_profiles_pinned_to_a_reasoning_model(self) -> None:
        config = make_llm_config(openai_model="gpt-4o-mini")

        names = {name for name, _temperature, _explicit in ignored_temperatures(config)}

        assert names == {"llm_decomposer", "llm_rewriter"}


class TestUnknownModels:
    def test_lists_unknown_models_with_their_users(self) -> None:
        config = make_llm_config(
            openai_model="gpt-6-luna",
            bedrock_model="eu.amazon.nova-micro-v1:0",
            llm_hyde=LLMProfile(model="gpt-7"),
            llm_classifier=LLMProfile(model="gpt-7"),
            llm_summarizer=LLMProfile(provider="BEDROCK", model="eu.vendor.unknown-v1:0"),
        )

        assert unknown_models(config) == {
            "gpt-7": ["llm_classifier", "llm_hyde"],
            "eu.vendor.unknown-v1:0": ["llm_summarizer"],
        }

    def test_includes_the_bedrock_fallback_model_only_when_the_fallback_is_on(self) -> None:
        on = make_llm_config(bedrock_model="eu.vendor.unknown-v1:0", llm_bedrock_fallback=True)
        off = make_llm_config(bedrock_model="eu.vendor.unknown-v1:0", llm_bedrock_fallback=False)

        assert unknown_models(on) == {"eu.vendor.unknown-v1:0": ["bedrock fallback"]}
        assert unknown_models(off) == {}

    def test_code_defaults_use_known_models_only(self) -> None:
        assert unknown_models(make_llm_config()) == {}

    def test_report_warns_once_per_unknown_model(self) -> None:
        config = make_llm_config(openai_model="gpt-4o-mini", llm_hyde=LLMProfile(model="gpt-7"))
        with patch("app.core.llm_config.logger") as mock_logger:
            log_llm_profile_report(config)

        mock_logger.warning.assert_called_once()
        assert mock_logger.warning.call_args.args[1:] == ("gpt-7", "llm_hyde")


class TestPerLoopTransport:
    def test_each_event_loop_gets_its_own_pool(self) -> None:
        transport = _PerLoopTransport()

        async def pools() -> tuple[httpx.AsyncHTTPTransport, httpx.AsyncHTTPTransport]:
            return transport._pool(), transport._pool()

        first_a, first_b = asyncio.run(pools())
        second, _ = asyncio.run(pools())
        assert first_a is first_b
        assert second is not first_a

    def test_closed_loop_connections_are_not_reused(self) -> None:
        """Two asyncio.run loops in a row: the second must not see the first loop's keep-alive connection."""
        transport = _PerLoopTransport()
        handled: list[httpx.AsyncHTTPTransport] = []

        async def fake_handle(self: httpx.AsyncHTTPTransport, request: httpx.Request) -> httpx.Response:
            handled.append(self)
            return httpx.Response(200)

        async def send() -> None:
            async with httpx.AsyncClient(transport=transport) as client:
                await client.get("https://api.openai.com/v1/models")

        with patch.object(httpx.AsyncHTTPTransport, "handle_async_request", fake_handle):
            asyncio.run(send())
            asyncio.run(send())
        assert len(handled) == 2
        assert handled[0] is not handled[1]

    def test_closed_loop_pools_are_dropped(self) -> None:
        transport = _PerLoopTransport()

        async def pool() -> None:
            # a keep-alive connection's asyncio transport references its loop the same way
            transport._pool().pinned_loop = asyncio.get_running_loop()  # type: ignore[attr-defined]

        for _ in range(5):
            asyncio.run(pool())
        assert len(transport._pools) == 1

    async def test_aclose_without_requests_is_a_noop(self) -> None:
        await _PerLoopTransport().aclose()


class TestCreateChatModel:
    @patch("app.core.llm_config.resolve_provider", return_value="OPENAI")
    def test_returns_openai_model(self, mock_resolve: MagicMock) -> None:
        profile = LLMProfile(temperature=0.5, max_tokens=100)
        config = make_llm_config(openai_model="gpt-4o-mini", max_tokens=3000, llm_bedrock_fallback=False)

        model = create_chat_model(profile, config)

        assert isinstance(model, ChatOpenAI)
        assert model.model_name == "gpt-4o-mini"
        assert model.temperature == 0.5
        assert model.max_tokens == 100
        assert model.reasoning_effort is None

    @patch("app.core.llm_config.resolve_provider", return_value="OPENAI")
    def test_openai_uses_per_loop_http_client(self, mock_resolve: MagicMock) -> None:
        config = LLMConfig(llm_bedrock_fallback=False)

        model = create_chat_model(LLMProfile(), config)

        assert isinstance(model, ChatOpenAI)
        assert model.root_async_client is not None
        assert model.root_async_client._client is _openai_http_async_client

    @patch("app.core.llm_config.resolve_provider", return_value="OPENAI")
    def test_openai_passes_reasoning_effort_from_profile(self, mock_resolve: MagicMock) -> None:
        profile = LLMProfile(reasoning_effort="low")
        config = make_llm_config(openai_model="gpt-5-mini", max_tokens=3000, llm_bedrock_fallback=False)

        model = create_chat_model(profile, config)

        assert isinstance(model, ChatOpenAI)
        assert model.reasoning_effort == "low"

    @patch("app.core.llm_config.resolve_provider", return_value="OPENAI")
    def test_openai_request_sends_max_completion_tokens(self, mock_resolve: MagicMock) -> None:
        profile = LLMProfile(max_tokens=800, reasoning_effort="low")
        config = make_llm_config(openai_model="gpt-6-luna", llm_bedrock_fallback=False)

        model = create_chat_model(profile, config)

        assert isinstance(model, ChatOpenAI)
        # langchain-openai renames max_tokens in the payload; reasoning models reject the old name
        payload = model._get_request_payload("hi")
        assert payload["max_completion_tokens"] == 800 + REASONING_TOKEN_RESERVE
        assert "max_tokens" not in payload

    @patch("app.core.llm_config.resolve_provider", return_value="OPENAI")
    def test_openai_passes_reasoning_effort_from_global_default(self, mock_resolve: MagicMock) -> None:
        profile = LLMProfile()
        config = make_llm_config(
            openai_model="gpt-5-mini",
            max_tokens=3000,
            openai_reasoning_effort="minimal",
            llm_bedrock_fallback=False,
        )

        model = create_chat_model(profile, config)

        assert isinstance(model, ChatOpenAI)
        assert model.reasoning_effort == "minimal"

    @patch("app.core.llm_config.resolve_provider", return_value="OPENAI")
    def test_openai_reasoning_effort_drops_temperature(self, mock_resolve: MagicMock) -> None:
        # reasoning models reject any temperature but the default
        profile = LLMProfile(temperature=0.0, reasoning_effort="low")
        config = make_llm_config(openai_model="gpt-6-luna", llm_bedrock_fallback=False)

        model = create_chat_model(profile, config)

        assert isinstance(model, ChatOpenAI)
        assert model.temperature is None

    @patch("app.core.llm_config.resolve_provider", return_value="OPENAI")
    def test_openai_reasoning_effort_none_keeps_temperature(self, mock_resolve: MagicMock) -> None:
        profile = LLMProfile(temperature=0.0, reasoning_effort="none")
        config = make_llm_config(openai_model="gpt-6-luna", llm_bedrock_fallback=False)

        model = create_chat_model(profile, config)

        assert isinstance(model, ChatOpenAI)
        assert model.temperature == 0.0

    @patch("app.core.llm_config.ChatBedrock")
    @patch("app.core.llm_config.get_bedrock_client")
    @patch("app.core.llm_config.resolve_provider", return_value="BEDROCK")
    def test_returns_bedrock_model(
        self, mock_resolve: MagicMock, mock_client: MagicMock, mock_chat_bedrock: MagicMock
    ) -> None:
        profile = LLMProfile(temperature=0.3)
        config = make_llm_config(bedrock_model="eu.amazon.nova-micro-v1:0", max_tokens=2000)

        create_chat_model(profile, config)

        mock_chat_bedrock.assert_called_once_with(
            client=mock_client.return_value,
            model_id="eu.amazon.nova-micro-v1:0",
            beta_use_converse_api=True,
            model_kwargs={"temperature": 0.3, "max_tokens": 2000},
            callbacks=[_llm_logging_handler],
        )

    @patch("app.core.llm_config.ChatBedrock")
    @patch("app.core.llm_config.get_bedrock_client")
    @patch("app.core.llm_config.resolve_provider", return_value="BEDROCK")
    def test_bedrock_reasoning_model_gets_reserve_and_no_temperature(
        self, mock_resolve: MagicMock, mock_client: MagicMock, mock_chat_bedrock: MagicMock
    ) -> None:
        profile = LLMProfile(temperature=0.3, reasoning_token_reserve=500)
        config = make_llm_config(bedrock_model="eu.vendor.thinker-v1:0", max_tokens=2000)

        with patch.dict(
            KNOWN_MODELS, {"vendor.thinker-v1:0": Reasoning(default_effort="medium", takes_temperature=False)}
        ):
            create_chat_model(profile, config)

        assert mock_chat_bedrock.call_args.kwargs["model_kwargs"] == {"max_tokens": 2500}

    @patch("app.core.llm_config.ChatBedrock")
    @patch("app.core.llm_config.get_bedrock_client")
    @patch("app.core.llm_config.resolve_provider", return_value="BEDROCK")
    def test_bedrock_reasoning_model_that_takes_temperature_keeps_it(
        self, mock_resolve: MagicMock, mock_client: MagicMock, mock_chat_bedrock: MagicMock
    ) -> None:
        profile = LLMProfile(temperature=0.6, reasoning_token_reserve=500)
        config = make_llm_config(bedrock_model="eu.vendor.thinker-v1:0", max_tokens=2000)

        with patch.dict(
            KNOWN_MODELS, {"vendor.thinker-v1:0": Reasoning(default_effort="medium", takes_temperature=True)}
        ):
            create_chat_model(profile, config)

        assert mock_chat_bedrock.call_args.kwargs["model_kwargs"] == {"max_tokens": 2500, "temperature": 0.6}

    @patch("app.core.llm_config.resolve_provider", return_value="OPENAI")
    def test_profile_model_overrides_default(self, mock_resolve: MagicMock) -> None:
        profile = LLMProfile(model="gpt-4o")
        config = make_llm_config(openai_model="gpt-4o-mini", max_tokens=3000, llm_bedrock_fallback=False)

        model = create_chat_model(profile, config)

        assert isinstance(model, ChatOpenAI)
        assert model.model_name == "gpt-4o"

    @patch("app.core.llm_config.ChatBedrock")
    @patch("app.core.llm_config.get_bedrock_client")
    @patch("app.core.llm_config.resolve_provider", return_value="BEDROCK")
    def test_bedrock_profile_model_overrides_default(
        self, mock_resolve: MagicMock, mock_client: MagicMock, mock_chat_bedrock: MagicMock
    ) -> None:
        profile = LLMProfile(model="eu.amazon.nova-lite-v1:0")
        config = make_llm_config(bedrock_model="eu.amazon.nova-micro-v1:0", max_tokens=3000)

        create_chat_model(profile, config)

        mock_chat_bedrock.assert_called_once_with(
            client=mock_client.return_value,
            model_id="eu.amazon.nova-lite-v1:0",
            beta_use_converse_api=True,
            model_kwargs={"temperature": 0.0, "max_tokens": 3000},
            callbacks=[_llm_logging_handler],
        )

    @patch("app.core.llm_config.resolve_provider", return_value="OPENAI")
    def test_temperature_defaults_to_zero(self, mock_resolve: MagicMock) -> None:
        profile = LLMProfile()
        config = make_llm_config(openai_model="gpt-4o-mini", max_tokens=3000, llm_bedrock_fallback=False)

        model = create_chat_model(profile, config)

        assert isinstance(model, ChatOpenAI)
        assert model.temperature == 0.0

    @patch("app.core.llm_config.ChatBedrock")
    @patch("app.core.llm_config.get_bedrock_client")
    @patch("app.core.llm_config.resolve_provider", return_value="BEDROCK")
    def test_google_gemma_model_enables_converse(
        self, mock_resolve: MagicMock, mock_client: MagicMock, mock_chat_bedrock: MagicMock
    ) -> None:
        profile = LLMProfile(model="google.gemma-3-27b-it")
        config = make_llm_config(bedrock_model="eu.amazon.nova-micro-v1:0", max_tokens=3000)

        create_chat_model(profile, config)

        mock_chat_bedrock.assert_called_once_with(
            client=mock_client.return_value,
            model_id="google.gemma-3-27b-it",
            beta_use_converse_api=True,
            model_kwargs={"temperature": 0.0, "max_tokens": 3000},
            callbacks=[_llm_logging_handler],
        )

    @patch("app.core.llm_config.ChatBedrock")
    @patch("app.core.llm_config.get_bedrock_client")
    @patch("app.core.llm_config.resolve_provider", return_value="BEDROCK")
    def test_region_prefixed_google_model_enables_converse(
        self, mock_resolve: MagicMock, mock_client: MagicMock, mock_chat_bedrock: MagicMock
    ) -> None:
        profile = LLMProfile(model="eu.google.gemma-3-27b-it")
        config = make_llm_config(bedrock_model="eu.amazon.nova-micro-v1:0", max_tokens=3000)

        create_chat_model(profile, config)

        mock_chat_bedrock.assert_called_once_with(
            client=mock_client.return_value,
            model_id="eu.google.gemma-3-27b-it",
            beta_use_converse_api=True,
            model_kwargs={"temperature": 0.0, "max_tokens": 3000},
            callbacks=[_llm_logging_handler],
        )

    @patch("app.core.llm_config.resolve_provider", return_value="OPENAI")
    def test_openai_uses_default_interactive_timeout(self, mock_resolve: MagicMock) -> None:
        profile = LLMProfile()
        config = make_llm_config(llm_timeout_seconds=60.0, llm_bedrock_fallback=False)

        model = create_chat_model(profile, config)

        assert isinstance(model, ChatOpenAI)
        assert model.request_timeout == 60.0

    @patch("app.core.llm_config.resolve_provider", return_value="OPENAI")
    def test_openai_honors_explicit_timeout_override(self, mock_resolve: MagicMock) -> None:
        profile = LLMProfile()
        config = make_llm_config(
            llm_timeout_seconds=60.0, llm_ingestion_timeout_seconds=180.0, llm_bedrock_fallback=False
        )

        model = create_chat_model(profile, config, timeout_seconds=config.llm_ingestion_timeout_seconds)

        assert isinstance(model, ChatOpenAI)
        assert model.request_timeout == 180.0

    @patch("app.core.llm_config.resolve_provider", return_value="OPENAI")
    def test_openai_router_tier_timeout_and_retries(self, mock_resolve: MagicMock) -> None:
        config = make_llm_config(llm_bedrock_fallback=False)

        model = create_chat_model(
            config.llm_classifier_decomposer,
            config,
            timeout_seconds=config.llm_router_timeout_seconds,
            max_retries=config.llm_router_max_retries,
        )

        assert isinstance(model, ChatOpenAI)
        assert model.request_timeout == 15.0
        assert model.max_retries == 1

    @patch("app.core.llm_config.resolve_provider", return_value="OPENAI")
    def test_openai_default_retries_unchanged_without_override(self, mock_resolve: MagicMock) -> None:
        model = create_chat_model(LLMProfile(), make_llm_config(llm_bedrock_fallback=False))

        assert isinstance(model, ChatOpenAI)
        assert model.max_retries is None

    @patch("app.core.llm_config.ChatBedrock")
    @patch("app.core.llm_config.get_bedrock_client")
    @patch("app.core.llm_config.resolve_provider", return_value="BEDROCK")
    def test_bedrock_uses_default_interactive_timeout(
        self, mock_resolve: MagicMock, mock_client: MagicMock, mock_chat_bedrock: MagicMock
    ) -> None:
        profile = LLMProfile()
        config = make_llm_config(llm_timeout_seconds=60.0)

        create_chat_model(profile, config)

        mock_client.assert_called_once_with(read_timeout_seconds=60.0, max_retries=None)

    @patch("app.core.llm_config.ChatBedrock")
    @patch("app.core.llm_config.get_bedrock_client")
    @patch("app.core.llm_config.resolve_provider", return_value="BEDROCK")
    def test_bedrock_honors_explicit_timeout_override(
        self, mock_resolve: MagicMock, mock_client: MagicMock, mock_chat_bedrock: MagicMock
    ) -> None:
        profile = LLMProfile()
        config = make_llm_config(llm_ingestion_timeout_seconds=180.0)

        create_chat_model(profile, config, timeout_seconds=config.llm_ingestion_timeout_seconds)

        mock_client.assert_called_once_with(read_timeout_seconds=180.0, max_retries=None)


class TestBedrockFallback:
    @patch("app.core.llm_config.get_bedrock_client")
    @patch("app.core.llm_config.resolve_provider", return_value="OPENAI")
    def test_openai_wrapped_with_bedrock_fallback_when_enabled(
        self, mock_resolve: MagicMock, mock_client: MagicMock
    ) -> None:
        # chatbedrock validation rejects a bare MagicMock client, needs a real (offline) boto3 client
        mock_client.return_value = boto3.client(
            "bedrock-runtime", region_name="eu-west-1", aws_access_key_id="test", aws_secret_access_key="test"
        )
        profile = LLMProfile(temperature=0.5)
        config = make_llm_config(llm_bedrock_fallback=True, bedrock_model="eu.amazon.nova-micro-v1:0", max_tokens=3000)

        model = create_chat_model(profile, config)

        assert isinstance(model, RunnableWithFallbacks)
        assert isinstance(model.runnable, ChatOpenAI)
        # the reasoning reserve is for openai only
        assert model.runnable.max_tokens == 3000 + REASONING_TOKEN_RESERVE
        assert model.exceptions_to_handle == (APITimeoutError, APIConnectionError)
        binding = model.fallbacks[0]
        assert isinstance(binding, RunnableBinding)
        fallback = binding.bound
        assert isinstance(fallback, ChatBedrock)
        assert fallback.model_id == "eu.amazon.nova-micro-v1:0"
        assert fallback.temperature == 0.5
        assert fallback.max_tokens == 3000

    @patch("app.core.llm_config.resolve_provider", return_value="OPENAI")
    def test_no_fallback_when_disabled(self, mock_resolve: MagicMock) -> None:
        model = create_chat_model(LLMProfile(), make_llm_config(llm_bedrock_fallback=False))

        assert isinstance(model, ChatOpenAI)

    @patch("app.core.llm_config.resolve_provider", return_value="OPENAI")
    def test_call_site_opt_out_skips_fallback(self, mock_resolve: MagicMock) -> None:
        model = create_chat_model(LLMProfile(), make_llm_config(llm_bedrock_fallback=True), bedrock_fallback=False)

        assert isinstance(model, ChatOpenAI)

    @staticmethod
    def _fallback_model() -> RunnableWithFallbacks[LanguageModelInput, BaseMessage]:
        with (
            patch("app.core.llm_config.resolve_provider", return_value="OPENAI"),
            patch("app.core.llm_config.get_bedrock_client") as mock_client,
        ):
            mock_client.return_value = boto3.client(
                "bedrock-runtime", region_name="eu-west-1", aws_access_key_id="test", aws_secret_access_key="test"
            )
            model = create_chat_model(LLMProfile(), make_llm_config(llm_bedrock_fallback=True))
        assert isinstance(model, RunnableWithFallbacks)
        return model

    def test_invoke_falls_back_to_bedrock_on_timeout(self) -> None:
        model = self._fallback_model()
        bedrock_result = ChatResult(generations=[ChatGeneration(message=AIMessage(content="bedrock answer"))])
        warnings: list[str] = []
        sink_id = logger.add(lambda message: warnings.append(str(message)), level="WARNING")

        try:
            with (
                patch.object(ChatOpenAI, "_generate", side_effect=APITimeoutError(request=MagicMock())),
                patch.object(ChatBedrock, "_generate", return_value=bedrock_result) as mock_bedrock_generate,
            ):
                response = model.invoke("hi")
        finally:
            logger.remove(sink_id)

        assert response.content == "bedrock answer"
        mock_bedrock_generate.assert_called_once()
        assert any("falling back to bedrock" in warning for warning in warnings)

    def test_invoke_does_not_fall_back_on_bad_request(self) -> None:
        model = self._fallback_model()
        request = httpx.Request("POST", "https://api.openai.com/v1/chat/completions")
        bad_request = BadRequestError("bad request", response=httpx.Response(400, request=request), body=None)

        with (
            patch.object(ChatOpenAI, "_generate", side_effect=bad_request),
            patch.object(ChatBedrock, "_generate") as mock_bedrock_generate,
        ):
            with pytest.raises(BadRequestError):
                model.invoke("hi")

        mock_bedrock_generate.assert_not_called()

    @patch("app.core.llm_config.ChatBedrock")
    @patch("app.core.llm_config.get_bedrock_client")
    @patch("app.core.llm_config.resolve_provider", return_value="BEDROCK")
    def test_bedrock_provider_never_wrapped(
        self, mock_resolve: MagicMock, mock_client: MagicMock, mock_chat_bedrock: MagicMock
    ) -> None:
        create_chat_model(LLMProfile(), make_llm_config(llm_bedrock_fallback=True))

        mock_chat_bedrock.assert_called_once()


class TestLoadLLMConfig:
    def test_takes_the_llm_part_of_the_hub_settings(self) -> None:
        loaded = HubSettings(hub=make_hub_config(), llm=make_llm_config(openai_model="from-s3"))
        with patch("app.services.config_service.hub_settings", return_value=loaded) as hub_settings:
            assert load_llm_config(5) is loaded.llm

        hub_settings.assert_called_once_with(5)

    def test_current_llm_config_uses_the_hub_in_context(self) -> None:
        with patch("app.core.llm_config.load_llm_config") as load:
            with hub_id_context(7):
                current_llm_config()
            current_llm_config()

        assert load.call_args_list == [call(7), call(None)]

    def test_hub_context_reaches_language_helpers_run_from_async_code(self) -> None:
        async def hub_in_helper() -> object:
            return current_hub_id.get()

        async def caller() -> object:
            with hub_id_context(9):
                # an event loop is running, so _run_sync hops to a pool thread
                return language._run_sync(hub_in_helper())

        assert asyncio.run(caller()) == 9
