import sys
import os
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import streamlit as st
import pandas as pd
import numpy as np
import json
import html as html_lib
import plotly.graph_objects as go

# Import database and inference functions
from src.serving.db_utils import get_predictions_history, get_all_candles
from src.ingestion.fetcher import fetch_and_cache, fetch_and_cache_multi
from src.models.predict import predict_latest
from src.models.train import train_pipeline

# ----------------- PAGE CONFIG -----------------
st.set_page_config(
    page_title="Stock Holmes | Gold, five minutes out",
    page_icon="🕵️‍♂️",
    layout="wide",
    initial_sidebar_state="collapsed",
)

# ----------------- DESIGN TOKENS -----------------
# "Assay slip": a cool grey paper, slate ink, and gold kept for the ingot alone.
PAPER = "#EEF0EF"      # page
SLIP = "#E3E6E5"       # recessed surfaces, table stripes
RULE = "#C9CFD0"       # hairlines and grid
INK = "#18222E"        # text, price line
GRAPHITE = "#56616C"   # secondary text
GOLD = "#A97C25"       # ingot + small gold details
GOLD_DEEP = "#6B4B10"  # engraved text on the ingot
UP = "#2D6A50"         # verdigris
DOWN = "#A3392C"       # cinnabar
FLAT = "#7C858D"       # pewter

DIR_COLOR = {"UP": UP, "DOWN": DOWN, "FLAT": FLAT}
DIR_WORD = {"UP": "Up", "DOWN": "Down", "FLAT": "Flat"}
FONT_STACK = "Archivo, 'Helvetica Neue', Arial, sans-serif"

