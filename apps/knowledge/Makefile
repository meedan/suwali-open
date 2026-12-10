.PHONY: install run run-rq test format
.DEFAULT_GOAL := run

install:
	uv sync
	uv run python init_models.py

run:
	uv run uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload

run-rq:
	uv run python rq_worker.py

test:
	uv run ruff format --check .
	uv run ruff check --select I --no-fix .
	uv run ruff check --no-fix .
	uv run mypy .
	uv run pytest -m "not integration" --cov=. --cov-report=term-missing --cov-config=pyproject.toml

format:
	uv run ruff format .
	uv run ruff check --select I --fix .
	uv run ruff check --fix .

integration:
	uv run pytest -m integration -vv
