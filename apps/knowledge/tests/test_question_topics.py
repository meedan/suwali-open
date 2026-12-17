import asyncio
from collections.abc import Iterator
from concurrent.futures import Future
from typing import Any
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from app.core.constants import QUESTION_TOPICS_OVERFETCH_FACTOR
from app.models.chat import ChatRequest, ChatResponse, DurationKey, ErrorType, HubTuning, Metadata
from app.services.retriever import Retriever
from app.services.router.models import (
    ClassificationResult,
    KnowledgeSource,
    QueryContext,
    QueryIntent,
    RouteDecision,
    SynthesisContext,
    SynthesisType,
)
from app.services.router.rag_router import RAGRouter, _PreflightResult, _RewriteResult
from tests.conftest import make_hub_config, make_settings

TOPICS = ["elections"]


@pytest.fixture(autouse=True)
def _no_network() -> Iterator[None]:
    with (
        patch("app.services.retriever.Neo4jClient"),
        patch("app.services.retriever.EmbedderFactory.get_embedder"),
        patch("app.services.retriever.HybridCypherRetriever"),
        patch("app.services.retriever.GraphRAG"),
        patch("app.services.retriever.GuardrailsOpenAILLM"),
        patch("app.services.retriever.RagTemplate"),
        patch("app.services.retriever.errors.get_error_message", return_value="no answer"),
    ):
        yield


def _run(
    good: set[str], topics: list[str] | Exception = TOPICS, empty: bool = False, fail: bool = False
) -> tuple[ChatResponse, list[dict[str, Any]]]:
    """Run a chat where only the searches named in ``good`` give an answer the judge accepts."""
    searches: list[dict[str, Any]] = []

    def search(self: Retriever, query: str, metadata: Metadata, **kwargs: Any) -> tuple[str, list[str]]:
        kind = "topics" if self._question_topics else "standard"
        searches.append({"kind": kind, **self._search_args()})
        if fail and kind == "topics":
            raise RuntimeError("boom")
        metadata.documents_count = 0 if empty and kind == "topics" else 1
        metadata.document_ids_used = [kind]
        metadata.document_ids_cited = [kind]
        return kind, []

    async def gate(self: Retriever, answer: str, metadata: Metadata) -> str:
        return answer

    retriever = Retriever(
        ChatRequest(hub_id=1, message_id=1, message="Who won?"),
        enable_rephrasing=False,
        enable_hyde=False,
        detected_language="en",
        question_topics=MagicMock(side_effect=[topics]),
        settings=make_settings(hub=make_hub_config(retriever_top_k=10)),
    )
    judge = MagicMock()
    judge.evaluate.side_effect = lambda question, answer, **kwargs: answer in good
    retriever.answer_judge = judge
    with patch.object(Retriever, "_perform_search", search), patch.object(Retriever, "_gate_answer", gate):
        return retriever.run(), searches


@pytest.mark.parametrize(
    ("good", "kinds", "answer", "outcome"),
    [
        ({"standard", "topics"}, ["topics"], "topics", "answered"),
        ({"standard"}, ["topics", "standard"], "standard", "rejected"),
        (set(), ["topics", "standard"], "no answer", "rejected"),
    ],
)
def test_filtered_search_runs_first_and_falls_back(good: set[str], kinds: list[str], answer: str, outcome: str) -> None:
    response, searches = _run(good)

    assert [s["kind"] for s in searches] == kinds
    assert response.answer == answer
    assert response.error_type == (ErrorType.NO_ANSWER_AVAILABLE if answer == "no answer" else None)
    assert response.metadata is not None
    assert response.metadata.question_topics_searched == TOPICS
    assert response.metadata.question_topics_answered is (outcome == "answered")
    assert response.metadata.question_topics_outcome == outcome
    durations = response.metadata.duration_details or {}
    inner = durations[DurationKey.QUESTION_TOPICS_WAIT] + durations[DurationKey.QUESTION_TOPICS_JUDGING]
    assert 0 < inner <= durations[DurationKey.QUESTION_TOPICS]
    assert response.metadata.document_ids_used == [kinds[-1]]


@pytest.mark.parametrize("outcome", ["empty", "error"])
def test_empty_or_failed_filtered_search_falls_back(outcome: str) -> None:
    response, searches = _run({"standard", "topics"}, empty=outcome == "empty", fail=outcome == "error")

    assert [s["kind"] for s in searches] == ["topics", "standard"]
    assert response.answer == "standard"
    assert response.metadata is not None
    assert response.metadata.question_topics_searched == TOPICS
    assert response.metadata.question_topics_answered is False
    assert response.metadata.question_topics_outcome == outcome
    # never judged, so no judging time
    assert DurationKey.QUESTION_TOPICS_JUDGING not in (response.metadata.duration_details or {})