st.markdown(f"""
<style>
@import url('https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,300..900&display=swap');

:root {{
  --paper: {PAPER}; --slip: {SLIP}; --rule: {RULE}; --ink: {INK};
  --graphite: {GRAPHITE}; --gold: {GOLD}; --gold-deep: {GOLD_DEEP};
  --up: {UP}; --down: {DOWN}; --flat: {FLAT};
}}

html, body, .stApp, .stApp p, .stApp li, .stApp label, .stApp input, .stApp button,
.stApp [data-testid="stMarkdownContainer"], .stApp [data-baseweb="tab"] {{
  font-family: {FONT_STACK} !important;
  font-variant-numeric: tabular-nums;
}}
.stApp {{ background: var(--paper); color: var(--ink); }}
header[data-testid="stHeader"] {{ background: transparent; }}
.block-container {{ padding-top: 2.2rem; max-width: 1240px; }}

h1, h2, h3, h4 {{
  font-family: {FONT_STACK} !important;
  color: var(--ink) !important;
  font-stretch: 112%;
  font-weight: 750 !important;
  letter-spacing: -0.01em;
}}
.stApp h3 {{ font-size: 1.35rem; margin-top: 0.6rem; }}
.stApp h4 {{ font-size: 1.05rem; }}

/* Sidebar */
[data-testid="stSidebar"] {{ background: var(--slip); border-right: 1px solid var(--rule); }}
[data-testid="stSidebar"] .stButton button {{
  width: 100%; justify-content: flex-start; border-radius: 3px;
  border: 1px solid var(--rule); background: var(--paper); color: var(--ink);
}}
[data-testid="stSidebar"] .stButton button:hover {{ border-color: var(--ink); }}

/* Masthead */
.masthead {{
  display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between;
  gap: 0.75rem 2rem; border-bottom: 2px solid var(--ink); padding-bottom: 0.9rem; margin-bottom: 1.8rem;
}}
.wordmark {{
  font-stretch: 125%; font-weight: 850; font-size: clamp(1.9rem, 4vw, 2.7rem);
  line-height: 1; letter-spacing: -0.02em; color: var(--ink) !important; margin: 0; padding: 0 !important;
}}
.masthead p {{ margin: 0.45rem 0 0; color: var(--graphite); max-width: 58ch; font-size: 0.98rem; line-height: 1.45; }}
.freshness {{ color: var(--graphite); font-size: 0.88rem; text-align: right; line-height: 1.4; }}
.freshness strong {{ color: var(--ink); font-weight: 600; }}
.live-dot {{ display: inline-block; width: 7px; height: 7px; border-radius: 50%; background: var(--up);
  margin-right: 6px; vertical-align: 1px; }}
.live-dot.stale {{ background: var(--flat); }}

/* The ingot: the one loud thing on the page */
.ingot {{
  position: relative;
  clip-path: polygon(6% 0, 94% 0, 100% 100%, 0 100%);
  background: linear-gradient(172deg, #E9CB7C 0%, #D2A84B 38%, #B98D33 62%, #9C7322 100%);
  padding: 7px 9px;
  filter: drop-shadow(0 14px 18px rgba(24, 34, 46, 0.18));
}}
.ingot-face {{
  clip-path: polygon(4.5% 0, 95.5% 0, 100% 100%, 0 100%);
  background: linear-gradient(180deg, #F0D58E 0%, #DDB65E 55%, #C99D42 100%);
  padding: 1.6rem 3.2rem 1.5rem; text-align: center; overflow: hidden; position: relative;
}}
.ingot-face::after {{
  content: ""; position: absolute; inset: 0;
  background: linear-gradient(105deg, transparent 35%, rgba(255, 249, 228, 0.55) 50%, transparent 65%);
  transform: translateX(-120%);
}}
@media (prefers-reduced-motion: no-preference) {{
  .ingot-face::after {{ animation: sheen 1.8s 0.4s cubic-bezier(0.3, 0.6, 0.3, 1) 1 forwards; }}
}}
@keyframes sheen {{ to {{ transform: translateX(120%); }} }}
.ingot .mark {{ color: var(--gold-deep); font-size: 0.86rem; font-weight: 600; font-stretch: 118%;
  letter-spacing: 0.04em; text-shadow: 0 1px 0 rgba(255, 244, 210, 0.7); }}
.ingot .price {{
  font-stretch: 125%; font-weight: 820; font-size: clamp(2.6rem, 6.2vw, 4.4rem); line-height: 1.05;
  color: var(--gold-deep); margin: 0.35rem 0 0.4rem;
  text-shadow: 0 1px 0 rgba(255, 246, 214, 0.85), 0 -1px 0 rgba(90, 60, 10, 0.35);
}}
.ingot .price .cents {{ font-size: 0.55em; vertical-align: 0.62em; margin-left: 0.04em; }}
.ingot .stamp-line {{ color: var(--gold-deep); font-size: 0.82rem; opacity: 0.9;
  text-shadow: 0 1px 0 rgba(255, 244, 210, 0.6); }}
.ingot-caption {{ color: var(--graphite); font-size: 0.85rem; margin-top: 0.7rem; text-align: center; }}

/* The call */
.call {{ padding: 0.2rem 0 0 0.4rem; }}
.call .label {{ color: var(--graphite); font-size: 0.95rem; margin: 0; }}
.call .verdict {{ display: flex; align-items: center; gap: 0.55rem; font-stretch: 120%; font-weight: 820;
  font-size: clamp(2.4rem, 5vw, 3.3rem); line-height: 1; margin: 0.35rem 0 0.6rem; }}
.call .verdict svg {{ width: 0.62em; height: 0.62em; }}
.call .detail {{ color: var(--graphite); font-size: 0.92rem; line-height: 1.5; margin: 0 0 1rem; max-width: 46ch; }}
.call .detail strong {{ color: var(--ink); font-weight: 600; }}
.split {{ display: flex; height: 12px; border-radius: 2px; overflow: hidden; background: var(--slip); }}
.split span {{ display: block; height: 100%; }}
.split-legend {{ display: flex; justify-content: space-between; font-size: 0.84rem; color: var(--graphite); margin-top: 0.4rem; }}
.split-legend b {{ font-weight: 650; }}

/* Recent calls strip */
.record {{ margin: 2.2rem 0 1.4rem; padding: 1rem 0 0.9rem; border-top: 1px solid var(--rule); border-bottom: 1px solid var(--rule);
  display: flex; flex-wrap: wrap; align-items: center; gap: 0.8rem 2rem; }}
.record .summary {{ font-size: 0.95rem; color: var(--graphite); min-width: 16rem; flex: 1 1 16rem; }}
.record .summary strong {{ color: var(--ink); font-weight: 650; font-size: 1.05rem; }}
.ticks {{ display: flex; align-items: flex-end; gap: 3px; flex: 2 1 22rem; }}
.tick {{ flex: 1 1 0; max-width: 12px; min-width: 4px; height: 22px; border-radius: 1px; background: var(--ink); }}
.tick.wrong {{ background: var(--down); height: 14px; }}
.tick.pending {{ background: transparent; box-shadow: inset 0 0 0 1.5px var(--flat); height: 22px; }}
.record .key {{ font-size: 0.8rem; color: var(--graphite); display: flex; gap: 1rem; }}
.record .key i {{ display: inline-block; width: 8px; height: 12px; margin-right: 5px; vertical-align: -1px; background: var(--ink); }}
.record .key i.w {{ background: var(--down); height: 8px; }}
.record .key i.p {{ background: transparent; box-shadow: inset 0 0 0 1.5px var(--flat); }}

/* Tabs */
.stTabs [data-baseweb="tab-list"] {{ gap: 1.8rem; border-bottom: 1px solid var(--rule); }}
.stTabs [data-baseweb="tab"] {{ padding: 0.6rem 0; font-size: 0.98rem; color: var(--graphite); background: transparent; }}
.stTabs [aria-selected="true"] {{ color: var(--ink); font-weight: 650; }}
.stTabs [data-baseweb="tab-highlight"] {{ background-color: var(--ink); height: 2px; }}
.stTabs [data-baseweb="tab-border"] {{ display: none; }}

/* Figures row */
.figures {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr)); margin: 0.6rem 0 1.6rem; }}
.figure {{ padding: 0.2rem 1.4rem 0.2rem 0; margin-right: 1.4rem; border-right: 1px solid var(--rule); }}
.figure:last-child {{ border-right: none; }}
.figure .v {{ font-stretch: 118%; font-weight: 760; font-size: 2rem; line-height: 1.1; color: var(--ink); }}
.figure .n {{ color: var(--graphite); font-size: 0.88rem; line-height: 1.4; margin-top: 0.25rem; max-width: 30ch; }}
.figure .n .pos {{ color: var(--up); font-weight: 600; }}
.figure .n .neg {{ color: var(--down); font-weight: 600; }}

/* Tables */
.ledger-wrap {{ overflow-x: auto; margin-top: 0.6rem; }}
table.ledger {{ width: 100%; border-collapse: collapse; font-size: 0.9rem; color: var(--ink); }}
table.ledger th, table.ledger td {{ border: none; }}
table.ledger th {{ text-align: left; font-weight: 600; color: var(--graphite); padding: 0.55rem 0.8rem;
  border-bottom: 1.5px solid var(--ink); white-space: nowrap; }}
table.ledger td {{ padding: 0.5rem 0.8rem; border-bottom: 1px solid var(--rule); white-space: nowrap; }}
table.ledger td.num, table.ledger th.num {{ text-align: right; }}
table.ledger tbody tr:hover {{ background: var(--slip); }}
.dirword {{ font-weight: 650; }}
.result {{ display: inline-flex; align-items: center; gap: 0.4rem; }}
.result::before {{ content: ""; width: 8px; height: 8px; border-radius: 50%; background: currentColor; }}
.result.hit {{ color: var(--up); }} .result.miss {{ color: var(--down); }}
.result.wait {{ color: var(--flat); }} .result.wait::before {{ background: transparent; box-shadow: inset 0 0 0 1.5px currentColor; }}
.note {{ color: var(--graphite); font-size: 0.9rem; line-height: 1.5; max-width: 72ch; }}
.empty {{ border: 1px dashed var(--rule); padding: 1.4rem; color: var(--graphite); font-size: 0.95rem; }}

@media (max-width: 640px) {{
  .ingot-face {{ padding: 1.2rem 1.6rem; }}
  .freshness {{ text-align: left; }}
  .figure {{ border-right: none; border-bottom: 1px solid var(--rule); padding: 0.7rem 0; margin-right: 0; }}
}}
</style>
""", unsafe_allow_html=True)


