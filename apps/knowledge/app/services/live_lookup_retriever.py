"""Adds a live lookup's passage to the answer's search results, so it is answered from, judged, and cited like a
document passage. Its ref never reaches the CMS: an answer drawn from it has no related documents there.
"""

from typing import Any

from neo4j import Record
from neo4j_graphrag.retrievers.base import Retriever as BaseNeo4jRetriever
from neo4j_graphrag.types import RawSearchResult
from pydantic import BaseModel

from app.core.constants import SOURCE_DOCUMENT_TAG

LIVE_LOOKUP_REF_PREFIX = "live_lookup:"

# a lookup has no document the user can open, so unlike documents it is named in the answer itself
LIVE_LOOKUP_ATTRIBUTION_RULE = (
    f"- LIVE LOOKUP SOURCES: a passage whose ref starts with `{LIVE_LOOKUP_REF_PREFIX}` is a record fetched from an "
    "external service for this question, not one of the documents, and its text starts with that service's name. "
    'When the answer uses it, name the service in the sentence that gives its facts ("According to <service>, ..."). '
    "This is the only exception to keeping attribution out of the prose; still list its ref in the citation tag.\n"
)


class LiveLookupPassage(BaseModel):
    name: str
    source_label: str
    text: str

    @property
    def ref(self) -> str:
        return f"{LIVE_LOOKUP_REF_PREFIX}{self.name}"


class LiveLookupRetriever(BaseNeo4jRetriever):
    """Appends the passage to every search, outside the relevance gate so it is never filtered out."""

    def __init__(self, base_retriever: BaseNeo4jRetriever, passage: LiveLookupPassage) -> None:
        self.base_retriever = base_retriever
        self.passage = passage
        get_formatter = getattr(base_retriever, "get_result_formatter", None)
        if callable(get_formatter):
            self.result_formatter = get_formatter()
        else:
            self.result_formatter = getattr(base_retriever, "result_formatter", None)

    @property
    def last_telemetry(self) -> Any:
        return getattr(self.base_retriever, "last_telemetry", None)

    def get_search_results(self, query_text: str, top_k: int = 5, **kwargs: Any) -> RawSearchResult:
        raw = self.base_retriever.get_search_results(query_text=query_text, top_k=top_k, **kwargs)
        return RawSearchResult(records=[*raw.records, _record(self.passage)], metadata=raw.metadata)


def with_live_lookup(retriever: BaseNeo4jRetriever, passage: LiveLookupPassage | None) -> BaseNeo4jRetriever:
    return retriever if passage is None else LiveLookupRetriever(retriever, passage)


def live_lookup_attribution_rule(passage: LiveLookupPassage | None) -> str:
    """The answer prompt's rule for naming a lookup, empty without one so other answers' prompts are unchanged."""
    return "" if passage is None else LIVE_LOOKUP_ATTRIBUTION_RULE


def strip_live_lookup_refs(metadata: dict[str, Any]) -> None:
    """Drop lookup refs from the answer's document metadata, so the CMS only sees real documents."""
    for key in ("document_ids_used", "document_ids_cited"):
        ids = metadata.get(key)
        if ids is not None:
            metadata[key] = [i for i in ids if not i.startswith(LIVE_LOOKUP_REF_PREFIX)]
    if metadata.get("document_ids_used") is not None:
        metadata["documents_count"] = len(metadata["document_ids_used"])


def _record(passage: LiveLookupPassage) -> Record:
    fields = {"document_count": 1, "document_ids_used": passage.ref, "context": _document_block(passage)}
    return Record(fields)  # type: ignore[no-untyped-call]


def _document_block(passage: LiveLookupPassage) -> str:
    # the title is escaped like the Cypher escapes document titles, so it cannot close the tag or forge an attribute.
    # the text comes from a third-party API, so every "<" is escaped: no tag of any name or case can open or close
    title = passage.source_label.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")
    text = f"{passage.source_label}: {passage.text}".replace("<", "&lt;")
    return f'<{SOURCE_DOCUMENT_TAG} ref="{passage.ref}" title="{title}">\n{text}\n</{SOURCE_DOCUMENT_TAG}>'
