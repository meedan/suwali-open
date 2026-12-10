from typing import get_args

import pytest
from pydantic import ValidationError

from app.core.constants import (
    ANSWER_LENGTH_RULES,
    ANSWER_TARGET_MAX_CHARS,
    ANSWER_TARGET_MAX_CHARS_BY_LENGTH,
    ENTITY_DEFINITION_BREVITY_NOTE,
    SUMMARY_LENGTH_RULES,
    SUMMARY_TARGET_MAX_CHARS_BY_LENGTH,
    SYNTHESIS_LENGTH_RULES,
    AnswerLength,
)
from app.models.chat import HubTuning


def test_answer_length_defaults_to_long() -> None:
    assert HubTuning().answer_length == "long"


@pytest.mark.parametrize("length", ["medium", "detailed"])
def test_answer_length_rejects_unknown_value(length: str) -> None:
    with pytest.raises(ValidationError):
        HubTuning(answer_length=length)


def test_every_answer_length_has_a_rule_and_a_target() -> None:
    lengths = set(get_args(AnswerLength))

    assert set(ANSWER_LENGTH_RULES) == lengths
    assert set(ANSWER_TARGET_MAX_CHARS_BY_LENGTH) == lengths
    assert set(SUMMARY_LENGTH_RULES) == lengths
    assert set(SUMMARY_TARGET_MAX_CHARS_BY_LENGTH) == lengths
    assert set(SYNTHESIS_LENGTH_RULES) == lengths
    assert set(ENTITY_DEFINITION_BREVITY_NOTE) == lengths


def test_answer_length_targets_grow_up_to_the_answer_ceiling() -> None:
    targets = ANSWER_TARGET_MAX_CHARS_BY_LENGTH

    assert targets["short"] < targets["long"] == ANSWER_TARGET_MAX_CHARS


def test_short_summaries_get_more_room_than_short_answers() -> None:
    summary_targets = SUMMARY_TARGET_MAX_CHARS_BY_LENGTH

    assert ANSWER_TARGET_MAX_CHARS_BY_LENGTH["short"] < summary_targets["short"] < summary_targets["long"]


@pytest.mark.parametrize("length", get_args(AnswerLength))
def test_answer_length_rule_carries_its_target(length: AnswerLength) -> None:
    assert f"under {ANSWER_TARGET_MAX_CHARS_BY_LENGTH[length]} characters" in ANSWER_LENGTH_RULES[length]


@pytest.mark.parametrize("length", get_args(AnswerLength))
def test_summary_length_rule_carries_its_target(length: AnswerLength) -> None:
    assert f"under {SUMMARY_TARGET_MAX_CHARS_BY_LENGTH[length]} characters" in SUMMARY_LENGTH_RULES[length]


@pytest.mark.parametrize("length", get_args(AnswerLength))
def test_synthesis_length_rule_carries_its_target(length: AnswerLength) -> None:
    assert f"under {ANSWER_TARGET_MAX_CHARS_BY_LENGTH[length]} characters" in SYNTHESIS_LENGTH_RULES[length]


def test_long_synthesis_keeps_the_grounded_answer_rule() -> None:
    assert SYNTHESIS_LENGTH_RULES["long"] == ANSWER_LENGTH_RULES["long"]


def test_short_rules_keep_what_brevity_may_not_cut() -> None:
    short = ANSWER_LENGTH_RULES["short"]

    assert "correction" in short and "condition" in short and "gap" in short
    assert "NOT FOUND" in SYNTHESIS_LENGTH_RULES["short"]
    assert "does not count" not in SUMMARY_LENGTH_RULES["short"]
    assert "does not reduce this to a name" in ENTITY_DEFINITION_BREVITY_NOTE["short"]