def style_fig(fig, height=380, legend=True):
    """Apply the dashboard's chart styling to a Plotly figure."""
    fig.update_layout(
        height=height,
        paper_bgcolor="rgba(0,0,0,0)",
        plot_bgcolor="rgba(0,0,0,0)",
        font=dict(family=FONT_STACK, color=INK, size=12),
        margin=dict(l=8, r=8, t=12, b=8, autoexpand=True),
        hoverlabel=dict(bgcolor=PAPER, bordercolor=RULE, font=dict(family=FONT_STACK, color=INK)),
        showlegend=legend,
        legend=dict(orientation="h", yanchor="bottom", y=1.01, xanchor="left", x=0,
                    bgcolor="rgba(0,0,0,0)", font=dict(size=12, color=GRAPHITE)),
    )
    axis = dict(automargin=True, gridcolor=RULE, gridwidth=0.6, zeroline=False, linecolor=RULE,
                tickfont=dict(color=GRAPHITE, size=11), title_font=dict(color=GRAPHITE, size=12))
    fig.update_xaxes(**axis)
    fig.update_yaxes(**axis)
    return fig


def show_fig(fig):
    st.plotly_chart(fig, width="stretch", theme=None, config={"displayModeBar": False})


def empty_note(text):
    st.markdown(f'<div class="empty">{html_lib.escape(text)}</div>', unsafe_allow_html=True)


# Sidebar setup
st.sidebar.markdown("### Pipeline")
st.sidebar.caption("Refresh the data, retrain the model, or make a new call by hand. The scheduled job does this every five minutes on its own.")

