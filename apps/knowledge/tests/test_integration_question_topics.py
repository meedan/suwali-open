"""Integration test: the first search is limited to documents sharing a topic with the question."""

import copy
import os
from collections.abc import Generator
from datetime import UTC, datetime, timedelta

import pytest
import requests
from loguru import logger
from neo4j_graphrag.types import RetrieverResult

from app.models.chat import ChatRequest, DurationKey, HubTuning, Metadata
from app.models.temporal import TemporalContext, TemporalType
from app.services.document import Document
from app.services.neo4j_client import Neo4jClient
from app.services.retriever import Retriever
from tests.integration_fixtures import BASE_URL, FERRY_RIDERSHIP_NEW_DOC_ID, FERRY_RIDERSHIP_OLD_DOC_ID, HUB_ID

pytestmark = pytest.mark.integration

_SKIP_TOPIC_EXTRACTION = os.getenv("TOPIC_EXTRACTION_ENABLED", "1").lower() in ("0", "false")

_QUERY = "What is the daily ridership on the Veridian coastal ferry?"
_FERRY_DOC_IDS = (FERRY_RIDERSHIP_NEW_DOC_ID, FERRY_RIDERSHIP_OLD_DOC_ID)
# the quote and the escape would break an inlined name
_QUESTION_TOPIC = "ferry riders' \\u0027 news"
_OTHER_TOPIC = "question topics test gardening"


def _topics(document_id: str) -> list[str]:
    with Neo4jClient().get_driver(HUB_ID).session() as session:
        result = session.run(
            f"MATCH (:Document_{HUB_ID} {{document_id: $id}})-[:HAS_TOPIC]->(t:Topic_{HUB_ID}) RETURN t.name AS name",
            {"id": document_id},
        )
        return [record["name"] for record in result]


def _set_topics(document_id: str, topics: list[str]) -> None:
    with Neo4jClient().get_driver(HUB_ID).session() as session:
        assert Document(session, HUB_ID).set_topics(document_id, topics)


@pytest.fixture(autouse=True)
def _restore_topics_and_cache(prepare_ferry_ridership_data: None) -> Generator[None, None, None]:
    original = {document_id: _topics(document_id) for document_id in _FERRY_DOC_IDS}
    yield
    for document_id, topics in original.items():
        _set_topics(document_id, topics)
    Retriever._cache.clear()


def _make_retriever(*, recency_first: bool = False, temporal_context: TemporalContext | None = None) -> Retriever:
    chat = ChatRequest(
        hub_id=HUB_ID,
        message_id=6500,
        message=_QUERY,
        history=[],
        hub_tuning=HubTuning(recency_first=recency_first),
    )
    return Retriever(
        chat=chat,
        enable_rephrasing=False,
        enable_hyde=False,
        detected_language="en",
        language_confidence=1.0,
        temporal_context=temporal_context,
        question_topics=lambda: [_QUESTION_TOPIC],
    )


def _document_ids(result: RetrieverResult) -> set[str]:
    ids: set[str] = set()
    for item in result.items:
        record = Neo4jClient.parse_neo4j_record_str(item.content)
        ids.update(doc_id for doc_id in record.get("document_ids_used", "").split("|") if doc_id)
    return ids


def _filtered_search(retriever: Retriever) -> set[str]:
    # the same copy _run_question_topics_search makes
    scoped = copy.copy(retriever)
    scoped._question_topics = [_QUESTION_TOPIC]
    scoped.retriever = scoped._init_retriever()
    return _document_ids(scoped.retriever.search(query_text=_QUERY, **scoped._search_args()))


def _run_chat() -> tuple[str, Metadata]:
    response = _make_retriever().run()
    assert response.metadata is not None
    logger.info(f"[question-topics] answer={response.answer!r} cited={response.metadata.document_ids_cited}")
    return response.answer, response.metadata


@pytest.mark.parametrize(
    ("topics", "retrieved"),
    [([_QUESTION_TOPIC, _OTHER_TOPIC], True), ([_OTHER_TOPIC], False), ([], True)],
    ids=["shared-topic", "other-topic", "untagged"],
)
def test_filter_applies_on_every_search_path(topics: list[str], retrieved: bool) -> None:
    _set_topics(FERRY_RIDERSHIP_NEW_DOC_ID, topics)
    # the new ferry document is from 3 days ago
    published_on = (datetime.now(tz=UTC) - timedelta(days=3)).date().isoformat()
    retrievers = {
        "hybrid": _make_retriever(),
        "recency-first": _make_retriever(recency_first=True),
        "temporal recency": _make_retriever(
            temporal_context=TemporalContext(type=TemporalType.RECENCY, confidence=0.9)
        ),
        "temporal point in time": _make_retriever(
            temporal_context=TemporalContext(
                type=TemporalType.POINT_IN_TIME, reference_date=published_on, confidence=0.9
            )
        ),
    }

    # a failed temporal leg is only logged
    errors: list[str] = []
    sink_id = logger.add(errors.append, level="ERROR", format="{message}")
    try:
        paths = {path: _filtered_search(retriever) for path, retriever in retrievers.items()}
    finally:
        logger.remove(sink_id)

    assert not [error for error in errors if "Temporal retriever failed" in error]
    for path, ids in paths.items():
        assert (FERRY_RIDERSHIP_NEW_DOC_ID in ids) is retrieved, f"{path}: expected {retrieved=}, got {sorted(ids)}"


