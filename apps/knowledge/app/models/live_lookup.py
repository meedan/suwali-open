"""Live lookups: GET requests to external APIs, made at question time with values the end-user gives.

The CMS sends a hub's lookups with each chat (``ChatRequest.live_lookups``).
"""

import re
from typing import Any, Self
from urllib.parse import urlsplit

from loguru import logger
from pydantic import BaseModel, ConfigDict, Field, SecretStr, ValidationError, field_validator, model_validator

NAME_PATTERN = r"^[a-z][a-z0-9_]*$"
# {voter_id} is an end-user input; {secret:api_key} is filled from the lookup's secrets, never from the end-user
PLACEHOLDER_RE = re.compile(r"\{(secret:)?([A-Za-z_][A-Za-z0-9_]*)\}")


def placeholders(template: str) -> tuple[set[str], set[str]]:
    """The input names and the secret names a template refers to."""
    inputs: set[str] = set()
    secrets: set[str] = set()
    for secret_prefix, name in PLACEHOLDER_RE.findall(template):
        (secrets if secret_prefix else inputs).add(name)
    return inputs, secrets


class LiveLookupInput(BaseModel):
    model_config = ConfigDict(extra="forbid", hide_input_in_errors=True)

    name: str = Field(pattern=NAME_PATTERN)
    # tells the extractor what to look for in the conversation
    description: str = Field(min_length=1)
    # the whole value must match before it goes anywhere
    format: str = Field(min_length=1)
    # sent when the value is missing or invalid; written in the hub's default language
    ask: str = Field(min_length=1)

    @field_validator("format")
    @classmethod
    def _format_compiles(cls, value: str) -> str:
        try:
            re.compile(value)
        except re.error as e:
            raise ValueError(f"invalid format regex: {e}") from e
        return value


class LiveLookupRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", hide_input_in_errors=True)

    # https only, since credentials travel in the headers
    url: str = Field(pattern=r"^https://")
    params: dict[str, str] = Field(default_factory=dict)
    headers: dict[str, str] = Field(default_factory=dict)

    @model_validator(mode="after")
    def _placeholders_where_allowed(self) -> Self:
        parts = urlsplit(self.url)
        # an end-user value in the host would let them pick which server we call
        if "{" in parts.netloc:
            raise ValueError("the url host cannot contain placeholders")
        if parts.query:
            raise ValueError("put query parameters in params, not in the url")
        if placeholders(self.url)[1]:
            raise ValueError("secrets go in params or headers, not in the url")
        for name, value in self.headers.items():
            if placeholders(value)[0]:
                raise ValueError(f"header {name} cannot contain end-user inputs")
        return self

    def input_names(self) -> set[str]:
        names = placeholders(self.url)[0]
        for value in self.params.values():
            names |= placeholders(value)[0]
        return names

    def secret_names(self) -> set[str]:
        names: set[str] = set()
        for value in [*self.params.values(), *self.headers.values()]:
            names |= placeholders(value)[1]
        return names


class LiveLookupResponse(BaseModel):
    model_config = ConfigDict(extra="forbid", hide_input_in_errors=True)

    # dot-separated path to the record in the JSON body; empty means the body itself
    data_path: str = ""
    # the text the answer is written from; its {placeholders} are the record's fields
    passage: str = Field(min_length=1)
    # statuses that mean there is no record for the value, rather than a failure
    not_found: list[int] = Field(default_factory=lambda: [404])

    @field_validator("passage")
    @classmethod
    def _no_secrets_in_passage(cls, value: str) -> str:
        if placeholders(value)[1]:
            raise ValueError("the passage cannot contain secrets")
        return value


class LiveLookupConfig(BaseModel):
    model_config = ConfigDict(extra="forbid", hide_input_in_errors=True)

    name: str = Field(pattern=NAME_PATTERN)
    # the classifier reads it to decide when to use the lookup
    description: str = Field(min_length=1)
    # named in the answer, since there is no document to cite
    source_label: str = Field(min_length=1)
    # per hub, so each organization can use its own credentials
    secrets: dict[str, SecretStr] = Field(default_factory=dict)
    request: LiveLookupRequest
    inputs: list[LiveLookupInput] = Field(default_factory=list)
    response: LiveLookupResponse

    @model_validator(mode="after")
    def _placeholders_are_declared(self) -> Self:
        declared = [i.name for i in self.inputs]
        if len(declared) != len(set(declared)):
            raise ValueError("input names must be unique")
        used = self.request.input_names()
        if undeclared := used - set(declared):
            raise ValueError(f"placeholders without an input: {sorted(undeclared)}")
        if unused := set(declared) - used:
            raise ValueError(f"inputs the request never uses: {sorted(unused)}")
        used_secrets = self.request.secret_names()
        if undeclared := used_secrets - self.secrets.keys():
            raise ValueError(f"placeholders without a secret: {sorted(undeclared)}")
        if unused := self.secrets.keys() - used_secrets:
            raise ValueError(f"secrets the request never uses: {sorted(unused)}")
        return self


def valid_live_lookups(raw: Any) -> list[LiveLookupConfig]:
    """The CMS's lookups, without the invalid ones: a bad lookup must not fail the chat it came with."""
    lookups: list[LiveLookupConfig] = []
    for item in raw:
        error: ValidationError | None = None
        try:
            lookup = LiveLookupConfig.model_validate(item)
        except ValidationError as e:
            error = e
        if error is not None:
            name = item.get("name") if isinstance(item, dict) else None
            # logged outside the except, without a traceback: Sentry would get the raw lookup's secrets from the locals
            logger.warning(f"Dropping invalid live lookup {name!r}: {error}")
            continue
        if lookup.name in {kept.name for kept in lookups}:
            logger.warning(f"Dropping duplicate live lookup {lookup.name!r}")
            continue
        lookups.append(lookup)
    return lookups