# Helper to load .env manually if present
def load_env_dashboard():
    base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    env_path = os.path.join(base_dir, ".env")
    if os.path.exists(env_path):
        with open(env_path, "r", encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if line and not line.startswith("#") and "=" in line:
                    key, val = line.split("=", 1)
                    os.environ[key.strip()] = val.strip()

load_env_dashboard()

# Detect Streamlit Cloud to set default API key value to blank
abs_path = os.path.abspath(__file__).replace("\\", "/")
is_streamlit_cloud = abs_path.startswith("/app/") or abs_path.startswith("/mount/")

if is_streamlit_cloud:
    api_key_default = ""
else:
    api_key_default = os.getenv("TWELVE_DATA_API_KEY", "")

# Render a text input for Twelve Data API Key
api_key = st.sidebar.text_input("Twelve Data API Key", value=api_key_default, type="password")

if st.sidebar.button("Fetch latest prices"):
    with st.spinner("Fetching gold, EUR/USD and USD/JPY candles from Twelve Data…"):
        try:
            results = fetch_and_cache_multi(api_key=api_key)
            total_inserted = sum(v for v in results.values() if v > 0)
            st.sidebar.success(f"Stored {total_inserted} new candles across {len(results)} symbols.")
            for sym, count in results.items():
                if count >= 0:
                    st.sidebar.text(f"  {sym}: {count} new candles")
                else:
                    st.sidebar.warning(f"  {sym}: fetch failed (non-critical)")
            st.cache_data.clear()
        except Exception as e:
            import sys
            print(f"Ingestion error: {e}", file=sys.stderr)
            st.sidebar.error("Couldn't fetch prices. Check the API key and try again.")

if st.sidebar.button("Retrain model"):
    with st.spinner("Rebuilding features and retraining. This takes a minute…"):
        try:
            metrics = train_pipeline()
            st.sidebar.success(f"Retrained. Test accuracy {metrics.get('accuracy', 0.0):.1%}.")
            st.cache_data.clear()
        except Exception as e:
            import sys
            print(f"Training error: {e}", file=sys.stderr)
            st.sidebar.error("Retraining failed. Check that the database has candles, then see the server log.")

if st.sidebar.button("Make a call now"):
    with st.spinner("Making a five-minute call…"):
        try:
            res = predict_latest()
            if res:
                st.sidebar.success("New call saved.")
                st.cache_data.clear()
            else:
                st.sidebar.warning("No call was made. There may not be enough recent price history yet.")
        except Exception as e:
            import sys
            print(f"Inference error: {e}", file=sys.stderr)
            st.sidebar.error("Couldn't make a call. Retrain the model or fetch more prices first.")

def sync_data_from_github():
    import urllib.request
    import os
    
    # Only run sync on Streamlit Cloud (check path prefix to handle casing /mount/src/Stock-Holmes)
    abs_path = os.path.abspath(__file__).replace("\\", "/")
    if not (abs_path.startswith("/app/") or abs_path.startswith("/mount/")):
        return
        
    base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    db_path = os.path.join(base_dir, "data", "stock_holmes.db")
    log_path = os.path.join(base_dir, "data", "predictions_log.jsonl")
    metrics_path = os.path.join(base_dir, "src", "models", "metrics.json")
    
    urls = {
        db_path: "https://raw.githubusercontent.com/talhashady/stock-holmes/main/data/stock_holmes.db",
        log_path: "https://raw.githubusercontent.com/talhashady/stock-holmes/main/data/predictions_log.jsonl",
        metrics_path: "https://raw.githubusercontent.com/talhashady/stock-holmes/main/src/models/metrics.json"
    }
    
    for path, url in urls.items():
        temp_path = path + ".tmp"
        try:
            os.makedirs(os.path.dirname(path), exist_ok=True)
            req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
            with urllib.request.urlopen(req, timeout=5) as response:
                content = response.read()
                if len(content) > 0:
                    with open(temp_path, "wb") as f:
                        f.write(content)
                    if os.path.exists(temp_path):
                        if os.path.exists(path):
                            os.remove(path)
                        os.rename(temp_path, path)
        except Exception as e:
            print(f"[SYNC ERROR] Failed to sync {url} to {path}: {e}")
            if os.path.exists(temp_path):
                try:
                    os.remove(temp_path)
                except Exception:
                    pass

# ----------------- DATA LOADING -----------------
@st.cache_data(ttl=10)
def load_dashboard_data():
    # If running on Streamlit Cloud, fetch directly from GitHub to bypass dirty/conflicted local checkout files
    abs_path = os.path.abspath(__file__).replace("\\", "/")
    if abs_path.startswith("/app/") or abs_path.startswith("/mount/"):
        try:
            # 1. Fetch predictions history log directly from GitHub
            preds_url = "https://raw.githubusercontent.com/talhashady/stock-holmes/main/data/predictions_log.jsonl"
            preds = pd.read_json(preds_url, lines=True)
            
            if not preds.empty:
                preds["timestamp"] = preds["timestamp"].astype(str)
                if "predicted" in preds.columns:
                    preds["predicted_direction"] = preds["predicted"].map({"UP": 1, "DOWN": -1, "FLAT": 0})
                else:
                    preds["predicted_direction"] = 0
                    
                if "actual_close" in preds.columns and "spot_price_at_prediction" in preds.columns:
                    actual_dir = []
                    for _, row in preds.iterrows():
                        ac = row["actual_close"]
                        sp = row["spot_price_at_prediction"]
                        if pd.isna(ac) or ac is None or pd.isna(sp) or sp is None or sp == 0:
                            actual_dir.append(np.nan)
                        else:
                            change = (ac - sp) / sp
                            if change > 0.0001:
                                actual_dir.append(1)
                            elif change < -0.0001:
                                actual_dir.append(-1)
                            else:
                                actual_dir.append(0)
                    preds["actual_direction"] = actual_dir
                else:
                    preds["actual_direction"] = np.nan
                    
                if "spot_price_at_prediction" in preds.columns:
                    preds["current_close"] = preds["spot_price_at_prediction"]
                    
                preds = preds.sort_values(by="timestamp", ascending=False).reset_index(drop=True)
            
            # 2. Download sqlite database to /tmp/ to bypass file lock on container's local db
            import urllib.request
            import sqlite3
            
            db_url = "https://raw.githubusercontent.com/talhashady/stock-holmes/main/data/stock_holmes.db"
            temp_db = "/tmp/stock_holmes_cloud.db"
            
            os.makedirs(os.path.dirname(temp_db), exist_ok=True)
            req = urllib.request.Request(db_url, headers={'User-Agent': 'Mozilla/5.0'})
            with urllib.request.urlopen(req, timeout=5) as response:
                with open(temp_db, "wb") as f:
                    f.write(response.read())
            
            conn = sqlite3.connect(temp_db)
            candles = pd.read_sql_query("SELECT * FROM candles ORDER BY timestamp ASC", conn)
            conn.close()
            
            # 3. Fetch training metrics directly from GitHub
            metrics_url = "https://raw.githubusercontent.com/talhashady/stock-holmes/main/src/models/metrics.json"
            train_metrics = None
            try:
                req_metrics = urllib.request.Request(metrics_url, headers={'User-Agent': 'Mozilla/5.0'})
                with urllib.request.urlopen(req_metrics, timeout=5) as resp:
                    train_metrics = json.loads(resp.read().decode("utf-8"))
            except Exception:
                pass
                
            return preds, candles, train_metrics
        except Exception as cloud_err:
            st.sidebar.warning(f"Cloud load fallback: {cloud_err}")
            
    # Local fallback
    preds = get_predictions_history()
    candles = get_all_candles()
    
    # Load training metrics
    metrics_path = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "src", "models", "metrics.json")
    train_metrics = None
    if os.path.exists(metrics_path):
        with open(metrics_path, "r") as f:
            train_metrics = json.load(f)
            
    return preds, candles, train_metrics

