"""Integration test: hub tuning max_content_age_days keeps old documents out of every retriever path."""

from collections.abc import Generator

import pytest
from loguru import logger
from neo4j_graphrag.types import RetrieverResult

from app.models.chat import ChatRequest, HubTuning, Metadata
from app.models.temporal import TemporalContext, TemporalType
from app.services.neo4j_client import Neo4jClient
from app.services.retriever import Retriever
from app.services.router.models import SynthesisContext, SynthesisType
from tests.integration_fixtures import FERRY_RIDERSHIP_NEW_DOC_ID, FERRY_RIDERSHIP_OLD_DOC_ID, HUB_ID

pytestmark = pytest.mark.integration

_QUERY = "What is the daily ridership on the Veridian coastal ferry?"
# the old ferry document is from 2022, the new one from 3 days ago
_MAX_AGE_DAYS = 365


@pytest.fixture(autouse=True)
def _clear_retriever_cache_after_test() -> Generator[None, None, None]:
    yield
    Retriever._cache.clear()


def _make_retriever(
    max_content_age_days: int | None,
    *,
    recency_first: bool = False,
    temporal_context: TemporalContext | None = None,
) -> Retriever:
    chat = ChatRequest(
        hub_id=HUB_ID,
        message_id=6300,
        message=_QUERY,
        history=[],
        hub_tuning=HubTuning(recency_first=recency_first, max_content_age_days=max_content_age_days),
    )
    return Retriever(chat=chat, enable_rephrasing=False, enable_hyde=False, temporal_context=temporal_context)


def _document_ids(result: RetrieverResult) -> set[str]:
    ids: set[str] = set()
    for item in result.items:
        record = Neo4jClient.parse_neo4j_record_str(item.content)
        ids.update(doc_id for doc_id in record.get("document_ids_used", "").split("|") if doc_id)
    return ids


def _search(retriever: Retriever) -> set[str]:
    return _document_ids(retriever.retriever.search(query_text=_QUERY, top_k=10))


def test_max_content_age_excludes_old_documents_on_every_path(prepare_ferry_ridership_data: None) -> None:
    # without the cut-off the old document is retrieved, so its absence below is not vacuous
    assert FERRY_RIDERSHIP_OLD_DOC_ID in _search(_make_retriever(None))

    paths: dict[str, set[str]] = {
        "hybrid": _search(_make_retriever(_MAX_AGE_DAYS)),
        "recency-first": _search(_make_retriever(_MAX_AGE_DAYS, recency_first=True)),
        "temporal recency": _search(
            _make_retriever(_MAX_AGE_DAYS, temporal_context=TemporalContext(type=TemporalType.RECENCY, confidence=0.9))
        ),
        # a question about the old document's own year is still refused its content
        "temporal point in time": _search(
            _make_retriever(
                _MAX_AGE_DAYS,
                temporal_context=TemporalContext(
                    type=TemporalType.POINT_IN_TIME, reference_date="2022", confidence=0.9
                ),
            )
        ),
    }
    synthesis_meta = Metadata()
    _make_retriever(_MAX_AGE_DAYS).retrieve_for_synthesis(
        _QUERY, SynthesisContext(type=SynthesisType.TEMPORAL), synthesis_meta
    )
    paths["synthesis"] = set(synthesis_meta.document_ids_used or [])
    topical_meta = Metadata()
    _make_retriever(_MAX_AGE_DAYS).retrieve_for_topical_summary("Veridian coastal ferry", topical_meta)
    paths["topical summary"] = set(topical_meta.document_ids_used or [])

    for path, ids in paths.items():
        logger.info(f"[max-content-age] {path}: {sorted(ids)}")
        assert FERRY_RIDERSHIP_OLD_DOC_ID not in ids, f"{path}: the 2022 document must be cut off, got {sorted(ids)}"
    assert FERRY_RIDERSHIP_NEW_DOC_ID in paths["hybrid"], f"hybrid: recent document missing, got {paths['hybrid']}"
