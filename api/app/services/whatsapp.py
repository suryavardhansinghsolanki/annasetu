"""WhatsApp Hinglish/English rule-based parser, optional Gemini free-tier extractor, and webhook HMAC check."""

from __future__ import annotations

import hashlib
import hmac
import json
import logging
import re
from dataclasses import asdict, dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

import httpx

from app.core.config import Settings

logger = logging.getLogger("annasetu.whatsapp")


@dataclass
class WhatsAppDraft:
    food_name: str | None = None
    category: str | None = None
    dietary: str | None = None
    portions: int | None = None
    pickup_within_minutes: int | None = None
    prep_time_iso: str | None = None
    storage_class: str | None = None
    packed_status: str | None = None
    location_label: str | None = None
    missing_fields: list[str] | None = None
    follow_up_question: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


def verify_meta_webhook_signature(
    payload_bytes: bytes, signature_header: str | None, app_secret: str
) -> bool:
    """Verify Meta X-Hub-Signature-256 header when META_APP_SECRET is configured."""
    if not app_secret:
        return True
    if not signature_header or not signature_header.startswith("sha256="):
        return False
    expected = "sha256=" + hmac.new(app_secret.encode("utf-8"), payload_bytes, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature_header)


def parse_whatsapp_message_rules(
    raw_text: str,
    prev_draft: dict[str, Any] | None = None,
    reference_now: datetime | None = None,
) -> WhatsAppDraft:
    now = reference_now or datetime.now(UTC)
    prev = prev_draft or {}
    text = raw_text.strip()
    lower = text.lower()

    qty_match = re.search(
        r"(\d{1,4})\s*(?:veg(?:etarian)?|non[\s-]?veg|meals?|plates?|thali(?:yan|s)?|packets?|boxes?|portions?|logon|logo|people|kg|packs?)",
        lower,
    )
    fallback_num = (
        re.search(r"\b(\d{2,4})\b", lower) if not qty_match and prev.get("portions") is None else None
    )
    portions: int | None = (
        int(qty_match.group(1))
        if qty_match
        else int(fallback_num.group(1))
        if fallback_num
        else prev.get("portions")
    )

    dietary: str | None = prev.get("dietary")
    if re.search(r"\b(non[\s-]?veg|chicken|mutton|egg|fish|meat)\b", lower):
        dietary = "NON_VEG"
    elif re.search(r"\b(veg|vegetarian|shakahari|paneer|dal|roti|sabzi|puri|khichdi|thali)\b", lower):
        dietary = "VEG"

    category: str | None = prev.get("category")
    food_name: str | None = prev.get("food_name")
    if re.search(r"\b(paneer|kheer|malai|rabri|dahi|curd|milk|cream|chicken|mutton|egg|fish|meat)\b", lower):
        category = "HIGH_RISK_COOKED"
        food_name = food_name or "Cooked High-Risk Dish (Dairy/Meat/Egg)"
    elif re.search(
        r"\b(rice|chawal|dal|roti|chapati|sabzi|pulao|khichdi|thali|meals?|khana|bhojan)\b", lower
    ):
        category = "COOKED_STAPLES"
        food_name = food_name or "Cooked Vegetarian Meals (Dal/Rice/Roti)"
    elif re.search(r"\b(bread|bun|pastry|cake|namkeen|samosa|kachori|biscuit|bakery|dry snack)\b", lower):
        category = category or "BAKERY_DRY"
        food_name = food_name or "Bakery / Dry Snacks"
    elif not category and re.search(r"\b(sealed|tetrapack|biscuit packet|meal box sealed|packed)\b", lower):
        category = "PACKAGED_SEALED"
        food_name = food_name or "Packaged Sealed Meals"

    pickup_within_minutes: int | None = prev.get("pickup_within_minutes")
    min_match = re.search(
        r"(?:within|in|me|mein|next|under)\s*(\d{1,3})\s*(?:min|mins|minute|minutes|m)\b", lower
    )
    hr_match = re.search(r"(?:within|in|me|mein|under)\s*(\d{1,2})\s*(?:hr|hrs|hour|hours|ghante)\b", lower)
    if min_match:
        pickup_within_minutes = int(min_match.group(1))
    elif hr_match:
        pickup_within_minutes = int(hr_match.group(1)) * 60

    prep_time_iso: str | None = prev.get("prep_time_iso")
    ago_match = re.search(r"(\d{1,2})\s*(?:hr|hrs|hour|hours|ghante)\s*(?:ago|pehle)", lower)
    min_ago_match = re.search(r"(\d{1,3})\s*(?:min|mins|minute|minutes)\s*(?:ago|pehle)", lower)
    clock_match = re.search(
        r"(?:cooked(?:\s+at)?|made(?:\s+at)?|packed(?:\s+at)?|bana(?:\s+tha)?|ready(?:\s+at)?|baje|@)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?(?!\s*(?:min|mins|minute|minutes|hr|hrs|hour|hours|ghante))",
        lower,
    )

    if ago_match:
        prep_time_iso = (now - timedelta(hours=int(ago_match.group(1)))).isoformat()
    elif min_ago_match:
        prep_time_iso = (now - timedelta(minutes=int(min_ago_match.group(1)))).isoformat()
    elif clock_match:
        hour = int(clock_match.group(1))
        minute = int(clock_match.group(2)) if clock_match.group(2) else 0
        meridiem = clock_match.group(3)
        if meridiem == "pm" and hour < 12:
            hour += 12
        elif meridiem == "am" and hour == 12:
            hour = 0
        if 0 <= hour <= 23 and 0 <= minute <= 59:
            dt = now.replace(hour=hour, minute=minute, second=0, microsecond=0)
            if dt > now + timedelta(minutes=15):
                dt = dt - timedelta(days=1)
            prep_time_iso = dt.isoformat()
    elif re.search(r"\b(just cooked|abhi bana|freshly cooked|abhi ready)\b", lower):
        prep_time_iso = (now - timedelta(minutes=10)).isoformat()

    packed_status: str | None = prev.get("packed_status")
    storage_class: str | None = prev.get("storage_class")
    if re.search(r"\b(packed|sealed|boxes|dabba|containers|foil)\b", lower):
        packed_status = "PACKED"
    elif re.search(r"\b(open|tray|vessels|patila|bhagona|buffet)\b", lower):
        packed_status = "OPEN"

    if re.search(r"\b(chilled|fridge|cold|refrigerat|freezer)\b", lower):
        storage_class = "CHILLED"
    elif re.search(r"\b(hot|warm|garam|chafing|bain[\s-]?marie)\b", lower):
        storage_class = "HOT_HELD"
    elif re.search(r"\b(ambient|room temp|dry)\b", lower):
        storage_class = "AMBIENT"
    elif packed_status == "PACKED" and category == "COOKED_STAPLES" and not storage_class:
        storage_class = "HOT_HELD"

    location_label: str | None = prev.get("location_label")
    loc_match = re.search(
        r"\b(?:at|from|location|pin|near|address)\s*[:\-]?\s*([A-Za-z0-9\s,.-]{4,50})", text, re.I
    )
    if re.search(r"\blocation sent\b|\bpin shared\b", lower):
        location_label = "Jaipur GPS Pin"
    elif loc_match:
        location_label = loc_match.group(1).strip()

    missing: list[str] = []
    if not portions:
        missing.append("quantity")
    if not dietary:
        missing.append("veg/non-veg")
    if not prep_time_iso:
        missing.append("cooked_time")
    if not packed_status or not storage_class:
        missing.append("storage_or_packing")
    if not location_label:
        missing.append("pickup_location")

    follow_up: str | None = None
    if missing:
        prompts: list[str] = []
        if "quantity" in missing:
            prompts.append("how many portions/plates?")
        if "veg/non-veg" in missing:
            prompts.append("is it vegetarian or non-veg?")
        if "cooked_time" in missing:
            prompts.append("(1) what exact time was it cooked?")
        if "pickup_location" in missing:
            prompts.append("(2) please share the pickup location/pin")
        if "storage_or_packing" in missing:
            prompts.append("(3) is it packed in boxes or open, and hot-held or chilled?")
        follow_up = f"Namaste! To list this safely I still need: {' '.join(prompts)}"

    return WhatsAppDraft(
        food_name=food_name,
        category=category,
        dietary=dietary,
        portions=portions,
        pickup_within_minutes=pickup_within_minutes,
        prep_time_iso=prep_time_iso,
        storage_class=storage_class,
        packed_status=packed_status,
        location_label=location_label,
        missing_fields=missing,
        follow_up_question=follow_up,
    )


