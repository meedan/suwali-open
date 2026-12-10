from unittest.mock import call, patch

from app.core.context import hub_id_context
from app.core.hub_config import current_hub_config, load_hub_config
from app.services.config_service import HubSettings
from tests.conftest import make_hub_config, make_llm_config


def test_load_hub_config_takes_the_hub_part_of_the_hub_settings() -> None:
    loaded = HubSettings(hub=make_hub_config(retriever_top_k=123), llm=make_llm_config())
    with patch("app.services.config_service.hub_settings", return_value=loaded) as hub_settings:
        assert load_hub_config(5) is loaded.hub

    hub_settings.assert_called_once_with(5)


def test_current_hub_config_uses_the_hub_in_context() -> None:
    with patch("app.core.hub_config.load_hub_config") as load:
        with hub_id_context(7):
            current_hub_config()
        current_hub_config()

    assert load.call_args_list == [call(7), call(None)]
