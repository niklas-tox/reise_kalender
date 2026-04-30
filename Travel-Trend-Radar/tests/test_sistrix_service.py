"""Unit tests for services/sistrix_service.py."""

import pytest

from services.sistrix_service import (
    _extract_volume,
    _mock_search_volume,
    fetch_volumes_for_keywords,
    get_search_volume,
)


# ---------------------------------------------------------------------------
# _mock_search_volume
# ---------------------------------------------------------------------------


class TestMockSearchVolume:
    def test_returns_integer(self):
        assert isinstance(_mock_search_volume("test"), int)

    def test_range(self):
        """Volume must fall within the documented 500–40 000 range."""
        for keyword in ["a", "Städtereise Deutschland", "Kreuzfahrt Mittelmeer 2026"]:
            v = _mock_search_volume(keyword)
            assert 500 <= v <= 40_000, f"Out of range for '{keyword}': {v}"

    def test_deterministic(self):
        """Same keyword must always return the same volume."""
        kw = "Busreise Bayern Herbst"
        assert _mock_search_volume(kw) == _mock_search_volume(kw)

    @pytest.mark.parametrize("keyword", ["", " ", "a", "Ü", "Fernreise Asien 2025"])
    def test_does_not_raise(self, keyword: str):
        assert isinstance(_mock_search_volume(keyword), int)


# ---------------------------------------------------------------------------
# _extract_volume
# ---------------------------------------------------------------------------


class TestExtractVolume:
    def test_searchvolume_field(self):
        data = {"answer": [{"kwdata": [{"searchvolume": 12_100}]}]}
        assert _extract_volume(data) == 12_100

    def test_volume_fallback_field(self):
        data = {"answer": [{"kwdata": [{"volume": 5_500}]}]}
        assert _extract_volume(data) == 5_500

    def test_globalvolume_field(self):
        data = {"answer": [{"kwdata": [{"globalvolume": 800}]}]}
        assert _extract_volume(data) == 800

    def test_returns_none_for_empty_answer(self):
        assert _extract_volume({"answer": []}) is None

    def test_returns_none_for_missing_kwdata(self):
        assert _extract_volume({"answer": [{}]}) is None

    def test_returns_none_for_empty_kwdata(self):
        assert _extract_volume({"answer": [{"kwdata": []}]}) is None

    def test_returns_none_for_unknown_fields(self):
        data = {"answer": [{"kwdata": [{"irrelevant_field": 999}]}]}
        assert _extract_volume(data) is None

    def test_returns_none_for_empty_dict(self):
        assert _extract_volume({}) is None

    def test_handles_string_volume(self):
        """Volume values returned as strings must still be parsed."""
        data = {"answer": [{"kwdata": [{"searchvolume": "3000"}]}]}
        assert _extract_volume(data) == 3_000


# ---------------------------------------------------------------------------
# get_search_volume (no API key → mock mode)
# ---------------------------------------------------------------------------


class TestGetSearchVolumeMockMode:
    def test_returns_dict_shape(self):
        result = get_search_volume("Reise Griechenland", api_key=None)
        assert "keyword" in result
        assert "volume" in result
        assert "is_mock" in result

    def test_is_mock_true_without_key(self):
        result = get_search_volume("test keyword", api_key="")
        assert result["is_mock"] is True

    def test_keyword_preserved(self):
        kw = "Wellness Urlaub"
        result = get_search_volume(kw, api_key=None)
        assert result["keyword"] == kw


# ---------------------------------------------------------------------------
# fetch_volumes_for_keywords
# ---------------------------------------------------------------------------


class TestFetchVolumesForKeywords:
    def test_returns_list(self):
        result = fetch_volumes_for_keywords(["Sommer Urlaub", "Städtereise"], api_key=None)
        assert isinstance(result, list)
        assert len(result) == 2

    def test_filters_blank_keywords(self):
        result = fetch_volumes_for_keywords(["valid", "", "  "], api_key=None)
        assert len(result) == 1

    @pytest.mark.parametrize(
        "keywords",
        [
            ["Kreuzfahrt Nordsee", "Busreise Bayern", "Rundreise Österreich"],
            ["a"],
        ],
    )
    def test_each_result_has_volume(self, keywords: list[str]):
        results = fetch_volumes_for_keywords(keywords, api_key=None)
        for r in results:
            assert isinstance(r["volume"], int)
            assert r["volume"] > 0
