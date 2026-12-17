from collections.abc import Generator
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from app.models.chat import ChatRequest, DurationKey, ErrorType, Message, Metadata, Role
from app.models.live_lookup import LiveLookupConfig
from app.services.live_lookup import LiveLookupResult, LiveLookupStatus
from app.services.router.live_lookup_step import (
    LiveLookupStepResult,
    resumed_live_lookup_chat,
    run_picked_live_lookup,
)


def _lookup() -> LiveLookupConfig:
    return LiveLookupConfig(
        name="india_polling_station",
        description="Finds where a voter votes in India, given their EPIC voter ID number.",
        source_label="Election Commission of India records, via Verifik",
        request={"url": "https://api.example.com/voters/{voter_id}"},
        inputs=[{"name": "voter_id", "description": "EPIC number", "format": "[A-Z0-9]{10}", "ask": "Your EPIC?"}],
        response={"passage": "Polling station: {buildingName}"},
    )


@pytest.fixture
def lookup_result() -> Generator[MagicMock]:
    with patch("app.services.router.live_lookup_step.run_live_lookup", new_callable=AsyncMock) as run:
        yield run


@pytest.fixture
def error_message() -> Generator[MagicMock]:
    with patch("app.services.router.live_lookup_step.errors.get_error_message", return_value="Sorry") as message:
        yield message


async def _run(chat: ChatRequest) -> tuple[LiveLookupStepResult, dict[str, float]]:
    durations: dict[str, float] = {}
    result = await run_picked_live_lookup([_lookup()], "india_polling_station", chat, "en", "en", Metadata(), durations)
    return result, durations


async def test_a_found_record_becomes_the_passage(lookup_result: MagicMock) -> None:
    lookup_result.return_value = LiveLookupResult(status=LiveLookupStatus.FOUND, passage="Polling station: School")
    chat = ChatRequest(
        hub_id=1,
        message_id=1,
        message="Where do I vote?",
        history=[
            Message(role=Role.USER, content="My EPIC is XYZ7654321"),
            Message(role=Role.ASSISTANT, content="Example: ABC0000000"),
            Message(role=Role.USER, content="Actually it is ABC1234567"),
        ],
    )

    result, durations = await _run(chat)

    # the user's newest turn wins, and the assistant's turns are never read
    assert lookup_result.call_args.args[1] == {"voter_id": "ABC1234567"}
    assert result.passage is not None
    assert result.passage.text == "Polling station: School"
    assert result.passage.source_label == "Election Commission of India records, via Verifik"
    assert result.error_response is None
    assert DurationKey.LIVE_LOOKUP in durations


@pytest.mark.parametrize("status", [LiveLookupStatus.FAILED, LiveLookupStatus.NOT_FOUND])
async def test_a_failed_or_empty_lookup_is_an_error_answer(
    lookup_result: MagicMock, error_message: MagicMock, status: LiveLookupStatus
) -> None:
    lookup_result.return_value = LiveLookupResult(status=status)

    result, _ = await _run(ChatRequest(hub_id=1, message_id=1, message="Where do I vote? ABC1234567"))

    assert result.passage is None
    response = result.error_response
    assert response is not None and response.metadata is not None
    assert response.error_type == ErrorType.SEARCH_ERROR
    assert response.answer == "Sorry"
    assert response.metadata.answerable is None
    assert response.metadata.live_lookup == "india_polling_station"
    assert response.metadata.live_lookup_status == status.value
    description = error_message.call_args.kwargs["error_description"]
    assert ("no record" in description) == (status == LiveLookupStatus.NOT_FOUND)


async def test_invalid_input_asks_for_the_value(lookup_result: MagicMock, error_message: MagicMock) -> None:
    lookup_result.return_value = LiveLookupResult(status=LiveLookupStatus.INVALID_INPUT, invalid_inputs=["voter_id"])

    result, _ = await _run(ChatRequest(hub_id=1, message_id=1, message="Where do I vote?"))

    response = result.error_response
    assert response is not None and response.metadata is not None
    assert response.error_type == ErrorType.NO_ANSWER_AVAILABLE
    assert response.metadata.answerable is None
    assert response.metadata.live_lookup_status == "invalid_input"
    assert error_message.call_args.kwargs["fallback_message"] == "Your EPIC?"


def _asked(*turns: Message) -> list[Message]:
    return [
        *turns,
        Message(role=Role.ASSISTANT, content="Your EPIC?", live_lookup_input_missing=True),
    ]


def test_a_value_after_an_ask_resumes_the_question() -> None:
    history = _asked(
        Message(role=Role.USER, content="Hi"),
        Message(role=Role.ASSISTANT, content="Hello"),
        Message(role=Role.USER, content="Where do I vote?"),
    )
    chat = ChatRequest(hub_id=1, message_id=1, message="ABC1234567", history=history)

    resumed = resumed_live_lookup_chat(chat, [_lookup()])

    assert resumed is not None
    assert resumed.message == "Where do I vote? ABC1234567"
    assert resumed.history == history[:2]


def test_asks_in_a_row_resume_the_first_question() -> None:
    history = _asked(*_asked(Message(role=Role.USER, content="Where do I vote?")), Message(role=Role.USER, content="?"))
    chat = ChatRequest(hub_id=1, message_id=1, message="it's ABC1234567", history=history)

    resumed = resumed_live_lookup_chat(chat, [_lookup()])

    assert resumed is not None and resumed.message == "Where do I vote? it's ABC1234567"


@pytest.mark.parametrize(
    ("message", "history"),
    [
        ("no idea", _asked(Message(role=Role.USER, content="Where do I vote?"))),
        (
            "ABC1234567",
            [
                *_asked(Message(role=Role.USER, content="Where do I vote?")),
                Message(role=Role.USER, content="What are the polling hours?"),
                Message(role=Role.ASSISTANT, content="7am to 6pm"),
            ],
        ),
    ],
)
def test_no_resume_without_a_value_or_after_a_later_answer(message: str, history: list[Message]) -> None:
    chat = ChatRequest(hub_id=1, message_id=1, message=message, history=history)

    assert resumed_live_lookup_chat(chat, [_lookup()]) is None
