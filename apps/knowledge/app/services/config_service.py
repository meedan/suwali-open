"""Per-hub overrides of the Knowledge Service settings, from ``knowledge/<hub_id>/config.yaml`` in S3.

Environment variables and ``.env`` give every hub its defaults; a hub's file overrides any ``HubConfig`` or
``LLMConfig`` key for that hub. The file applies whole or not at all: one that can't be read, isn't a mapping, has a
key neither model declares, or fails validation is logged with its exception, so it reaches Sentry, and the hub runs on
the defaults. Results, failures included, are cached in-process for ``CACHE_TTL_SECONDS``, so an edited file applies
within that time. Without ``CONFIG_S3_BUCKET``, or without a hub, settings come from the environment alone, uncached.
"""

import sys
import threading
import time
from dataclasses import dataclass
from typing import Any

import boto3
import yaml
from botocore.config import Config as BotoConfig
from botocore.exceptions import BotoCoreError, ClientError
from loguru import logger

from app.core.config import Config
from app.core.hub_config import HubConfig
from app.core.llm_config import LLMConfig

CACHE_TTL_SECONDS = 60
# RQ runs each job in a fresh fork, so every chat job reads S3 once; keep a dead endpoint from stalling it
_S3_CLIENT_CONFIG = BotoConfig(connect_timeout=1, read_timeout=2, retries={"max_attempts": 1, "mode": "standard"})
_MISSING_OBJECT_CODES = frozenset({"NoSuchKey", "404"})


@dataclass(frozen=True)
class HubSettings:
    hub: HubConfig
    llm: LLMConfig


_cache: dict[int, tuple[float, HubSettings]] = {}
_cache_lock = threading.Lock()


def hub_settings(hub_id: int | None) -> HubSettings:
    """``HubConfig`` and ``LLMConfig`` for ``hub_id``: its S3 file over the environment's defaults."""
    config = Config()
    if not hub_id or not config.config_s3_bucket:
        return HubSettings(hub=HubConfig(), llm=LLMConfig())

    now = time.monotonic()
    with _cache_lock:
        cached = _cache.get(hub_id)
    if cached is not None and cached[0] > now:
        return cached[1]

    settings = _load(hub_id, config.config_s3_bucket, config)
    with _cache_lock:
        _cache[hub_id] = (now + CACHE_TTL_SECONDS, settings)
    return settings


def _load(hub_id: int, bucket: str, config: Config) -> HubSettings:
    object_key = f"knowledge/{hub_id}/config.yaml"
    try:
        overrides = _read_yaml(bucket, object_key, config)
        unknown = sorted(overrides.keys() - HubConfig.model_fields.keys() - LLMConfig.model_fields.keys())
        if unknown:
            raise ValueError(f"unknown keys {unknown}")
        return HubSettings(hub=HubConfig(**overrides), llm=LLMConfig(**overrides))
    except (BotoCoreError, ClientError, yaml.YAMLError, ValueError) as e:
        # ValueError covers pydantic's ValidationError
        logger.opt(exception=sys.exc_info()).warning(
            f"Ignoring s3://{bucket}/{object_key} ({type(e).__name__}: {e}); hub {hub_id} uses the defaults"
        )
        return HubSettings(hub=HubConfig(), llm=LLMConfig())


def _read_yaml(bucket: str, object_key: str, config: Config) -> dict[str, Any]:
    session = boto3.Session(profile_name=config.aws_profile, region_name=config.aws_region)
    # None credentials fall through to the default chain (the ECS task role in deployed environments)
    s3 = session.client(
        "s3",
        endpoint_url=config.config_s3_endpoint_url,
        aws_access_key_id=config.s3_access_key_id,
        aws_secret_access_key=config.s3_secret_access_key,
        config=_S3_CLIENT_CONFIG,
    )
    try:
        body = s3.get_object(Bucket=bucket, Key=object_key)["Body"].read()
    except ClientError as e:
        if e.response.get("Error", {}).get("Code") in _MISSING_OBJECT_CODES:
            return {}
        raise

    data = yaml.safe_load(body)
    if data is None:
        return {}
    if not isinstance(data, dict):
        raise ValueError(f"expected a YAML mapping, got {type(data).__name__}")
    non_string_keys = [key for key in data if not isinstance(key, str)]
    if non_string_keys:
        raise ValueError(f"non-string top-level keys {non_string_keys}")
    return data
