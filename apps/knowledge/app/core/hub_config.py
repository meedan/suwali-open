"""Per-hub settings: environment defaults, overridden by the hub's ``knowledge/<hub_id>/config.yaml`` in S3.

Get them with ``load_hub_config(hub_id)`` where a hub is in scope, or ``current_hub_config()`` in helpers
that run under ``hub_id_context``; never read these fields from ``Config``, which no longer has them.
"""

import json
from typing import Any, Literal

from loguru import logger
from pydantic import field_validator
from pydantic_settings import SettingsConfigDict

from app.core.config import VALID_LANGUAGE_CODES, S3YamlSettings
from app.core.context import current_hub_id


class HubConfig(S3YamlSettings):
    """Settings a hub can override; get them with load_hub_config(hub_id), not HubConfig()."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # pre-ingestion validation: reject documents whose extracted text exceeds this many tokens
    # (cl100k_base). default is sized from a known-good case: a 60-page text-only .docx (~35k tokens)
    # worked well in production, so 50k leaves comfortable headroom.
    max_text_ingestion_size: int = 50000

    # MARKDOWN splitter: prepend the heading path (e.g. "H1 > H2") to each chunk
    markdown_splitter_breadcrumbs: bool = True

    retriever_top_k: int = 5
    retriever_document_limit: int = 100
    retriever_chunk_limit: int = 200
    retriever_relationship_limit: int = 500
    # ablation switch for A/B evals: when off, retrieval context contains only chunk
    # texts and no `=== kg_rels ===` section (and skips the entity-graph traversal)
    retriever_kg_rels_enabled: bool = False
    retriever_chunk_truncate_chars: int = 3000
    retriever_enable_rephrasing: bool = True
    retriever_enable_hyde: bool = True
    answer_judge_llm_enabled: bool = True
    retriever_enable_guardrails: bool = False
    retriever_person_entity_filter: bool = True
    retriever_relevance_gate_enabled: bool = False
    retriever_relevance_shadow_mode: bool = True

    # dual-retriever temporal settings
    retriever_temporal_weight: float = 0.7  # α for RECENCY (0 = pure similarity, 1 = pure recency)
    retriever_temporal_decay_rate: float = 0.01  # λ for RECENCY; half-life ≈ 69 days
    retriever_temporal_weight_pit: float = 0.8  # α for POINT_IN_TIME
    retriever_temporal_decay_rate_pit: float = 0.05  # λ for POINT_IN_TIME; half-life ≈ 14 days
    retriever_temporal_top_k_multiplier: int = 4  # temporal retriever fetches top_k * N candidates

    retriever_synthesis_top_k: int = 15  # top_k for synthesis retrieval
    retriever_synthesis_recency_weight: float = 0.8  # alpha for temporal synthesis (vs 0.3 normal)
    retriever_topical_summary_top_k: int = 15  # top_k for topical-summary retrieval (broader than temporal synthesis)
    summarizer_max_input_chars: int = 50000  # max combined chars sent to the summarizer LLM

    # document-level canonical entity glossary pass before per-chunk extraction:
    # keeps entity names/labels consistent across chunks so exact-match entity
    # resolution can merge mentions (prerequisite for cross-chunk kg_rels value)
    entity_glossary_enabled: bool = True
    entity_glossary_max_entities: int = 100  # cap on glossary entries injected into the extraction prompt
    entity_glossary_max_input_chars: int = 150000  # max chars of document text sent to the glossary LLM

    # topic extraction (ingestion and chat)
    topic_extraction_enabled: bool = True
    topic_extraction_max_count: int = 5  # max topics returned per ingested document
    topic_extraction_max_existing: int = 200  # cap on existing topics injected into the prompt
    topic_extraction_max_input_chars: int = 8000  # max chars of source text sampled for extraction

    router_enable_internal_kb: bool = True  # suwali knowledge base
    router_enable_yago: bool = False
    router_use_llm_classifier: bool = True
    router_parallel_execution: bool = False  # TBD how useful
    router_enable_decomposition: bool = True  # query decomposition feature flag
    router_decomposition_max_subqueries: int = 5
    router_unified_classifier_decomposer: bool = True  # merge classification and decompositioninto a single LLM call
    yago_query_backend: Literal["sparql", "cypher"] = "cypher"
    yago_sparql_endpoint: str = "https://yago-knowledge.org/sparql/query"
    yago_timeout_seconds: int = 30
    yago_entity_extractor: Literal["heuristic", "nltk"] = "nltk"

    supported_languages: list[str] = ["ar", "en", "fr", "pt", "es", "hi"]

    @field_validator("supported_languages", mode="before")
    @classmethod
    def parse_supported_languages(cls: Any, v: Any) -> list[str]:
        if v is None or v == "":
            return list(cls.model_fields["supported_languages"].default)

        if isinstance(v, str):
            try:
                parsed = json.loads(v)
                return parsed if isinstance(parsed, list) else list(parsed)
            except json.JSONDecodeError as e:
                raise ValueError(f"Invalid JSON in SUPPORTED_LANGUAGES: {e}")

        if isinstance(v, list):
            return v

        raise ValueError(f"SUPPORTED_LANGUAGES must be a JSON string or list, got {type(v)}")

    @field_validator("supported_languages", mode="after")
    @classmethod
    def validate_supported_languages(cls: Any, v: list[str]) -> list[str]:
        invalid = [code for code in v if code not in VALID_LANGUAGE_CODES]
        if invalid:
            logger.warning(
                f"Unknown language codes in SUPPORTED_LANGUAGES: {invalid}. Valid codes: {sorted(VALID_LANGUAGE_CODES)}"
            )
        return v

    @field_validator("retriever_top_k", mode="after")
    @classmethod
    def validate_retriever_top_k(cls: Any, v: int) -> int:
        if v < 1:
            raise ValueError("retriever_top_k must be at least 1")
        return v


def current_hub() -> int | None:
    """The hub set with ``hub_id_context``, or None outside one."""
    hub_id = current_hub_id.get()
    return int(hub_id) if hub_id else None


def load_hub_config(hub_id: int | None) -> HubConfig:
    # imported lazily so app.core does not depend on app.services at module level
    from app.services.config_service import hub_settings

    return hub_settings(hub_id).hub


def current_hub_config() -> HubConfig:
    """HubConfig for the hub in ``current_hub_id``, for code that has no hub of its own; prefer passing the
    caller's ``HubConfig`` where one is in scope."""
    return load_hub_config(current_hub())
