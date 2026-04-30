"""Gemini API service for the Travel Trend Radar.

Provides two distinct AI calls:
1. ``generate_keywords``: derives 3 high-relevance SEO keywords from catalog
   and time-period context (Step A).
2. ``generate_strategy``: writes a strategic marketing summary based on
   catalog context and real/mock search-volume data (Step C).

The module uses the google-genai SDK (``from google import genai``).
All secrets are read only from the caller-supplied api_key argument;
they are never logged or surfaced in error messages.
"""

from __future__ import annotations

import logging
from typing import Optional

from google import genai

logger = logging.getLogger(__name__)

_DEFAULT_MODEL = "gemini-2.0-flash"

# Fallback keywords used when no API key is configured.
_DEMO_KEYWORDS = ["Städtereise Deutschland", "Sommer Urlaubsreise", "Gruppenreise buchen"]


def _build_keyword_prompt(catalogs: list[str], month: str, quarter: str) -> str:
    """Builds the Step-A prompt for SEO keyword generation.

    Args:
        catalogs: List of selected catalog names (1–2 items).
        month: Target month in German (e.g. "Mai").
        quarter: Target quarter (e.g. "Q2 (Apr–Jun)").

    Returns:
        Prompt string for the Gemini keyword-generation call.
    """
    catalog_str = " und ".join(catalogs)
    return (
        f"Basierend auf den Katalogen '{catalog_str}' und dem kommenden Monat "
        f"{month} ({quarter}), generiere genau 3 hochrelevante SEO-Reise-Suchbegriffe "
        f"(Keywords) auf Deutsch. "
        f"Gib NUR die 3 Keywords aus, getrennt durch Kommas, ohne Nummerierung oder "
        f"zusätzlichen Text."
    )


def _build_strategy_prompt(
    catalogs: list[str],
    month: str,
    quarter: str,
    keyword_data: list[dict],
) -> str:
    """Builds the Step-C prompt for the strategic marketing summary.

    Args:
        catalogs: List of selected catalog names.
        month: Target month in German.
        quarter: Target quarter.
        keyword_data: List of dicts with 'keyword' and 'volume' keys.

    Returns:
        Prompt string for the Gemini strategy-generation call.
    """
    catalog_str = " und ".join(catalogs)
    trends_lines = "\n".join(
        f"- \"{item['keyword']}\": {item['volume']:,} Suchanfragen/Monat".replace(",", ".")
        for item in keyword_data
    )

    return (
        f"Du bist Travel Marketing Director eines deutschen Reiseunternehmens. "
        f"Hier sind die aktuellen Daten für den kommenden Zeitraum:\n\n"
        f"Kataloge: {catalog_str}\n"
        f"Monat: {month} ({quarter})\n"
        f"Keyword-Trend-Daten (Suchvolumen):\n{trends_lines}\n\n"
        f"Schreibe eine prägnante, strategische Zusammenfassung auf Deutsch "
        f"(maximal 3 Absätze). "
        f"Sage dem Team konkret, worauf es im Vertrieb und Marketing fokussieren soll, "
        f"basierend auf diesen Suchvolumina. "
        f"Sei direkt, handlungsorientiert und nenne konkrete Maßnahmen. "
        f"Nutze Markdown-Fettschrift (**Wort**) für die wichtigsten Schlüsselbegriffe."
    )


def _call_gemini(prompt: str, api_key: str) -> str:
    """Sends a single text prompt to the Gemini API and returns the response text.

    Args:
        prompt: The user prompt to send.
        api_key: Gemini API key.

    Returns:
        Response text from the model.

    Raises:
        RuntimeError: When the API call fails after logging a neutral warning.
    """
    try:
        client = genai.Client(api_key=api_key.strip())
        response = client.models.generate_content(
            model=_DEFAULT_MODEL,
            contents=prompt,
        )
        return response.text or ""
    except Exception as exc:  # noqa: BLE001
        logger.warning("Gemini API call failed: %s", type(exc).__name__)
        raise RuntimeError("Gemini API call failed") from exc


def generate_keywords(
    catalogs: list[str],
    month: str,
    quarter: str,
    api_key: Optional[str],
) -> tuple[list[str], bool]:
    """Step A: Asks Gemini to derive 3 relevant German SEO keywords.

    Args:
        catalogs: Selected catalog names (1–2 items).
        month: Target month in German.
        quarter: Target quarter label.
        api_key: Gemini API key, or None/empty for demo mode.

    Returns:
        A tuple of (keywords list, is_demo flag).
        In demo mode returns ``_DEMO_KEYWORDS`` with ``is_demo=True``.
    """
    if not api_key or not api_key.strip():
        logger.info("No GEMINI_API_KEY configured; using demo keywords.")
        return _DEMO_KEYWORDS.copy(), True

    prompt = _build_keyword_prompt(catalogs, month, quarter)

    try:
        raw = _call_gemini(prompt, api_key)
        keywords = [kw.strip().strip("\"'") for kw in raw.split(",") if kw.strip()]
        # Limit to exactly 3 and filter empty strings.
        keywords = [k for k in keywords if k][:3]
        if not keywords:
            raise ValueError("Empty keyword list from model response")
        return keywords, False
    except (RuntimeError, ValueError):
        logger.warning("Falling back to demo keywords due to API error.")
        return _DEMO_KEYWORDS.copy(), True


def generate_strategy(
    catalogs: list[str],
    month: str,
    quarter: str,
    keyword_data: list[dict],
    api_key: Optional[str],
) -> tuple[str, bool]:
    """Step C: Asks Gemini to write a strategic marketing summary.

    Args:
        catalogs: Selected catalog names.
        month: Target month in German.
        quarter: Target quarter label.
        keyword_data: List of dicts with 'keyword' and 'volume' keys from Sistrix.
        api_key: Gemini API key, or None/empty for demo mode.

    Returns:
        A tuple of (strategy text, is_demo flag).
        In demo mode returns a placeholder summary.
    """
    if not api_key or not api_key.strip():
        top = max(keyword_data, key=lambda x: x["volume"], default=None)
        top_kw = f"**{top['keyword']}**" if top else "Ihrem Top-Keyword"
        demo_text = (
            f"**Demo-Modus** – Kein GEMINI_API_KEY konfiguriert.\n\n"
            f"Auf Basis der Suchvolumen-Daten für **{month} ({quarter})** "
            f"zeigt sich für die Kataloge **{' und '.join(catalogs)}** folgendes Bild: "
            f"Das stärkste Keyword ist {top_kw}. "
            f"Priorisieren Sie Kampagnen rund um diese Suchanfrage.\n\n"
            f"Setzen Sie `GEMINI_API_KEY` in Ihrer `.env`-Datei, um vollständige "
            f"KI-Empfehlungen zu erhalten."
        )
        return demo_text, True

    prompt = _build_strategy_prompt(catalogs, month, quarter, keyword_data)

    try:
        text = _call_gemini(prompt, api_key)
        return text, False
    except RuntimeError:
        return (
            "**Fehler:** Die KI-Zusammenfassung konnte nicht generiert werden. "
            "Bitte GEMINI_API_KEY und Netzwerkverbindung prüfen.",
            True,
        )
