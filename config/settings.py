"""
Global settings — loaded from .env file.
Everything configurable lives here. Change model, thresholds, etc. in one place.
"""

import os
from pathlib import Path
from dotenv import load_dotenv

# Load .env from the repo root, regardless of CWD.
# The systemd service runs from backend/ but .env lives one level up.
_ENV_FILE = Path(__file__).resolve().parent.parent / ".env"
load_dotenv(_ENV_FILE)

# ── LLM Provider Toggle ───────────────────────────────────────────
# Set LLM_PROVIDER in .env to switch between cloud and local:
#   LLM_PROVIDER=openrouter   → use OpenRouter API (dev mode, fast iteration)
#   LLM_PROVIDER=ollama       → use local Ollama server (production, $0/month)
LLM_PROVIDER = os.getenv("LLM_PROVIDER", "openrouter").lower()

# ── LLM (OpenRouter — development) ────────────────────────────────
OPENROUTER_API_KEY = os.getenv("OPENROUTER_API_KEY", "")
OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1"

# ── LLM (Ollama — local production) ───────────────────────────────
OLLAMA_BASE_URL = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434/v1")

# ── LLM (DeepSeek — official API, paid) ──────────────────
# Two-tier routing: deepseek-v4-pro handles hard reasoning (analyze/validate),
# deepseek-v4-flash handles light tasks (summarize/reflect). OpenAI-compatible.
DEEPSEEK_API_KEY = os.getenv("DEEPSEEK_API_KEY", "")
DEEPSEEK_BASE_URL = os.getenv("DEEPSEEK_BASE_URL", "https://api.deepseek.com")

# ── LLM (Google Gemini — OpenAI-compatible endpoint) ──────────────
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")
GEMINI_BASE_URL = os.getenv(
    "GEMINI_BASE_URL", "https://generativelanguage.googleapis.com/v1beta/openai/"
)

# ── Model Selection ─────────────────────────────────
# GLM-4.7-Flash: fast, free on both OpenRouter and Ollama.
# Same model on both providers — ensures identical behavior.
if LLM_PROVIDER == "ollama":
    LLM_BASE_URL = OLLAMA_BASE_URL
    LLM_API_KEY = "ollama"  # Ollama doesn't need a real key
    REASONING_MODEL = os.getenv("REASONING_MODEL", "glm4")
    FAST_MODEL = os.getenv("FAST_MODEL", "glm4")
elif LLM_PROVIDER == "gemini":
    LLM_BASE_URL = GEMINI_BASE_URL
    LLM_API_KEY = GEMINI_API_KEY
    REASONING_MODEL = os.getenv("REASONING_MODEL", "gemini-2.5-pro")
    FAST_MODEL = os.getenv("FAST_MODEL", "gemini-2.5-flash")
elif LLM_PROVIDER == "deepseek":
    LLM_BASE_URL = DEEPSEEK_BASE_URL
    LLM_API_KEY = DEEPSEEK_API_KEY
    REASONING_MODEL = os.getenv("REASONING_MODEL", "deepseek-v4-pro")
    FAST_MODEL = os.getenv("FAST_MODEL", "deepseek-v4-flash")
else:
    _DISABLE_DEEPSEEK_DEFAULT = os.getenv("DISABLE_DEEPSEEK", "").strip().lower() in {
        "1",
        "true",
        "yes",
    }
    _OPENROUTER_FALLBACK_MODEL = (
        "google/gemma-4-31b-it"
        if _DISABLE_DEEPSEEK_DEFAULT
        else "deepseek/deepseek-v4-flash"
    )
    LLM_BASE_URL = OPENROUTER_BASE_URL
    LLM_API_KEY = OPENROUTER_API_KEY
    REASONING_MODEL = os.getenv("REASONING_MODEL", _OPENROUTER_FALLBACK_MODEL)
    FAST_MODEL = os.getenv("FAST_MODEL", _OPENROUTER_FALLBACK_MODEL)

# ── FRED (Federal Reserve Economic Data) ──────────────────────────
# Free API key from https://fred.stlouisfed.org/docs/api/api_key.html
# Provides macroeconomic indicators (Fed Funds rate, CPI, GDP, etc.)
# Optional: pipeline works without it, but macro context enriches analysis
FRED_API_KEY = os.getenv("FRED_API_KEY", "")

