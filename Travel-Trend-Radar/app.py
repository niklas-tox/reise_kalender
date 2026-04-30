"""Travel Trend Radar – Streamlit application entry point.

Predictive marketing tool for travel agencies. Combines catalog selection,
time-period context, Sistrix keyword search-volume data and Gemini AI to
generate strategic marketing forecasts.

Workflow:
    Step A  Gemini derives 3 highly relevant German SEO keywords.
    Step B  Sistrix Keyword API fetches real monthly search volumes.
    Step C  Gemini writes a strategic marketing summary from the combined data.

Run:
    streamlit run app.py
"""

from __future__ import annotations

import logging
import os

import streamlit as st
from dotenv import load_dotenv

from services.gemini_service import generate_keywords, generate_strategy
from services.sistrix_service import fetch_volumes_for_keywords

# ---------------------------------------------------------------------------
# Bootstrap
# ---------------------------------------------------------------------------

load_dotenv()
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s  %(levelname)-8s  %(name)s  %(message)s",
)
logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Constants
# ---------------------------------------------------------------------------

CATALOGS: list[str] = [
    "Städtereisen",
    "Sommerurlaub",
    "Fernreisen",
    "Kreuzfahrten",
    "Wellness",
    "Rundreisen",
]

MONTHS: list[str] = [
    "Januar", "Februar", "März", "April", "Mai", "Juni",
    "Juli", "August", "September", "Oktober", "November", "Dezember",
]

QUARTERS: list[str] = [
    "Q1 (Jan–Mrz)",
    "Q2 (Apr–Jun)",
    "Q3 (Jul–Sep)",
    "Q4 (Okt–Dez)",
]

_QUARTER_MAP: dict[str, int] = {
    "Q1 (Jan–Mrz)": 0,
    "Q2 (Apr–Jun)": 3,
    "Q3 (Jul–Sep)": 6,
    "Q4 (Okt–Dez)": 9,
}

# ---------------------------------------------------------------------------
# Page configuration
# ---------------------------------------------------------------------------

st.set_page_config(
    page_title="Travel Trend Radar",
    page_icon="📡",
    layout="wide",
    initial_sidebar_state="expanded",
)

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _default_quarter_for_month(month: str) -> str:
    """Returns the default quarter label for the given month name.

    Args:
        month: German month name (e.g. "Mai").

    Returns:
        Matching quarter label string.
    """
    idx = MONTHS.index(month) if month in MONTHS else 0
    if idx < 3:
        return QUARTERS[0]
    if idx < 6:
        return QUARTERS[1]
    if idx < 9:
        return QUARTERS[2]
    return QUARTERS[3]


def _trend_delta_label(volume: int) -> tuple[str, str]:
    """Returns a human-readable volume category and a Streamlit delta indicator.

    Args:
        volume: Monthly search volume.

    Returns:
        Tuple of (category label, delta string for st.metric).
    """
    if volume >= 20_000:
        return "Sehr hohes Volumen", "+++ Sehr stark"
    if volume >= 8_000:
        return "Hohes Volumen", "++ Stark"
    if volume >= 3_000:
        return "Mittleres Volumen", "+ Mittel"
    return "Geringes Volumen", "~ Gering"


def _volume_bar_html(volume: int, max_volume: int, color: str) -> str:
    """Renders a thin inline progress bar as HTML.

    Args:
        volume: Current value.
        max_volume: Maximum value (determines bar width percentage).
        color: CSS color string for the bar fill.

    Returns:
        HTML string containing the bar.
    """
    pct = min(int(volume / max_volume * 100), 100) if max_volume > 0 else 0
    return (
        f'<div style="background:#e2e8f0;border-radius:6px;height:8px;margin-top:4px;">'
        f'<div style="width:{pct}%;background:{color};height:8px;border-radius:6px;'
        f'transition:width 0.4s ease;"></div></div>'
    )


# ---------------------------------------------------------------------------
# Session state initialisation
# ---------------------------------------------------------------------------

if "result" not in st.session_state:
    st.session_state["result"] = None

# ---------------------------------------------------------------------------
# Sidebar
# ---------------------------------------------------------------------------