preds, candles, train_metrics = load_dashboard_data()

# ----------------- SIDEBAR DIAGNOSTICS -----------------
st.sidebar.divider()
st.sidebar.markdown(
    f'<div class="note">{len(preds):,} calls logged<br>{len(candles):,} five-minute candles stored</div>',
    unsafe_allow_html=True,
)

# Check if we have data to display
if candles.empty:
    st.markdown('<div class="masthead"><div><h1 class="wordmark">Stock Holmes</h1></div></div>', unsafe_allow_html=True)
    empty_note("There are no price candles yet. Open the sidebar, add a Twelve Data API key and choose Fetch latest prices to build the database.")
    st.stop()


def fmt_time(ts, with_date=True):
    try:
        t = pd.Timestamp(ts)
    except Exception:
        return str(ts)
    return t.strftime("%-d %b %Y, %H:%M") if with_date else t.strftime("%H:%M")


def dir_label(pred_dir):
    return "UP" if pred_dir == 1 else "DOWN" if pred_dir == -1 else "FLAT"


ARROWS = {
    "UP": '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M5 1 L9.5 9 H0.5 Z" fill="currentColor"/></svg>',
    "DOWN": '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M5 9 L9.5 1 H0.5 Z" fill="currentColor"/></svg>',
    "FLAT": '<svg viewBox="0 0 10 10" aria-hidden="true"><rect x="0.5" y="3.8" width="9" height="2.4" fill="currentColor"/></svg>',
}

latest_candle = candles.iloc[-1]
latest_ts = pd.Timestamp(latest_candle["timestamp"])
age_hours = (pd.Timestamp.now('UTC').tz_localize(None) - latest_ts).total_seconds() / 3600
is_fresh = age_hours < 1

# ----------------- MASTHEAD -----------------
st.markdown(
    f"""
<div class="masthead">
  <div>
    <h1 class="wordmark">Stock Holmes</h1>
    <p>Calls on where spot gold will be five minutes from now, made by a LightGBM model and checked against what actually happened.</p>
  </div>
  <div class="freshness">
    <span class="live-dot{'' if is_fresh else ' stale'}"></span><strong>{'Updating' if is_fresh else 'Market quiet'}</strong><br>
    Prices through {fmt_time(latest_ts)} UTC
  </div>
</div>
""",
    unsafe_allow_html=True,
)

# ----------------- HERO: THE INGOT AND THE CALL -----------------
col_ingot, col_call = st.columns([1.3, 1], gap="large", vertical_alignment="center")

dollars, cents = f"{latest_candle['close']:,.2f}".split(".")
col_ingot.markdown(
    f"""
<div class="ingot" role="img" aria-label="Gold spot price ${latest_candle['close']:,.2f}">
  <div class="ingot-face">
    <div class="mark">XAU / USD spot</div>
    <div class="price">${dollars}<span class="cents">.{cents}</span></div>
    <div class="stamp-line">Last candle closed {fmt_time(latest_ts)} UTC</div>
  </div>
</div>
""",
    unsafe_allow_html=True,
)

resolved_all = pd.DataFrame()
if not preds.empty and "status" in preds.columns:
    resolved_all = preds[preds["status"] == "RESOLVED"]

