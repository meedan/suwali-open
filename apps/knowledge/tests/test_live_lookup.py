from collections.abc import Callable
from typing import Any
from unittest.mock import patch

import pytest
from pydantic import ValidationError

from app.models.chat import ChatRequest
from app.models.live_lookup import LiveLookupConfig
from app.services.router.rag_router import RAGRouter
from tests.conftest import make_hub_config, make_settings


def _epic() -> dict[str, Any]:
    return {
        "name": "india_polling_station",
        "description": "Finds where a voter votes in India, given their EPIC voter ID number.",
        "source_label": "Election Commission of India records, via Verifik",
        "request": {
            "url": "https://api.verifik.co/v2/in/epic/votacion",
            "params": {"documentType": "EPIC", "documentNumber": "{voter_id}"},
            "headers": {"Authorization": "Bearer {secret:api_key}"},
        },
        "secrets": {"api_key": "sk-live-1234"},
        "inputs": [
            {
                "name": "voter_id",
                "description": "The voter's EPIC number, printed on their voter ID card",
                "format": "[A-Z0-9]{10}",
                "ask": "What is your voter ID (EPIC) number?",
            }
        ],
        "response": {"data_path": "data", "passage": "Polling station: {buildingName}, {buildingAddress}."},
    }


def test_epic_config_is_valid() -> None:
    lookup = LiveLookupConfig(**_epic())

    assert lookup.request.input_names() == {"voter_id"}
    assert lookup.secrets["api_key"].get_secret_value() == "sk-live-1234"
    assert "sk-live-1234" not in repr(lookup)
    assert lookup.response.not_found == [404]


def _set(path: str, value: Any) -> Callable[[dict[str, Any]], None]:
    def change(config: dict[str, Any]) -> None:
        *parents, key = path.split(".")
        target: Any = config
        for parent in parents:
            target = target[int(parent)] if parent.isdigit() else target[parent]
        target[key] = value

    return change


@pytest.mark.parametrize(
    "change",
    [
        _set("request.url", "http://api.verifik.co/v2/in/epic/votacion"),
        _set("request.url", "https://{voter_id}.example.com/lookup"),
        _set("request.url", "https://api.verifik.co/lookup?key=1"),
        _set("request.url", "https://api.verifik.co/{secret:api_key}/{voter_id}"),
        _set("request.headers", {"X-Voter": "{voter_id}"}),
        _set("request.params", {"documentNumber": "{epic}"}),
        _set("request.params", {"documentType": "EPIC"}),
        _set("inputs.0.format", "[A-Z"),
        _set("inputs.0.name", "Voter ID"),
        _set("response.passage", "Key: {secret:api_key}"),
        _set("response.pasage", "typo"),
        _set("request.headers", {"Authorization": "Bearer {secret:token}"}),
        _set("secrets", {"api_key": "sk-live-1234", "other": "x"}),
    ],
    ids=[
        "plain http",
        "input in the host",
        "query string in the url",
        "secret in the url",
        "input in a header",
        "placeholder without an input",
        "input the request never uses",
        "invalid format regex",
        "invalid input name",
        "secret in the passage",
        "unknown key",
        "placeholder without a secret",
        "secret the request never uses",
    ],
)
def test_invalid_configs_are_rejected(change: Callable[[dict[str, Any]], None]) -> None:
    config = _epic()
    change(config)

    with pytest.raises(ValidationError):
        LiveLookupConfig(**config)


def test_duplicate_input_names_are_rejected() -> None:
    config = _epic()
    config["inputs"].append(dict(config["inputs"][0]))

    with pytest.raises(ValidationError, match="input names must be unique"):
        LiveLookupConfig(**config)


def test_validation_errors_do_not_show_secrets() -> None:
    config = _epic()
    del config["response"]

    with pytest.raises(ValidationError) as error:
        LiveLookupConfig(**config)

    assert "sk-live-1234" not in str(error.value)


def test_chat_request_drops_invalid_and_duplicate_lookups_from_the_cms() -> None:
    insecure = _epic() | {"name": "insecure", "request": {"url": "http://api.example.com/{voter_id}"}}

    chat = ChatRequest.model_validate(
        {"hub_id": 1, "message_id": 1, "message": "Where do I vote?", "live_lookups": [_epic(), insecure, _epic()]}
    )

    assert [lookup.name for lookup in chat.live_lookups] == ["india_polling_station"]
    assert ChatRequest(hub_id=1, message_id=1, message="Hi").live_lookups == []


def test_the_router_and_its_classifier_read_the_chats_lookups() -> None:
    hub_config = make_hub_config(
        router_unified_classifier_decomposer=False, router_enable_internal_kb=False, router_enable_yago=False
    )
    lookup = LiveLookupConfig(**_epic())

    with patch("app.services.router.rag_router.load_settings", return_value=make_settings(hub=hub_config)):
        router = RAGRouter(hub_id=1, live_lookups=[lookup])
        without_lookups = RAGRouter(hub_id=1)

    assert router.settings.live_lookups == [lookup]
    assert router.classifier.settings.live_lookups == [lookup]
    assert without_lookups.settings.live_lookups == ()