@pytest.mark.parametrize(
    ("topics", "outcome"),
    [([], "no_topics"), (TimeoutError(), "timeout"), (RuntimeError("boom"), "error")],
    ids=["no-topics", "timeout", "error"],
)
def test_without_topics_only_the_standard_search_runs(topics: list[str] | Exception, outcome: str) -> None:
    response, searches = _run({"standard"}, topics=topics)

    assert [s["kind"] for s in searches] == ["standard"]
    assert response.answer == "standard"
    assert response.metadata is not None
    assert response.metadata.question_topics_answered is None
    assert response.metadata.question_topics_outcome == outcome
    assert DurationKey.QUESTION_TOPICS_WAIT in (response.metadata.duration_details or {})


def test_only_the_filtered_search_is_scoped_and_overfetches() -> None:
    _, searches = _run({"standard"})

    assert searches == [
        {"kind": "topics", "top_k": 50, "query_params": {"question_topics": TOPICS}},
        {"kind": "standard", "top_k": 10},
    ]


def test_topics_not_ready_in_time_raise_a_timeout() -> None:
    with patch("app.services.router.rag_router.QUESTION_TOPICS_WAIT_SECONDS", 0), pytest.raises(TimeoutError):
        RAGRouter._question_topics_in_hub(Future(), ["Elections"])


async def test_router_hands_over_the_extracted_topics_the_hub_has() -> None:
    with patch("app.services.router.rag_router.load_settings") as load:
        load.return_value = make_settings(hub=make_hub_config(router_enable_internal_kb=False))
        router = RAGRouter(hub_id=1)
    chat = ChatRequest(hub_id=1, message_id=1, message="Who won?", existing_topics=["Elections", "Health"])
    seen: list[list[str]] = []

    async def answer(chat: ChatRequest, rewrite: Any, start: float, question_topics: Any) -> ChatResponse:
        # in a thread, like the internal handler
        seen.append(await asyncio.to_thread(question_topics))
        return ChatResponse(answer="ok", metadata=Metadata())

    rewrite = _RewriteResult(chat, Metadata(), "en", 0.9, {}, None, None, chat)
    preflight = MagicMock(spec=_PreflightResult, early_response=None, lang="en", lang_confidence=0.9)
    with (
        patch.object(router, "_preflight", AsyncMock(return_value=preflight)),
        patch.object(router, "_rewrite", AsyncMock(return_value=rewrite)),
        patch.object(router, "_extract_topics", AsyncMock(return_value=["Elections", "Ballots"])) as extract,
        patch.object(router, "_answer", answer),
    ):
        await router._route(chat)

    assert seen == [["elections"]]
    extract.assert_awaited_once()


def _synthesis(
    good: set[str],
    topics: list[str] | Exception = TOPICS,
    synthesis_type: SynthesisType = SynthesisType.TOPICAL,
    empty: bool = False,
) -> tuple[ChatResponse, list[list[str] | None], list[list[str]], MagicMock]:
    """Run a synthesis where only the summaries named in ``good`` pass the judge."""
    retrievals: list[list[str] | None] = []
    summarized: list[list[str]] = []

    def retrieve(query: str, metadata: Metadata, question_topics: list[str] | None = None, **kwargs: Any) -> list[str]:
        retrievals.append(question_topics)
        kind = "topics" if question_topics else "standard"
        metadata.document_ids_used = [kind]
        return [] if empty and question_topics else [kind]

    def summarizer(chunks: list[str], **kwargs: Any) -> MagicMock:
        summarized.append(chunks)
        return MagicMock(run=MagicMock(return_value=chunks[0]))

    with patch("app.services.router.rag_router.load_settings") as load:
        load.return_value = make_settings()
        router = RAGRouter(hub_id=1)
    question_topics = MagicMock(side_effect=[topics])
    context = QueryContext(
        hub_id=1,
        message_id=1,
        original_query="Tell me about elections",
        detected_language="en",
        question_topics=question_topics,
    )
    classification = ClassificationResult(
        intent=QueryIntent.SYNTHESIS,
        routes=[RouteDecision(source=KnowledgeSource.INTERNAL_KB, confidence=0.9, priority=0)],
        used_llm=True,
        synthesis=SynthesisContext(type=synthesis_type),
    )
    retriever = MagicMock()
    retriever.retrieve_for_topical_summary.side_effect = retrieve
    retriever.retrieve_for_synthesis.side_effect = lambda query, ctx, metadata: retrieve(query, metadata)
    judge = MagicMock()
    judge.return_value.evaluate.side_effect = lambda answer, **kwargs: answer in good
    with (
        patch("app.services.router.rag_router.Retriever", return_value=retriever),
        patch("app.services.router.rag_router.Summarizer", side_effect=summarizer),
        patch("app.services.router.rag_router.AnswerJudge", judge),
        patch("app.services.router.rag_router.errors.get_error_message", return_value="no answer"),
        patch("app.services.router.rag_router._backfill_language", AsyncMock()),
    ):
        response = asyncio.run(
            router._handle_synthesis(
                ChatRequest(hub_id=1, message_id=1, message="Tell me about elections"),
                context,
                classification,
                "en",
                Metadata(),
                0.0,
            )
        )
    return response, retrievals, summarized, question_topics


