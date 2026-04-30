"""Unit tests for services/gemini_service.py."""

from unittest.mock import MagicMock, patch

import pytest

from services.gemini_service import (
    _build_keyword_prompt,
    _build_strategy_prompt,
    generate_keywords,
    generate_strategy,
)


# ---------------------------------------------------------------------------
# _build_keyword_prompt
# ---------------------------------------------------------------------------


class TestBuildKeywordPrompt:
    def test_contains_catalogs(self):
        prompt = _build_keyword_prompt(["Städtereisen", "Kreuzfahrten"], "Mai", "Q2 (Apr–Jun)")
        assert "Städtereisen" in prompt
        assert "Kreuzfahrten" in prompt

    def test_contains_month(self):
        prompt = _build_keyword_prompt(["Wellness"], "Oktober", "Q4 (Okt–Dez)")
        assert "Oktober" in prompt

    def test_contains_quarter(self):
        prompt = _build_keyword_prompt(["Fernreisen"], "März", "Q1 (Jan–Mrz)")
        assert "Q1" in prompt

    def test_single_catalog(self):
        prompt = _build_keyword_prompt(["Sommerurlaub"], "Juli", "Q3 (Jul–Sep)")
        assert "Sommerurlaub" in prompt

    @pytest.mark.parametrize("catalogs,month,quarter", [
        (["Städtereisen"], "Januar", "Q1 (Jan–Mrz)"),
        (["Fernreisen", "Kreuzfahrten"], "August", "Q3 (Jul–Sep)"),
        (["Wellness"], "Dezember", "Q4 (Okt–Dez)"),
    ])
    def test_returns_non_empty_string(
        self, catalogs: list[str], month: str, quarter: str
    ):
        prompt = _build_keyword_prompt(catalogs, month, quarter)
        assert isinstance(prompt, str) and len(prompt) > 20


# ---------------------------------------------------------------------------
# _build_strategy_prompt
# ---------------------------------------------------------------------------


class TestBuildStrategyPrompt:
    _sample_data = [
        {"keyword": "Städtereise Berlin", "volume": 22_000},
        {"keyword": "Kurzurlaub Mai", "volume": 8_000},
        {"keyword": "Busreise Deutschland", "volume": 1_200},
    ]

    def test_contains_all_keywords(self):
        prompt = _build_strategy_prompt(
            ["Städtereisen"], "Mai", "Q2 (Apr–Jun)", self._sample_data
        )
        for item in self._sample_data:
            assert item["keyword"] in prompt

    def test_contains_volumes(self):
        prompt = _build_strategy_prompt(
            ["Städtereisen"], "Mai", "Q2 (Apr–Jun)", self._sample_data
        )
        assert "22" in prompt  # part of 22.000

    def test_returns_non_empty_string(self):
        prompt = _build_strategy_prompt(
            ["Fernreisen"], "September", "Q3 (Jul–Sep)", self._sample_data
        )
        assert isinstance(prompt, str) and len(prompt) > 50


# ---------------------------------------------------------------------------
# generate_keywords – demo mode (no API key)
# ---------------------------------------------------------------------------


class TestGenerateKeywordsDemoMode:
    def test_returns_three_keywords_without_key(self):
        keywords, is_demo = generate_keywords(["Wellness"], "März", "Q1 (Jan–Mrz)", api_key=None)
        assert len(keywords) == 3
        assert is_demo is True

    def test_returns_strings(self):
        keywords, _ = generate_keywords(["Rundreisen"], "Mai", "Q2 (Apr–Jun)", api_key="")
        assert all(isinstance(k, str) for k in keywords)


# ---------------------------------------------------------------------------
# generate_keywords – live mode (mocked Gemini client)
# ---------------------------------------------------------------------------


class TestGenerateKeywordsLiveMode:
    def test_parses_comma_separated_response(self):
        mock_response = MagicMock()
        mock_response.text = "Pfingstreise Bayern, Kurzurlaub Deutschland, Städtetrip"
        with patch("services.gemini_service._call_gemini", return_value="Pfingstreise Bayern, Kurzurlaub Deutschland, Städtetrip"):
            keywords, is_demo = generate_keywords(
                ["Städtereisen"], "Mai", "Q2 (Apr–Jun)", api_key="fake-key"
            )
        assert keywords == ["Pfingstreise Bayern", "Kurzurlaub Deutschland", "Städtetrip"]
        assert is_demo is False

    def test_falls_back_on_api_error(self):
        with patch("services.gemini_service._call_gemini", side_effect=RuntimeError("API error")):
            keywords, is_demo = generate_keywords(
                ["Wellness"], "Juni", "Q2 (Apr–Jun)", api_key="fake-key"
            )
        assert len(keywords) == 3
        assert is_demo is True


# ---------------------------------------------------------------------------
# generate_strategy – demo mode
# ---------------------------------------------------------------------------


class TestGenerateStrategyDemoMode:
    _kd = [{"keyword": "Sommer Reise", "volume": 15_000}]

    def test_returns_demo_text_without_key(self):
        text, is_demo = generate_strategy(
            ["Sommerurlaub"], "Juli", "Q3 (Jul–Sep)", self._kd, api_key=None
        )
        assert is_demo is True
        assert isinstance(text, str) and len(text) > 0

    def test_demo_text_mentions_keyword(self):
        text, _ = generate_strategy(
            ["Sommerurlaub"], "Juli", "Q3 (Jul–Sep)", self._kd, api_key=""
        )
        assert "Sommer Reise" in text


# ---------------------------------------------------------------------------
# generate_strategy – live mode
# ---------------------------------------------------------------------------


class TestGenerateStrategyLiveMode:
    _kd = [{"keyword": "Kreuzfahrt Mittelmeer", "volume": 31_000}]

    def test_returns_model_text(self):
        expected = "Fokus auf Mittelmeer-Kreuzfahrten legen."
        with patch("services.gemini_service._call_gemini", return_value=expected):
            text, is_demo = generate_strategy(
                ["Kreuzfahrten"], "August", "Q3 (Jul–Sep)", self._kd, api_key="fake-key"
            )
        assert text == expected
        assert is_demo is False

    def test_falls_back_on_api_error(self):
        with patch("services.gemini_service._call_gemini", side_effect=RuntimeError("err")):
            text, is_demo = generate_strategy(
                ["Fernreisen"], "März", "Q1 (Jan–Mrz)", self._kd, api_key="fake-key"
            )
        assert is_demo is True
        assert "Fehler" in text