with st.sidebar:
    st.markdown("## ⚙️ Einstellungen")
    st.divider()

    st.markdown("### Kataloge")
    selected_catalogs: list[str] = st.multiselect(
        "Bis zu 2 Kataloge auswählen",
        options=CATALOGS,
        default=["Städtereisen"],
        max_selections=2,
        help="Wähle 1–2 Reisekataloge, für die der Trend analysiert werden soll.",
    )

    st.markdown("### Zeitraum")
    selected_month: str = st.selectbox(
        "Ziel-Monat",
        options=MONTHS,
        index=4,  # default: Mai
    )
    default_q_idx = QUARTERS.index(_default_quarter_for_month(selected_month))
    selected_quarter: str = st.selectbox(
        "Quartal",
        options=QUARTERS,
        index=default_q_idx,
    )

    st.divider()
    st.markdown("### API-Konfiguration")

    gemini_key = st.text_input(
        "Gemini API-Key",
        value=os.environ.get("GEMINI_API_KEY", ""),
        type="password",
        help="Erhältlich unter https://aistudio.google.com/app/apikey",
        placeholder="AIza...",
        autocomplete="off",
    )
    sistrix_key = st.text_input(
        "Sistrix API-Key",
        value=os.environ.get("SISTRIX_API_KEY", ""),
        type="password",
        help="Leer lassen für Demo-Modus mit simulierten Suchvolumina.",
        placeholder="Optional",
        autocomplete="off",
    )

    if not gemini_key:
        st.warning("Kein Gemini API-Key – Demo-Modus aktiv.", icon="⚠️")
    if not sistrix_key:
        st.info("Kein Sistrix-Key – Suchvolumina werden simuliert.", icon="ℹ️")

    st.divider()
    run_button = st.button(
        "Trends & Daten analysieren",
        type="primary",
        use_container_width=True,
        disabled=len(selected_catalogs) == 0,
    )

# ---------------------------------------------------------------------------
# Main header
# ---------------------------------------------------------------------------

st.markdown(
    "<h1 style='margin-bottom:0'>📡 Travel Trend Radar</h1>"
    "<p style='color:#64748b;margin-top:4px;font-size:1rem;'>"
    "Predictive Marketing Dashboard &ndash; Katalog-Trends, Keyword-Daten und "
    "KI-Strategie auf einen Blick.</p>",
    unsafe_allow_html=True,
)
st.divider()

# ---------------------------------------------------------------------------
# Analysis pipeline
# ---------------------------------------------------------------------------

if run_button:
    if not selected_catalogs:
        st.error("Bitte mindestens einen Katalog auswählen.")
        st.stop()

    logger.info(
        "Starting analysis: catalogs=%s month=%s quarter=%s",
        selected_catalogs,
        selected_month,
        selected_quarter,
    )

    # ---- Step A: Generate keywords via Gemini ----------------------------
    with st.status("**Schritt A:** Keywords via Gemini generieren…", expanded=True) as step_a:
        st.write(
            f"Kataloge: **{', '.join(selected_catalogs)}** · "
            f"Zeitraum: **{selected_month} / {selected_quarter}**"
        )
        keywords, kw_is_demo = generate_keywords(
            catalogs=selected_catalogs,
            month=selected_month,
            quarter=selected_quarter,
            api_key=gemini_key or None,
        )
        if kw_is_demo:
            st.warning("Demo-Keywords werden verwendet (kein Gemini API-Key).")
        else:
            st.success(f"3 Keywords identifiziert: {', '.join(keywords)}")
        step_a.update(label="**Schritt A:** Keywords generiert", state="complete")

    # ---- Step B: Fetch search volumes from Sistrix -----------------------
    with st.status("**Schritt B:** Suchvolumina via Sistrix abrufen…", expanded=True) as step_b:
        keyword_data = fetch_volumes_for_keywords(
            keywords=keywords,
            api_key=sistrix_key or None,
        )
        mock_count = sum(1 for d in keyword_data if d["is_mock"])
        if mock_count == len(keyword_data):
            st.warning("Alle Volumina sind simuliert (kein Sistrix API-Key).")
        elif mock_count > 0:
            st.warning(f"{mock_count} von {len(keyword_data)} Volumina sind simuliert.")
        else:
            st.success("Suchvolumina erfolgreich von Sistrix geladen.")
        step_b.update(label="**Schritt B:** Suchvolumina ermittelt", state="complete")

    # ---- Step C: Generate strategic summary via Gemini -------------------
    with st.status("**Schritt C:** Strategie-Zusammenfassung generieren…", expanded=True) as step_c:
        strategy_text, strat_is_demo = generate_strategy(
            catalogs=selected_catalogs,
            month=selected_month,
            quarter=selected_quarter,
            keyword_data=keyword_data,
            api_key=gemini_key or None,
        )
        if strat_is_demo:
            st.warning("Demo-Zusammenfassung (kein Gemini API-Key).")
        else:
            st.success("Strategie-Report generiert.")
        step_c.update(label="**Schritt C:** Report fertiggestellt", state="complete")

    # Store result in session state so it persists across reruns.
    st.session_state["result"] = {
        "catalogs": selected_catalogs,
        "month": selected_month,
        "quarter": selected_quarter,
        "keywords": keywords,
        "keyword_data": keyword_data,
        "strategy": strategy_text,
        "kw_is_demo": kw_is_demo,
        "strat_is_demo": strat_is_demo,
    }
    logger.info("Analysis complete.")

