#!/bin/bash
set -e
uv run ruff format --check .
uv run ruff check --select I --no-fix .
uv run ruff check --no-fix .
uv run mypy .
uv run pytest -m "not integration" -s --cov=. --cov-report=term-missing --cov-config=pyproject.toml