@pytest.mark.parametrize(
    ("good", "retrievals", "answer", "outcome"),
    [
        ({"standard", "topics"}, [TOPICS], "topics", "answered"),
        ({"standard"}, [TOPICS, None], "standard", "rejected"),
        (set(), [TOPICS, None], "no answer", "rejected"),
    ],
)
def test_topical_summary_runs_filtered_first_and_falls_back(
    good: set[str], retrievals: list[list[str] | None], answer: str, outcome: str
) -> None:
    response, seen, summarized, _ = _synthesis(good)

    assert seen == retrievals
    assert len(summarized) == len(retrievals)
    assert response.answer == answer
    assert response.metadata is not None
    assert response.metadata.question_topics_searched == TOPICS
    assert response.metadata.question_topics_answered is (outcome == "answered")
    assert response.metadata.question_topics_outcome == outcome
    durations = response.metadata.duration_details or {}
    inner = durations[DurationKey.QUESTION_TOPICS_WAIT] + durations[DurationKey.QUESTION_TOPICS_JUDGING]
    assert 0 < inner <= durations[DurationKey.QUESTION_TOPICS]
    if answer != "no answer":
        assert response.metadata.document_ids_used == [answer]
    # like chat: the filtered pass's judge time is only under QUESTION_TOPICS_JUDGING
    assert (DurationKey.ANSWER_JUDGING in durations) is (outcome != "answered")


def test_empty_filtered_topical_retrieval_falls_back_without_summarizing() -> None:
    response, seen, summarized, _ = _synthesis({"standard", "topics"}, empty=True)

    assert seen == [TOPICS, None]
    assert summarized == [["standard"]]
    assert response.answer == "standard"
    assert response.metadata is not None
    assert response.metadata.question_topics_outcome == "empty"
    assert DurationKey.QUESTION_TOPICS_JUDGING not in (response.metadata.duration_details or {})


@pytest.mark.parametrize(
    ("topics", "outcome"),
    [([], "no_topics"), (TimeoutError(), "timeout"), (RuntimeError("boom"), "error")],
    ids=["no-topics", "timeout", "error"],
)
def test_topical_summary_without_topics_is_unfiltered(topics: list[str] | Exception, outcome: str) -> None:
    response, seen, _, _ = _synthesis({"standard"}, topics=topics)

    assert seen == [None]
    assert response.answer == "standard"
    assert response.metadata is not None
    assert response.metadata.question_topics_answered is None
    assert response.metadata.question_topics_outcome == outcome


def test_temporal_digest_is_not_filtered() -> None:
    response, seen, _, question_topics = _synthesis({"standard"}, synthesis_type=SynthesisType.TEMPORAL)

    assert seen == [None]
    question_topics.assert_not_called()
    assert response.answer == "standard"
    assert response.metadata is not None
    assert response.metadata.question_topics_outcome is None


def _topical_query(question_topics: list[str] | None, max_content_age_days: int | None = None) -> tuple[str, Any]:
    chat = ChatRequest(
        hub_id=42,
        message_id=1,
        message="Tell me about elections",
        hub_tuning=HubTuning(max_content_age_days=max_content_age_days),
    )
    retriever = Retriever(chat, settings=make_settings(hub=make_hub_config(retriever_topical_summary_top_k=20)))
    with patch("app.services.retriever.HybridCypherRetriever") as hcr:
        hcr.return_value.search.return_value = MagicMock(items=[])
        retriever.retrieve_for_topical_summary("elections", Metadata(), question_topics=question_topics)
    return hcr.call_args.kwargs["retrieval_query"], hcr.return_value.search.call_args.kwargs


def test_topical_summary_query_is_scoped_and_overfetches_only_with_topics() -> None:
    query, search = _topical_query(TOPICS, max_content_age_days=30)

    assert "t.name IN $question_topics" in query
    assert "NOT EXISTS { (d)-[:HAS_TOPIC]->(:Topic_42) }" in query
    assert " AND (NOT EXISTS" in query  # joined with the age filter
    assert "LIMIT 20" in query
    assert search["top_k"] == 20 * QUESTION_TOPICS_OVERFETCH_FACTOR
    assert search["query_params"] == {"question_topics": TOPICS}

    query, search = _topical_query(None)
    assert "$question_topics" not in query
    assert search["top_k"] == 20
    assert "query_params" not in search