# ---------------------------------------------------------------------------
# Results display
# ---------------------------------------------------------------------------

result = st.session_state.get("result")

if result:
    kd: list[dict] = result["keyword_data"]
    max_vol = max((d["volume"] for d in kd), default=1)
    bar_colors = ["#6366f1", "#8b5cf6", "#a78bfa"]

    # ---- Context badge ---------------------------------------------------
    st.markdown(
        f"<div style='display:inline-flex;gap:8px;flex-wrap:wrap;margin-bottom:8px;'>"
        + "".join(
            f"<span style='background:#ede9fe;color:#5b21b6;padding:3px 10px;"
            f"border-radius:20px;font-size:0.8rem;font-weight:600;'>{c}</span>"
            for c in result["catalogs"]
        )
        + f"<span style='background:#e0f2fe;color:#0369a1;padding:3px 10px;"
          f"border-radius:20px;font-size:0.8rem;font-weight:600;'>"
          f"{result['month']} · {result['quarter']}</span>"
        + "</div>",
        unsafe_allow_html=True,
    )

    st.divider()

    # ---- Keyword volume metrics ------------------------------------------
    st.markdown("#### Keyword-Trend-Daten")

    if result["kw_is_demo"]:
        st.caption("⚠️ Simulierte Keyword-Daten (Demo-Modus)")

    cols = st.columns(len(kd) or 1)
    for col, item, color in zip(cols, kd, bar_colors):
        category, delta = _trend_delta_label(item["volume"])
        with col:
            st.metric(
                label=f'"{item["keyword"]}"',
                value=f'{item["volume"]:,}'.replace(",", "."),
                delta=delta,
                delta_color="normal",
                help=f"Monatliche Suchanfragen in Deutschland · {category}",
            )
            st.markdown(
                _volume_bar_html(item["volume"], max_vol, color),
                unsafe_allow_html=True,
            )
            source = "Sistrix (Live)" if not item["is_mock"] else "Simuliert"
            st.caption(f"Quelle: {source}")

    st.divider()

    # ---- Volume comparison table ----------------------------------------
    with st.expander("Detaillierte Volumen-Tabelle anzeigen", expanded=False):
        rows = []
        for item in kd:
            category, _ = _trend_delta_label(item["volume"])
            rows.append(
                {
                    "Keyword": item["keyword"],
                    "Suchvolumen / Monat": f'{item["volume"]:,}'.replace(",", "."),
                    "Kategorie": category,
                    "Datenquelle": "Sistrix (Live)" if not item["is_mock"] else "Simuliert",
                }
            )
        st.table(rows)

    # ---- Strategic summary ----------------------------------------------
    st.markdown("#### Strategische Empfehlung")

    if result["strat_is_demo"]:
        st.caption("⚠️ Demo-Zusammenfassung (kein Gemini API-Key)")

    st.info(result["strategy"], icon="🎯")

    # ---- Footer ---------------------------------------------------------
    st.divider()
    st.caption(
        "Travel Trend Radar · "
        "KI: Google Gemini · "
        "Keyword-Daten: Sistrix (oder Demo-Modus) · "
        "Alle Daten dienen als Entscheidungsunterstützung."
    )

else:
    # ---- Idle state ------------------------------------------------------
    st.markdown(
        "<div style='text-align:center;padding:60px 0;color:#94a3b8;'>"
        "<div style='font-size:3rem;'>📡</div>"
        "<p style='font-size:1.1rem;font-weight:600;margin-top:12px;'>Bereit zur Analyse</p>"
        "<p style='max-width:420px;margin:8px auto 0;font-size:0.9rem;'>"
        "Wähle links Katalog und Zeitraum, dann klicke auf "
        "<strong>Trends &amp; Daten analysieren</strong>.</p>"
        "</div>",
        unsafe_allow_html=True,
    )