# ── SEC EDGAR ──────────────────────────────────────────────────────
# SEC requires a User-Agent with a contact email. No account or API key needed.
# Anyone worldwide can use it; SEC uses the email only if a client sends too
# many requests. Override SEC_EDGAR_EMAIL in .env with your own email if desired.
DEFAULT_SEC_EDGAR_EMAIL = "research@marketpulse.dev"
SEC_EDGAR_EMAIL = os.getenv("SEC_EDGAR_EMAIL", "").strip() or DEFAULT_SEC_EDGAR_EMAIL
SEC_EDGAR_BASE_URL = "https://efts.sec.gov/LATEST"
SEC_EDGAR_FILINGS_URL = "https://www.sec.gov/cgi-bin/browse-edgar"

# ── Validation Thresholds ─────────────────────────────────────────
# If a number in the analysis differs from real data by more than this %,
# flag it as potentially wrong
NUMERICAL_TOLERANCE_PCT = 5.0  # Tightened: 5% catches real errors while allowing rounding

# ── LLM Retry ─────────────────────────────────────────────────────
# Exponential backoff for transient API errors (rate-limit, timeout, 5xx)
LLM_MAX_RETRIES = int(os.getenv("LLM_MAX_RETRIES", "3"))
LLM_RETRY_BASE_DELAY = float(os.getenv("LLM_RETRY_BASE_DELAY", "2.0"))  # seconds
def default_llm_max_concurrency(provider: str, reasoning_model: str, fast_model: str) -> int:
    """How many model calls may run at once when the env does not say.

    Ollama is one local model. DeepSeek (the desk default, including the
    OpenRouter model id) allows a much wider queue than the old cap of 3,
    which dropped the fourth analyst of a stock.
    """
    blob = f"{provider} {reasoning_model} {fast_model}".lower()
    if (provider or "").lower() == "ollama":
        return 1
    if (provider or "").lower() == "deepseek" or "deepseek" in blob:
        return 24
    return 3


_DEFAULT_LLM_MAX_CONCURRENCY = str(
    default_llm_max_concurrency(LLM_PROVIDER, REASONING_MODEL, FAST_MODEL)
)
LLM_MAX_CONCURRENCY = max(1, int(os.getenv("LLM_MAX_CONCURRENCY", _DEFAULT_LLM_MAX_CONCURRENCY)))

# Confidence score range
CONFIDENCE_MIN = 1
CONFIDENCE_MAX = 10

# ── Token Budget ──────────────────────────────────────────────────
# Max characters for the assembled analysis prompt (prevents silent truncation)
# GLM-4.7-Flash context window is ~128K tokens; we target ~60K chars (~15K tokens)
# to leave plenty of room for system prompt + response while avoiding data loss.
MAX_PROMPT_CHARS = int(os.getenv("MAX_PROMPT_CHARS", "60000"))

# ── Database ──────────────────────────────────────────────────────
DATABASE_PATH = os.path.join(os.path.dirname(os.path.dirname(__file__)), "reports.db")
MAX_REPORTS = int(os.getenv("MAX_REPORTS", "50"))  # Auto-purge oldest beyond this

# ── Langfuse Observability (optional) ─────────────────────────────
# Set all 3 to enable LLM tracing in Langfuse.  Leave blank to disable.
LANGFUSE_PUBLIC_KEY = os.getenv("LANGFUSE_PUBLIC_KEY", "")
LANGFUSE_SECRET_KEY = os.getenv("LANGFUSE_SECRET_KEY", "")
LANGFUSE_HOST = os.getenv("LANGFUSE_HOST", "https://us.cloud.langfuse.com")
LANGFUSE_ENABLED = bool(LANGFUSE_PUBLIC_KEY and LANGFUSE_SECRET_KEY)

# ── RSS Fetch ─────────────────────────────────────────────────────
# Max articles per feed to fetch (keeps things fast)
MAX_ARTICLES_PER_FEED = 10
# Max age of news articles in days (ignore older stuff)
NEWS_MAX_AGE_DAYS = 7
