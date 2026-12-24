"""Masks private data before it leaves your app (same rules as the JavaScript SDK)."""
from __future__ import annotations

import re
from typing import Any

_RULES = [
    # API keys and tokens with well-known shapes
    (re.compile(r"\b(?:sk|pk|rk)-[A-Za-z0-9_-]{16,}\b"), "[secret]"),  # OpenAI-style
    (re.compile(r"\btw_live_[A-Za-z0-9_-]{16,}\b"), "[secret]"),  # Tracewise
    (re.compile(r"\bAIza[0-9A-Za-z_-]{30,}\b"), "[secret]"),  # Google / Gemini
    (re.compile(r"\bgsk_[A-Za-z0-9]{20,}\b"), "[secret]"),  # Groq
    (re.compile(r"\bgh[pousr]_[A-Za-z0-9]{30,}\b"), "[secret]"),  # GitHub
    (re.compile(r"\bBearer\s+[A-Za-z0-9._~+/-]{16,}=*"), "Bearer [secret]"),
    (re.compile(r"\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b"), "[secret]"),  # JWTs
    # People
    (re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}"), "[email]"),
]

# Phone numbers: 10-15 digits with optional spaces, dots, dashes or brackets.
# Dates like 2024-12-23 or 2024-12-23T10:00 have too few digits and are left alone.
_PHONE = re.compile(r"(?<![\w-])\+?\(?\d[\d\s().-]{8,18}\d(?![\w-])")
_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}")
_SECRET_KEYS = re.compile(r"^(api[_-]?key|authorization|password|secret|token)$", re.I)


def _phone(match: re.Match) -> str:
    text = match.group(0)
    digits = sum(c.isdigit() for c in text)
    return "[phone]" if 10 <= digits <= 15 and not _DATE.match(text) else text


def redact_text(text: str) -> str:
    for pattern, replacement in _RULES:
        text = pattern.sub(replacement, text)
    return _PHONE.sub(_phone, text)


def redact(value: Any, depth: int = 0) -> Any:
    """Walks any value (dicts, lists, strings) and masks every string inside."""
    if depth > 20:
        return "[too deep]"
    if isinstance(value, str):
        return redact_text(value)
    if isinstance(value, (list, tuple)):
        return [redact(v, depth + 1) for v in value]
    if isinstance(value, dict):
        return {
            k: "[secret]" if isinstance(k, str) and _SECRET_KEYS.match(k) else redact(v, depth + 1)
            for k, v in value.items()
        }
    return value
