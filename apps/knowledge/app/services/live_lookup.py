"""Runs a hub's live lookup (see app/models/live_lookup.py): checks the end-user's values, calls the API, and turns
the response into the passage an answer is written from.
"""

import asyncio
import json
import re
import time
from collections.abc import Mapping, Sequence
from enum import StrEnum
from typing import Any
from urllib.parse import quote

import httpx
from loguru import logger
from pydantic import BaseModel, Field

from app.models.live_lookup import PLACEHOLDER_RE, LiveLookupConfig

# for the whole request, connecting and reading included; httpx's own timeout only bounds each network operation
DEADLINE_SECONDS = 5.0
MAX_RESPONSE_BYTES = 1_000_000
# Python's re cannot time out, so formats must come from trusted configs; this cap does not prevent ReDoS
MAX_INPUT_LENGTH = 100
MAX_FIELD_LENGTH = 500
_WORD_PUNCTUATION = ".,;:!?()[]{}\"'“”‘’"


class LiveLookupStatus(StrEnum):
    FOUND = "found"
    NOT_FOUND = "not_found"
    INVALID_INPUT = "invalid_input"
    FAILED = "failed"


class LiveLookupResult(BaseModel):
    status: LiveLookupStatus
    passage: str | None = None
    # inputs that were missing or did not match their format, so the end-user can be asked for them
    invalid_inputs: list[str] = Field(default_factory=list)


class _ResponseTooLarge(Exception):
    pass


async def run_live_lookup(lookup: LiveLookupConfig, values: Mapping[str, str]) -> LiveLookupResult:
    invalid = [i.name for i in lookup.inputs if not _is_valid(values.get(i.name), i.format)]
    if invalid:
        return LiveLookupResult(status=LiveLookupStatus.INVALID_INPUT, invalid_inputs=invalid)

    start = time.perf_counter()
    try:
        async with asyncio.timeout(DEADLINE_SECONDS):
            status_code, body = await _get(lookup, values)
    except (httpx.HTTPError, _ResponseTooLarge, TimeoutError) as e:
        failure: str | None = type(e).__name__
    else:
        failure = None
    elapsed_ms = (time.perf_counter() - start) * 1000
    if failure is not None:
        # logged outside the except, without a traceback: Sentry would get the request's locals, credentials included
        logger.warning(f"Live lookup {lookup.name} failed after {elapsed_ms:.0f} ms: {failure}")
        return LiveLookupResult(status=LiveLookupStatus.FAILED)

    logger.info(f"Live lookup {lookup.name} returned HTTP {status_code} in {elapsed_ms:.0f} ms")

    if status_code in lookup.response.not_found:
        return LiveLookupResult(status=LiveLookupStatus.NOT_FOUND)
    if not 200 <= status_code < 300:
        return LiveLookupResult(status=LiveLookupStatus.FAILED)

    record = _record(body, lookup.response.data_path)
    if record is None:
        logger.warning(f"Live lookup {lookup.name} returned no record at '{lookup.response.data_path}'")
        return LiveLookupResult(status=LiveLookupStatus.FAILED)
    return LiveLookupResult(status=LiveLookupStatus.FOUND, passage=_render_passage(lookup.response.passage, record))


def find_input_values(lookup: LiveLookupConfig, texts: Sequence[str]) -> dict[str, str]:
    """Each input's value: the first word in ``texts`` (searched in order, so newest first) that matches its format.

    Only finds single-word values with a distinctive format, such as an ID number.
    """
    values: dict[str, str] = {}
    for lookup_input in lookup.inputs:
        for text in texts:
            words = (word.strip(_WORD_PUNCTUATION) for word in text.split())
            value = next((word for word in words if _is_valid(word, lookup_input.format)), None)
            if value is not None:
                values[lookup_input.name] = value
                break
    return values


def _is_valid(value: str | None, pattern: str) -> bool:
    if not value or len(value) > MAX_INPUT_LENGTH:
        return False
    return re.fullmatch(pattern, value) is not None


def _client() -> httpx.AsyncClient:
    # no redirects: one could send the request, credentials included, to another host
    return httpx.AsyncClient(timeout=DEADLINE_SECONDS, follow_redirects=False)


async def _get(lookup: LiveLookupConfig, values: Mapping[str, str]) -> tuple[int, bytes]:
    secrets = {name: secret.get_secret_value() for name, secret in lookup.secrets.items()}
    request = lookup.request
    url = _render(request.url, values, secrets, url_encode=True)
    params = {key: _render(value, values, secrets) for key, value in request.params.items()}
    headers = {key: _render(value, values, secrets) for key, value in request.headers.items()}

    async with _client() as client, client.stream("GET", url, params=params, headers=headers) as response:
        body = bytearray()
        async for chunk in response.aiter_bytes():
            body += chunk
            if len(body) > MAX_RESPONSE_BYTES:
                raise _ResponseTooLarge()
        return response.status_code, bytes(body)


def _render(template: str, values: Mapping[str, str], secrets: Mapping[str, str], *, url_encode: bool = False) -> str:
    def replace(match: re.Match[str]) -> str:
        secret_prefix, name = match.groups()
        value = secrets[name] if secret_prefix else values[name]
        return quote(value, safe="") if url_encode else value

    return PLACEHOLDER_RE.sub(replace, template)


def _record(body: bytes, data_path: str) -> dict[str, Any] | None:
    try:
        data: Any = json.loads(body)
    except ValueError:
        return None
    for key in filter(None, data_path.split(".")):
        if not isinstance(data, dict):
            return None
        data = data.get(key)
    return data if isinstance(data, dict) else None


def _render_passage(template: str, record: Mapping[str, Any]) -> str:
    # APIs often leave fields out depending on the record, so a missing or nested one renders empty.
    # a value is kept on one line, so it can never start a line and forge a prompt heading such as "# Answer:"
    def replace(match: re.Match[str]) -> str:
        value = record.get(match.group(2))
        if isinstance(value, str | int | float) and not isinstance(value, bool):
            return " ".join(str(value).split())[:MAX_FIELD_LENGTH]
        return ""

    return PLACEHOLDER_RE.sub(replace, template)