if not preds.empty:
    latest_pred = preds.iloc[0]
    call = dir_label(latest_pred["predicted_direction"])
    conf = float(latest_pred["confidence"])
    p_down, p_flat, p_up = (float(latest_pred.get(k, 0) or 0) for k in ("prob_down", "prob_flat", "prob_up"))
    total = (p_down + p_flat + p_up) or 1.0

    meta_conf_val = latest_pred.get("meta_confidence")
    trust_txt = ""
    if pd.notna(meta_conf_val) and meta_conf_val is not None:
        trust_txt = f" The second-opinion model trusts this call <strong>{float(meta_conf_val):.0%}</strong>."

    target = latest_pred.get("target_timestamp")
    when_txt = f"Made at {fmt_time(latest_pred['timestamp'], False)}"
    if pd.notna(target) and target is not None:
        when_txt += f", settles at {fmt_time(target, False)} UTC"
    status = latest_pred.get("status", "PENDING")
    if status == "RESOLVED":
        hit = latest_pred["predicted_direction"] == latest_pred["actual_direction"]
        settle_txt = " It has settled: <strong>right</strong>." if hit else " It has settled: <strong>wrong</strong>."
    else:
        settle_txt = ""

    col_call.markdown(
        f"""
<div class="call">
  <p class="label">Next five minutes</p>
  <div class="verdict" style="color: {DIR_COLOR[call]}">{ARROWS[call]}{DIR_WORD[call]}</div>
  <p class="detail">{when_txt}. The model gives it <strong>{conf:.1%}</strong>.{trust_txt}{settle_txt}</p>
  <div class="split" aria-hidden="true">
    <span style="width:{p_down / total:.2%}; background:{DOWN}"></span>
    <span style="width:{p_flat / total:.2%}; background:{FLAT}"></span>
    <span style="width:{p_up / total:.2%}; background:{UP}"></span>
  </div>
  <div class="split-legend">
    <span style="color:{DOWN}">Down <b>{p_down:.0%}</b></span>
    <span>Flat <b>{p_flat:.0%}</b></span>
    <span style="color:{UP}">Up <b>{p_up:.0%}</b></span>
  </div>
</div>
""",
        unsafe_allow_html=True,
    )

    # ----------------- RECENT CALLS STRIP -----------------
    # The newest calls are often still waiting; show settled ones, plus whatever is open right now.
    waiting = preds.head(6)
    waiting = waiting[waiting.get("status", pd.Series("RESOLVED", index=waiting.index)) != "RESOLVED"]
    recent = pd.concat([waiting, resolved_all.head(48 - len(waiting))]).iloc[::-1]
    ticks = []
    for _, r in recent.iterrows():
        if r.get("status") != "RESOLVED" or pd.isna(r.get("actual_direction")):
            cls, word = "pending", "waiting"
        elif r["predicted_direction"] == r["actual_direction"]:
            cls, word = "", "right"
        else:
            cls, word = "wrong", "wrong"
        ticks.append(f'<span class="tick {cls}" title="{r["timestamp"]}: {DIR_WORD[dir_label(r["predicted_direction"])]}, {word}"></span>')

    if len(resolved_all):
        last20 = resolved_all.head(20)
        right = int((last20["predicted_direction"] == last20["actual_direction"]).sum())
        summary = f"<strong>{right} of the last {len(last20)}</strong> settled calls were right."
    else:
        summary = "No calls have settled yet."

    st.markdown(
        f"""
<div class="record">
  <div class="summary">{summary}<br>Each bar is one call, newest on the right.</div>
  <div class="ticks">{''.join(ticks)}</div>
  <div class="key"><span><i></i>Right</span><span><i class="w"></i>Wrong</span><span><i class="p"></i>Waiting</span></div>
</div>
""",
        unsafe_allow_html=True,
    )
else:
    col_call.markdown(
        '<div class="call"><p class="label">Next five minutes</p>'
        '<p class="detail">No calls yet. Choose Make a call now in the sidebar once there is enough price history.</p></div>',
        unsafe_allow_html=True,
    )

# ----------------- TABS -----------------
tab1, tab2, tab3, tab4 = st.tabs(["Price", "Calls against outcomes", "Model report", "Call log"])

with tab1:
    recent_candles = candles.tail(120).copy()
    recent_candles["timestamp"] = pd.to_datetime(recent_candles["timestamp"])
    lo, hi = recent_candles["low"].min(), recent_candles["high"].max()
    first, last = recent_candles["close"].iloc[0], recent_candles["close"].iloc[-1]
    move = (last - first) / first if first else 0
    st.markdown(
        f'<p class="note" style="margin-top:0.8rem">The last ten hours of five-minute candles. '
        f'Gold moved <strong style="color:{UP if move >= 0 else DOWN}">{move:+.2%}</strong>, '
        f'trading between ${lo:,.2f} and ${hi:,.2f}.</p>',
        unsafe_allow_html=True,
    )
    # Plot on a category axis so overnight and weekend gaps don't leave empty stretches.
    fig = go.Figure(go.Candlestick(
        x=recent_candles["timestamp"].dt.strftime("%-d %b %H:%M"),
        open=recent_candles["open"], high=recent_candles["high"],
        low=recent_candles["low"], close=recent_candles["close"],
        increasing=dict(line=dict(color=UP, width=1), fillcolor=UP),
        decreasing=dict(line=dict(color=DOWN, width=1), fillcolor=DOWN),
        name="XAU/USD",
    ))
    fig.update_layout(xaxis_rangeslider_visible=False)
    fig.update_xaxes(type="category", nticks=8, showgrid=False)
    fig.update_yaxes(tickprefix="$", tickformat=",.0f", side="right")
    show_fig(style_fig(fig, height=420, legend=False))