async def extract_with_optional_gemini(
    raw_text: str,
    prev_draft: dict[str, Any] | None,
    settings: Settings,
) -> WhatsAppDraft:
    """Run deterministic rules first; optionally enrich non-safety phrasing with Gemini free tier."""
    baseline = parse_whatsapp_message_rules(raw_text, prev_draft=prev_draft)
    if settings.LLM_PROVIDER != "gemini" or not settings.GEMINI_API_KEY:
        return baseline

    prompt = (
        "Extract food_name and location_label ONLY if explicitly present in this surplus food message. "
        "NEVER guess cooked time or storage. Return strict JSON keys: food_name, location_label.\n"
        f"Message: {raw_text}"
    )
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{settings.GEMINI_MODEL}:generateContent"
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.post(
                url,
                params={"key": settings.GEMINI_API_KEY},
                json={
                    "contents": [{"parts": [{"text": prompt}]}],
                    "generationConfig": {"responseMimeType": "application/json"},
                },
            )
            if resp.is_success:
                body = resp.json()
                text_out = body["candidates"][0]["content"]["parts"][0]["text"]
                parsed = json.loads(text_out)
                if isinstance(parsed, dict):
                    if not baseline.food_name and isinstance(parsed.get("food_name"), str):
                        baseline.food_name = parsed["food_name"][:120]
                    if not baseline.location_label and isinstance(parsed.get("location_label"), str):
                        baseline.location_label = parsed["location_label"][:120]
    except Exception as exc:
        logger.warning("Optional Gemini extraction failed (%s); falling back to rules.", exc)
    return baseline