@pytest.mark.parametrize(
    ("topics", "retrieved"),
    [([_QUESTION_TOPIC, _OTHER_TOPIC], True), ([_OTHER_TOPIC], False), ([], True)],
    ids=["shared-topic", "other-topic", "untagged"],
)
def test_filter_applies_to_topical_summaries(topics: list[str], retrieved: bool) -> None:
    _set_topics(FERRY_RIDERSHIP_NEW_DOC_ID, topics)
    metadata = Metadata()

    _make_retriever().retrieve_for_topical_summary(_QUERY, metadata, question_topics=[_QUESTION_TOPIC])

    ids = metadata.document_ids_used or []
    assert (FERRY_RIDERSHIP_NEW_DOC_ID in ids) is retrieved, f"expected {retrieved=}, got {sorted(ids)}"


def test_filtered_search_gives_the_answer() -> None:
    _set_topics(FERRY_RIDERSHIP_NEW_DOC_ID, [_QUESTION_TOPIC])
    _set_topics(FERRY_RIDERSHIP_OLD_DOC_ID, [_OTHER_TOPIC])

    answer, metadata = _run_chat()

    assert metadata.question_topics_searched == [_QUESTION_TOPIC]
    assert metadata.question_topics_answered is True
    assert metadata.question_topics_outcome == "answered"
    assert "67,500" in answer
    assert FERRY_RIDERSHIP_NEW_DOC_ID in (metadata.document_ids_cited or [])
    assert FERRY_RIDERSHIP_OLD_DOC_ID not in (metadata.document_ids_used or [])
    durations = metadata.duration_details or {}
    assert durations[DurationKey.QUESTION_TOPICS] > 0
    assert DurationKey.INITIAL_SEARCH not in durations, "the standard search must not run"


def test_falls_back_when_the_filter_hides_the_answer() -> None:
    for document_id in _FERRY_DOC_IDS:
        _set_topics(document_id, [_OTHER_TOPIC])

    _, metadata = _run_chat()

    assert metadata.question_topics_searched == [_QUESTION_TOPIC]
    assert metadata.question_topics_answered is False
    # "empty" if the relevance gate drops every other document
    assert metadata.question_topics_outcome in ("rejected", "empty")
    assert set(_FERRY_DOC_IDS) & set(metadata.document_ids_cited or []), "the standard search must find the answer"
    durations = metadata.duration_details or {}
    assert durations[DurationKey.QUESTION_TOPICS] > 0
    assert durations[DurationKey.INITIAL_SEARCH] > 0


@pytest.mark.skipif(_SKIP_TOPIC_EXTRACTION, reason="TOPIC_EXTRACTION_ENABLED is off")
def test_chat_api_filters_by_the_extracted_topic() -> None:
    _set_topics(FERRY_RIDERSHIP_NEW_DOC_ID, ["Ferry Ridership"])
    _set_topics(FERRY_RIDERSHIP_OLD_DOC_ID, [_OTHER_TOPIC])
    payload = {
        "hub_id": HUB_ID,
        "message_id": 6501,
        "message": _QUERY,
        "history": [],
        "existing_topics": ["Ferry Ridership", "Gardening"],
    }

    response = requests.post(f"{BASE_URL}/chat", json=payload, timeout=90)

    assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
    data = response.json()
    metadata = data["metadata"]
    assert metadata["question_topics_searched"] == ["ferry ridership"], data
    assert metadata["question_topics_outcome"] == "answered", data
    assert "67,500" in data["answer"], data
    durations = metadata["duration_details"]
    inner = durations[DurationKey.QUESTION_TOPICS_WAIT] + durations[DurationKey.QUESTION_TOPICS_JUDGING]
    assert 0 < inner <= durations[DurationKey.QUESTION_TOPICS]
    assert DurationKey.QUESTION_TOPICS in metadata["neo4j_duration_details"]
