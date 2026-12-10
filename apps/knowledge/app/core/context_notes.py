"""The kinds of note kept about a conversation's user (ContextNote.type), and how many of each."""

from app.models.chat import ContextNote

LOCATION = "location"

MAX_NOTES_PER_TYPE = {LOCATION: 1}


def notes_of_type(notes: list[ContextNote] | None, note_type: str) -> list[ContextNote]:
    return [note for note in notes or [] if note.type == note_type]