with tab2:
    if len(resolved_all) < 1:
        empty_note("No calls have settled yet. Each call settles five minutes after it is made, once the next price comes in.")
    else:
        window = st.segmented_control(
            "Show the most recent",
            ["1 hour", "6 hours", "24 hours", "Everything"],
            default="6 hours",
        ) or "6 hours"

        resolved_preds = resolved_all.copy()
        resolved_preds["target_dt"] = pd.to_datetime(resolved_preds["target_timestamp"])
        resolved_preds = resolved_preds.sort_values(by="target_dt")
        # Measure the window back from the newest settled call, so quiet markets still show data.
        hours = {"1 hour": 1, "6 hours": 6, "24 hours": 24}.get(window)
        if hours:
            cutoff = resolved_preds["target_dt"].max() - pd.Timedelta(hours=hours)
            resolved_preds = resolved_preds[resolved_preds["target_dt"] >= cutoff]

        if len(resolved_preds) < 2:
            empty_note("Fewer than two calls settled in this window. Pick a longer one.")
        else:
            hits = resolved_preds["predicted_direction"] == resolved_preds["actual_direction"]
            last_20 = hits.tail(20)
            st.markdown(
                f"""
<div class="figures">
  <div class="figure"><div class="v">{last_20.mean():.0%}</div><div class="n">right over the last {len(last_20)} calls in this window</div></div>
  <div class="figure"><div class="v">{hits.mean():.0%}</div><div class="n">right across all {len(resolved_preds):,} calls in this window</div></div>
</div>
""",
                unsafe_allow_html=True,
            )

            fig_pa = go.Figure()
            fig_pa.add_trace(go.Scatter(
                x=resolved_preds["target_timestamp"], y=resolved_preds["actual_close"],
                mode="lines", name="Price at settlement", line=dict(color=INK, width=1.4),
                hovertemplate="%{x}<br>$%{y:,.2f}<extra></extra>",
            ))

            threads = {True: ([], []), False: ([], [])}
            for _, row in resolved_preds.iterrows():
                y0, y1 = row["spot_price_at_prediction"], row["actual_close"]
                if pd.isna(y0) or pd.isna(y1) or y0 == 0 or y1 == 0:
                    continue
                xs, ys = threads[bool(row["predicted_direction"] == row["actual_direction"])]
                xs.extend([row["timestamp"], row["target_timestamp"], None])
                ys.extend([y0, y1, None])

            if threads[True][0]:
                fig_pa.add_trace(go.Scatter(x=threads[True][0], y=threads[True][1], mode="lines",
                                            line=dict(color=GOLD, width=1), name="Right call", hoverinfo="skip"))
            if threads[False][0]:
                fig_pa.add_trace(go.Scatter(x=threads[False][0], y=threads[False][1], mode="lines",
                                            line=dict(color=DOWN, width=1, dash="dot"), name="Wrong call", hoverinfo="skip"))

            for pred_val, group in resolved_preds.groupby("predicted"):
                color = DIR_COLOR.get(pred_val, FLAT)
                fig_pa.add_trace(go.Scatter(
                    x=group["timestamp"], y=group["spot_price_at_prediction"], mode="markers",
                    name=f"Called {DIR_WORD.get(pred_val, pred_val).lower()}",
                    marker=dict(symbol="circle", color=color, size=group["confidence"].map(lambda c: 5 + 8 * c).tolist(),
                                line=dict(color=PAPER, width=1)),
                    hoverinfo="text",
                    hovertext=group.apply(
                        lambda r: f"Called {DIR_WORD.get(r['predicted'], r['predicted']).lower()} at {r['timestamp']}"
                                  f"<br>Price then ${r['spot_price_at_prediction']:,.2f}"
                                  f"<br>Price at {r['target_timestamp']} ${r['actual_close']:,.2f}"
                                  f"<br>Model probability {r['confidence']:.1%}",
                        axis=1,
                    ),
                ))
            fig_pa.update_yaxes(tickprefix="$", tickformat=",.0f", side="right")
            show_fig(style_fig(fig_pa, height=460))
            st.markdown(
                '<p class="note">Each line joins the price when a call was made to the price five minutes later. '
                'Gold lines were right, red dotted lines were wrong. Bigger dots mean the model was more sure.</p>',
                unsafe_allow_html=True,
            )

