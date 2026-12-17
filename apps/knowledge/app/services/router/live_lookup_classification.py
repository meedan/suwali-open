"""The classifier's side of live lookups: the prompt step that lists a hub's lookups, and checking the one picked."""

from collections.abc import Sequence

from loguru import logger

from app.models.live_lookup import LiveLookupConfig
from app.services.router.models import ClassificationResult, QueryIntent

LIVE_LOOKUP_SELECTION = """## Step 3.5: Live Lookup (only if is_question is true)

Besides the knowledge sources, the assistant can look information up in the external services below, which were set up for this assistant's users.
- Set **live_lookup** to the name of the one whose description says it finds what the query asks for, exactly as written.
- Missing details are never a reason for null. When the query does not give a place, ID number or other detail the description mentions, still choose the service: the assistant asks the user for it. Likewise when the conversation already shows an earlier result: the record is fetched again for every question.
- Set live_lookup to null when the query asks for anything else, or names a place no service covers, and whenever sources is []. Those queries are answered from the knowledge sources alone.

{lookups}"""


def live_lookup_steps(lookups: Sequence[LiveLookupConfig]) -> str:
    """Step 3.5 of the classification prompt, only for a hub with live lookups, so other hubs' prompts are unchanged."""
    if not lookups:
        return ""
    listed = "\n".join(f"- {lookup.name}: {lookup.description}" for lookup in lookups)
    return LIVE_LOOKUP_SELECTION.format(lookups=listed) + "\n\n"


def live_lookup_verdict_pending(result: ClassificationResult, lookups: Sequence[LiveLookupConfig]) -> bool:
    """Only the llm picks a live lookup, so on a hub with lookups a question cannot take the heuristic verdict."""
    return result.intent == QueryIntent.QUESTION and bool(lookups)


def picked_live_lookup(name: str | None, intent: QueryIntent, lookups: Sequence[LiveLookupConfig]) -> str | None:
    """The lookup the llm picked, kept only on a plain question and only when the hub has it."""
    if name is None or intent != QueryIntent.QUESTION:
        return None
    if name not in {lookup.name for lookup in lookups}:
        logger.warning(f"Unknown live lookup from LLM: {name}")
        return None
    return name
