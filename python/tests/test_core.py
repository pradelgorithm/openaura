from __future__ import annotations

import importlib.metadata

import openaura
from openaura.agents._core import model_api_key_env_var, model_id


def test_model_id_defaults_bare_names_to_anthropic():
    assert model_id("claude-sonnet-4-6") == "anthropic:claude-sonnet-4-6"
    assert model_id("openai:gpt-6.2-sol") == "openai:gpt-6.2-sol"


def test_model_api_key_env_var_for_supported_providers():
    assert model_api_key_env_var("claude-sonnet-4-6") == "ANTHROPIC_API_KEY"
    assert model_api_key_env_var("anthropic:claude-sonnet-4-6") == "ANTHROPIC_API_KEY"
    assert model_api_key_env_var("openai:gpt-6.2-sol") == "OPENAI_API_KEY"
    assert model_api_key_env_var("google:gemini-4-neon") == "GOOGLE_API_KEY"
    assert model_api_key_env_var("openrouter:anthropic/claude-sonnet-5.5") == "OPENROUTER_API_KEY"
    assert model_api_key_env_var("ollama:llama3.2") is None


def test_version_has_a_single_source():
    assert openaura.__version__ == importlib.metadata.version("open-aura")
