"""Pluggable OTP delivery providers (Resend Email, Meta WhatsApp, gated Mock)."""

from __future__ import annotations

import logging
from dataclasses import dataclass

import httpx

from app.core.config import Settings

logger = logging.getLogger("annasetu.otp")


@dataclass(frozen=True)
class OTPDeliveryResult:
    provider: str
    delivered: bool
    mock_otp_preview: str | None = None


async def deliver_otp(identifier: str, otp_code: str, settings: Settings) -> OTPDeliveryResult:
    if settings.EMAIL_PROVIDER == "resend" and settings.RESEND_API_KEY and "@" in identifier:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.post(
                "https://api.resend.com/emails",
                headers={"Authorization": f"Bearer {settings.RESEND_API_KEY}"},
                json={
                    "from": settings.EMAIL_FROM,
                    "to": [identifier],
                    "subject": "AnnaSetu Verification Code (Valid 10 min)",
                    "text": (
                        f"Your single-use AnnaSetu OTP is: {otp_code}. "
                        "It expires in 10 minutes. Never share this code with unauthorized actors."
                    ),
                },
            )
            if resp.is_success:
                return OTPDeliveryResult(provider="resend", delivered=True)
            logger.warning("Resend OTP delivery failed (%s); checking mock fallback.", resp.status_code)

    if settings.ALLOW_MOCK_OTP:
        return OTPDeliveryResult(
            provider="mock_demo_flagged",
            delivered=True,
            mock_otp_preview=otp_code,
        )

    return OTPDeliveryResult(provider="none", delivered=False)
