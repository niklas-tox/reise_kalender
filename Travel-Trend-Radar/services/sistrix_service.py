"""Sistrix keyword search-volume service.

Wraps the Sistrix Keyword API endpoint. Provides a mock fallback when no API
key is configured so the app remains fully functional during development.

TODO: Replace mock_search_volume() with the real Sistrix API once the key
      is available. The expected contract is documented in get_search_volume().
"""

from __future__ import annotations

import logging
from typing import Optional

import requests

logger = logging.getLogger(__name__)

# Sistrix API base URL and default request timeout (seconds).
_BASE_URL = "https://api.sistrix.com/keyword.seo"
_TIMEOUT = 10

# Search-volume field names tried in order of precedence.
# Sistrix may use different field names depending on API version and module.
_VOLUME_FIELDS = ("searchvolume", "search_volume", "globalvolume", "volume", "num")


def _extract_volume(response_json: dict) -> Optional[int]:
    """Traverses a Sistrix JSON response and returns the first search volume found.

    Args:
        response_json: Parsed JSON from the Sistrix API.

    Returns:
        Integer search volume, or None when no matching field is found.
    """
    try:
        answer = response_json.get("answer", [])
        if not answer:
            return None
        kw_entries = answer[0].get("kwdata", [])
        if not kw_entries:
            return None
        entry = kw_entries[0]
        for field in _VOLUME_FIELDS:
            value = entry.get(field)
            if value is not None:
                return int(value)
    except (KeyError, IndexError, TypeError, ValueError):
        pass
    return None


def _mock_search_volume(keyword: str) -> int:
    """Returns a deterministic pseudo-random volume derived from the keyword text.

    Uses a simple polynomial hash so the same keyword always yields the same
    mock value, making UI demos reproducible without live API access.

    Args:
        keyword: The keyword string.

    Returns:
        Simulated monthly search volume in the range 500–40 000.
    """
    h = 0
    for char in keyword:
        h = ((h * 31) + ord(char)) & 0x7FFFFFFF
    return 500 + (h % 39_501)


def get_search_volume(keyword: str, api_key: Optional[str]) -> dict:
    """Fetches the monthly search volume for a keyword from the Sistrix API.

    Falls back to mock data when ``api_key`` is empty or the API call fails,
    so callers always receive a consistent result shape.

    Args:
        keyword: German SEO keyword to look up.
        api_key: Sistrix API key. Pass None or empty string for mock mode.

    Returns:
        A dict with keys:
        - ``keyword`` (str): the original keyword
        - ``volume`` (int): monthly search volume
        - ``is_mock`` (bool): True when the value was generated from mock data
    """
    if not api_key or not api_key.strip():
        return {
            "keyword": keyword,
            "volume": _mock_search_volume(keyword),
            "is_mock": True,
        }

    params = {
        "api_key": api_key.strip(),
        "kw": keyword,
        "country": "de",
        "format": "json",
    }

    try:
        response = requests.get(_BASE_URL, params=params, timeout=_TIMEOUT)
        response.raise_for_status()
        data = response.json()
        volume = _extract_volume(data)

        if volume is None:
            logger.warning(
                "Sistrix response contained no recognisable volume field for keyword '%s'.",
                keyword,
            )
            return {
                "keyword": keyword,
                "volume": _mock_search_volume(keyword),
                "is_mock": True,
            }

        return {"keyword": keyword, "volume": volume, "is_mock": False}

    except requests.HTTPError as exc:
        logger.warning(
            "Sistrix API HTTP error for keyword '%s': %s", keyword, type(exc).__name__
        )
    except requests.RequestException as exc:
        logger.warning(
            "Sistrix API request failed for keyword '%s': %s", keyword, type(exc).__name__
        )
    except (ValueError, KeyError) as exc:
        logger.warning(
            "Sistrix API response parsing failed for keyword '%s': %s",
            keyword,
            type(exc).__name__,
        )

    # All error paths fall back to mock data so the UI stays functional.
    return {"keyword": keyword, "volume": _mock_search_volume(keyword), "is_mock": True}


def fetch_volumes_for_keywords(keywords: list[str], api_key: Optional[str]) -> list[dict]:
    """Fetches search volumes for a list of keywords.

    Args:
        keywords: List of German SEO keywords.
        api_key: Sistrix API key, or None/empty for mock mode.

    Returns:
        List of result dicts (see get_search_volume() return type).
    """
    return [get_search_volume(kw.strip(), api_key) for kw in keywords if kw.strip()]