with tab3:
    if not train_metrics:
        empty_note("No model report yet. Choose Retrain model in the sidebar to train one and write its test results.")
    else:
        m = train_metrics
        acc, flat_acc = m.get("accuracy", 0.0), m.get("naive_flat_accuracy", 0.0)
        edge = acc - flat_acc
        edge_cls = "pos" if edge >= 0 else "neg"
        st.markdown(
            f"""
<p class="note" style="margin-top:0.8rem">Results from the last training run, on {m.get('total_test_samples', 0):,} held-out calls the model never saw while learning.</p>
<div class="figures">
  <div class="figure"><div class="v">{acc:.1%}</div><div class="n">overall accuracy, <span class="{edge_cls}">{edge:+.1%}</span> against always guessing flat</div></div>
  <div class="figure"><div class="v">{m.get('naive_sign_accuracy', 0.0):.1%}</div><div class="n">accuracy of simply repeating the last move</div></div>
  <div class="figure"><div class="v">{m.get('high_confidence_accuracy', 0.0):.1%}</div><div class="n">accuracy when the model was more than 55% sure, over {m.get('high_confidence_count', 0):,} calls</div></div>
</div>
""",
            unsafe_allow_html=True,
        )

        st.markdown("#### How each model performs")
        rows = [
            ("Up detector", m.get("up_precision", 0), m.get("up_recall", 0), m.get("up_f1", 0), m.get("up_threshold", 0.5)),
            ("Down detector", m.get("down_precision", 0), m.get("down_recall", 0), m.get("down_f1", 0), m.get("down_threshold", 0.5)),
            ("Second-opinion filter", m.get("meta_precision", 0), m.get("meta_recall", 0), m.get("meta_f1", 0), m.get("meta_trust_threshold", 0.5)),
        ]
        body = "".join(
            f'<tr><td>{n}</td><td class="num">{p:.1%}</td><td class="num">{r:.1%}</td><td class="num">{f:.1%}</td><td class="num">{t:.2f}</td></tr>'
            for n, p, r, f, t in rows
        )
        st.markdown(
            f'<div class="ledger-wrap"><table class="ledger"><thead><tr><th>Model</th><th class="num">Precision</th>'
            f'<th class="num">Recall</th><th class="num">F1</th><th class="num">Threshold</th></tr></thead><tbody>{body}</tbody></table></div>'
            f'<p class="note" style="margin-top:0.7rem">The second-opinion filter set aside {m.get("meta_filter_rate", 0):.1%} of calls. '
            f'The {m.get("meta_acted_count", 0):,} calls it kept were right {m.get("meta_acted_accuracy", 0):.1%} of the time.</p>',
            unsafe_allow_html=True,
        )

        backtest_data = m.get("backtest", {})
        st.markdown("#### Cumulative return over the test window")
        if backtest_data:
            ts = pd.to_datetime(backtest_data["timestamps"])
            fig_bt = go.Figure()
            fig_bt.add_trace(go.Scatter(x=ts, y=backtest_data["baseline_cumulative_returns"], name="Repeat the last move",
                                        line=dict(color=FLAT, width=1.4, dash="dot")))
            fig_bt.add_trace(go.Scatter(x=ts, y=backtest_data["model_cumulative_returns"], name="Follow the model",
                                        line=dict(color=INK, width=2)))
            fig_bt.add_hline(y=0, line=dict(color=GRAPHITE, width=0.8))
            fig_bt.update_yaxes(tickformat=".2%", side="right")
            show_fig(style_fig(fig_bt, height=360))
        else:
            empty_note("This report has no backtest. Retrain the model to add one.")

        c_left, c_right = st.columns(2, gap="large")
        for col, key, title, color in [(c_left, "up", "What the up detector leans on", UP),
                                       (c_right, "down", "What the down detector leans on", DOWN)]:
            feat_imp = m.get(f"{key}_feature_importance", {})
            with col:
                st.markdown(f"#### {title}")
                if feat_imp and any(v for v in feat_imp.values()):
                    top = sorted(feat_imp.items(), key=lambda x: x[1], reverse=True)[:10][::-1]
                    fig_fi = go.Figure(go.Bar(x=[v for _, v in top], y=[k for k, _ in top], orientation="h",
                                              marker_color=color, hovertemplate="%{y}: %{x:,.1f}<extra></extra>"))
                    fig_fi.update_xaxes(title_text="Gain")
                    show_fig(style_fig(fig_fi, height=320, legend=False))
                else:
                    empty_note("No feature importance recorded for this model.")

        test_dist = m.get("test_class_distribution", {})
        if test_dist:
            names = {"-1": "DOWN", "0": "FLAT", "1": "UP"}
            parts = [(names.get(k, k), v) for k, v in sorted(test_dist.items(), key=lambda kv: int(kv[0]))]
            bar = "".join(f'<span style="width:{v:.2%}; background:{DIR_COLOR.get(n, FLAT)}"></span>' for n, v in parts)
            legend = "".join(f'<span style="color:{DIR_COLOR.get(n, FLAT)}">{DIR_WORD.get(n, n)} <b>{v:.1%}</b></span>' for n, v in parts)
            st.markdown(
                f'<h4>What actually happened in the test window</h4><div class="split" style="height:16px">{bar}</div>'
                f'<div class="split-legend">{legend}</div>',
                unsafe_allow_html=True,
            )

with tab4:
    if preds.empty:
        empty_note("No calls logged yet.")
    else:
        rows_html = []
        has_meta = "meta_confidence" in preds.columns
        for _, row in preds.head(50).iterrows():
            called = row.get("predicted") if row.get("predicted") in DIR_WORD else dir_label(row["predicted_direction"])
            if row.get("status", "RESOLVED") != "RESOLVED" or pd.isna(row["actual_direction"]):
                actual_html = '<span style="color:var(--flat)">—</span>'
                result_html = '<span class="result wait">Waiting</span>'
            else:
                actual = dir_label(row["actual_direction"])
                actual_html = f'<span class="dirword" style="color:{DIR_COLOR[actual]}">{DIR_WORD[actual]}</span>'
                result_html = ('<span class="result hit">Right</span>' if row["predicted_direction"] == row["actual_direction"]
                               else '<span class="result miss">Wrong</span>')
            close_val = f"${row['actual_close']:,.2f}" if pd.notna(row.get("actual_close")) else "—"
            base_val = f"${row['spot_price_at_prediction']:,.2f}" if pd.notna(row.get("spot_price_at_prediction")) else "—"
            meta_td = ""
            if has_meta:
                mc = row.get("meta_confidence")
                meta_td = f'<td class="num">{mc:.0%}</td>' if pd.notna(mc) else '<td class="num">—</td>'
            rows_html.append(
                f'<tr><td>{html_lib.escape(str(row["timestamp"]))}</td>'
                f'<td><span class="dirword" style="color:{DIR_COLOR[called]}">{DIR_WORD[called]}</span></td>'
                f'<td class="num">{row["confidence"]:.1%}</td>{meta_td}'
                f'<td class="num">{base_val}</td><td class="num">{close_val}</td>'
                f'<td>{actual_html}</td><td>{result_html}</td></tr>'
            )
        meta_th = '<th class="num">Trust</th>' if has_meta else ""
        st.markdown(
            '<p class="note" style="margin-top:0.8rem">The 50 most recent calls, newest first. Times are UTC.</p>'
            '<div class="ledger-wrap"><table class="ledger"><thead><tr>'
            f'<th>Made at</th><th>Call</th><th class="num">Probability</th>{meta_th}'
            '<th class="num">Price then</th><th class="num">Price after 5 min</th><th>What happened</th><th>Result</th>'
            f'</tr></thead><tbody>{"".join(rows_html)}</tbody></table></div>',
            unsafe_allow_html=True,
        )
