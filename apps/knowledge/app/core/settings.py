"""Everything a hub's work reads, in one object: process-wide ``Config`` plus the hub's ``HubConfig`` and ``LLMConfig``.

Entry points that run a hub's work (``RAGRouter``, ``Retriever``, ``Ingestor``, the routes) call
``load_settings(hub_id)`` once and pass the result down; helpers with no hub of their own use ``current_settings()``,
which reads the hub set with ``hub_id_context``. Components that need only one part take it directly
(``settings.llm``, ``settings.hub``).
"""

from collections.abc import Sequence
from dataclasses import dataclass

from app.core.config import Config
from app.core.hub_config import HubConfig, current_hub, load_hub_config
from app.core.llm_config import LLMConfig, load_llm_config
from app.models.live_lookup import LiveLookupConfig


@dataclass(frozen=True)
class Settings:
    app: Config  # environment, process-wide
    hub: HubConfig  # S3 YAML, per hub
    llm: LLMConfig  # S3 YAML, per hub
    live_lookups: Sequence[LiveLookupConfig] = ()  # sent by the cms with each chat; RAGRouter sets them


def load_settings(hub_id: int | None) -> Settings:
    return Settings(app=Config(), hub=load_hub_config(hub_id), llm=load_llm_config(hub_id))


def current_settings() -> Settings:
    """Settings for the hub in ``current_hub_id``, for code that has no hub of its own; prefer passing the
    caller's ``Settings`` where they are in scope."""
    return load_settings(current_hub())
