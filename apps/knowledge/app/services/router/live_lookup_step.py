"""Runs the live lookup the classifier picked, before documents are searched."""

import time
from collections.abc import Sequence

from loguru import logger
from pydantic import BaseModel

from app.core import errors
from app.core.context import pipeline_step
from app.models.chat import ChatRequest, ChatResponse, DurationKey, ErrorType, Metadata, Role
from app.models.live_lookup import LiveLookupConfig
from app.services.live_lookup import LiveLookupStatus, find_input_values, run_live_lookup
from app.services.live_lookup_retriever import LiveLookupPassage
from app.services.personalization import resources_for_scenario
from app.services.router.models import QueryIntent
from app.services.router.question_type import classification_metadata_fields, rewriter_metadata_fields

_FAILED_DESCRIPTION = "The external service the answer depends on could not be reached or returned an error"
_FAILED_FALLBACK = "The information could not be looked up right now. Please try again later."
_NOT_FOUND_DESCRIPTION = (
    "The external service the answer depends on has no record for the value the user gave, which is often mistyped. "
    "The message should say no record was found and ask the user to check the value and send it again"
)
_NOT_FOUND_FALLBACK = "No record was found for the information you sent. Please check it and try again."
_ASK_DESCRIPTION = (
    "The answer needs information the user has not given, or gave in a form that is not valid: {inputs}. "
    "This is not a refusal: open by offering help with this, then ask for it, as in: {asks} "
    "Never guess, assume, or make up a value."
)


class LiveLookupStepResult(BaseModel):
    status: LiveLookupStatus
    # set when found; the answer is then written from it alongside the documents
    passage: LiveLookupPassage | None = None
    # set when the lookup failed, found nothing or needs a value; the router replies with it instead of searching
    error_response: ChatResponse | None = None


async def run_picked_live_lookup(
    lookups: Sequence[LiveLookupConfig],
    name: str,
    chat: ChatRequest,
    lang: str | None,
    reply_language: str | None,
    rewriter_metadata: Metadata,
    duration_details: dict[str, float],
) -> LiveLookupStepResult:
    lookup = next(lookup for lookup in lookups if lookup.name == name)
    # the original message, not the rewrite, which can drop an id number; then the user's earlier turns, newest first
    texts = [chat.message, *(m.content for m in reversed(chat.history or []) if m.role == Role.USER)]
    values = find_input_values(lookup, texts)

    start = time.perf_counter()
    with pipeline_step(DurationKey.LIVE_LOOKUP):
        result = await run_live_lookup(lookup, values)
    duration_details[DurationKey.LIVE_LOOKUP] = (time.perf_counter() - start) * 1000
    logger.info(f"Live lookup {name}: {result.status.value}")

    if result.status == LiveLookupStatus.FOUND and result.passage is not None:
        passage = LiveLookupPassage(name=name, source_label=lookup.source_label, text=result.passage)
        return LiveLookupStepResult(status=result.status, passage=passage)
    if result.status in (LiveLookupStatus.FAILED, LiveLookupStatus.NOT_FOUND):
        not_found = result.status == LiveLookupStatus.NOT_FOUND
        message = errors.get_error_message(
            ErrorType.SEARCH_ERROR,
            reply_language,
            external_resources=resources_for_scenario(chat.personalization, "error_occurred") or None,
            error_description=_NOT_FOUND_DESCRIPTION if not_found else _FAILED_DESCRIPTION,
            fallback_message=_NOT_FOUND_FALLBACK if not_found else _FAILED_FALLBACK,
        )
        # answerable stays unset: a failed lookup says nothing about whether the hub's content covers the question
        metadata = Metadata(
            retriever_detected_lang=lang,
            language=lang,
            **rewriter_metadata_fields(rewriter_metadata),
            duration_details=duration_details or None,
            live_lookup=name,
            live_lookup_status=result.status.value,
            **classification_metadata_fields(intent=QueryIntent.QUESTION, error_type=ErrorType.SEARCH_ERROR),
        )
        response = ChatResponse(error_type=ErrorType.SEARCH_ERROR, answer=message, metadata=metadata)
        return LiveLookupStepResult(status=result.status, error_response=response)
    if result.status == LiveLookupStatus.INVALID_INPUT:
        return LiveLookupStepResult(
            status=result.status,
            error_response=_ask_for_inputs(
                lookup, result.invalid_inputs, lang, reply_language, rewriter_metadata, duration_details
            ),
        )
    return LiveLookupStepResult(status=result.status)


def resumed_live_lookup_chat(chat: ChatRequest, lookups: Sequence[LiveLookupConfig]) -> ChatRequest | None:
    """The question a live lookup asked a value for, ready to run now that this message gives one.

    The cms marks the ask on the assistant turn it stores (live_lookup_input_missing). The reply alone, often
    just the value, would be routed as small talk; instead the question runs again with the reply appended.
    Asks in a row (a reply with no valid value is asked again) go back to the question before the first of them.
    """
    if not any(find_input_values(lookup, [chat.message]) for lookup in lookups):
        return None
    history = chat.history or []
    question_index = None
    i = len(history) - 1
    while i >= 0:
        while i >= 0 and history[i].role != Role.ASSISTANT:
            i -= 1
        if i < 0 or not history[i].live_lookup_input_missing:
            break
        while i >= 0 and history[i].role != Role.USER:
            i -= 1
        if i < 0:
            break
        question_index = i
    if question_index is None:
        return None
    logger.info("Value received for a live lookup's question, resuming it")
    question = f"{history[question_index].content} {chat.message}"
    return chat.model_copy(update={"message": question, "history": history[:question_index]})


def _ask_for_inputs(
    lookup: LiveLookupConfig,
    names: Sequence[str],
    lang: str | None,
    reply_language: str | None,
    rewriter_metadata: Metadata,
    duration_details: dict[str, float],
) -> ChatResponse:
    asked = [lookup_input for lookup_input in lookup.inputs if lookup_input.name in names]
    message = errors.get_error_message(
        ErrorType.NO_ANSWER_AVAILABLE,
        reply_language,
        error_description=_ASK_DESCRIPTION.format(
            inputs="; ".join(lookup_input.description for lookup_input in asked),
            asks=" ".join(lookup_input.ask for lookup_input in asked),
        ),
        fallback_message=" ".join(lookup_input.ask for lookup_input in asked),
    )
    # answerable stays unset: asking for a value is not a gap in the hub's content
    metadata = Metadata(
        retriever_detected_lang=lang,
        language=lang,
        **rewriter_metadata_fields(rewriter_metadata),
        duration_details=duration_details or None,
        live_lookup=lookup.name,
        live_lookup_status=LiveLookupStatus.INVALID_INPUT.value,
        **classification_metadata_fields(intent=QueryIntent.QUESTION, error_type=ErrorType.NO_ANSWER_AVAILABLE),
    )
    return ChatResponse(error_type=ErrorType.NO_ANSWER_AVAILABLE, answer=message, metadata=metadata)
