"""Pluggable OTP delivery providers (Resend, Brevo HTTPS, Gmail REST API, gated Mock)."""

from __future__ import annotations

import base64
import logging
from dataclasses import dataclass
from email.message import EmailMessage

import httpx
from app.core.config import Settings

logger = logging.getLogger("annasetu.otp")


@dataclass(frozen=True)
class OTPDeliveryResult:
    provider: str
    delivered: bool
    mock_otp_preview: str | None = None


def _parse_sender(email_from: str) -> tuple[str, str]:
    raw = email_from.strip()
    if "<" in raw and ">" in raw:
        name, addr = raw.split("<", 1)
        return name.strip().strip('"') or "AnnaSetu", addr.split(">", 1)[0].strip()
    parts = raw.split()
    if len(parts) >= 2 and "@" in parts[-1]:
        return " ".join(parts[:-1]).strip().strip('"') or "AnnaSetu", parts[-1].strip()
    return "AnnaSetu", raw


async def deliver_otp(identifier: str, otp_code: str, settings: Settings) -> OTPDeliveryResult:
    subject = "AnnaSetu Verification Code (Valid 5 min)"
    body_text = (
        f"Your single-use AnnaSetu verification code is: {otp_code}. "
        "It expires in 5 minutes. Never share this code with anyone."
    )

    if "@" in identifier:
        if settings.EMAIL_PROVIDER == "gmail_api" and (
            settings.GMAIL_CLIENT_ID
            and settings.GMAIL_CLIENT_SECRET
            and settings.GMAIL_REFRESH_TOKEN
            and settings.GMAIL_SENDER_EMAIL
        ):
            async with httpx.AsyncClient(timeout=10.0) as client:
                token_resp = await client.post(
                    "https://oauth2.googleapis.com/token",
                    data={
                        "client_id": settings.GMAIL_CLIENT_ID,
                        "client_secret": settings.GMAIL_CLIENT_SECRET,
                        "refresh_token": settings.GMAIL_REFRESH_TOKEN,
                        "grant_type": "refresh_token",
                    },
                )
                if token_resp.is_success:
                    access_token = token_resp.json().get("access_token", "")
                    msg = EmailMessage()
                    msg["To"] = identifier
                    msg["From"] = f"AnnaSetu <{settings.GMAIL_SENDER_EMAIL}>"
                    msg["Subject"] = subject
                    msg.set_content(body_text)
                    raw_b64 = base64.urlsafe_b64encode(msg.as_bytes()).decode("ascii")
                    send_resp = await client.post(
                        "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
                        headers={"Authorization": f"Bearer {access_token}"},
                        json={"raw": raw_b64},
                    )
                    if send_resp.is_success:
                        return OTPDeliveryResult(provider="gmail_api", delivered=True)
                    logger.warning("Gmail API send failed (%s).", send_resp.status_code)
                else:
                    logger.warning("Gmail OAuth token refresh failed (%s).", token_resp.status_code)

        if settings.EMAIL_PROVIDER == "brevo" and settings.BREVO_API_KEY:
            sender_name, sender_email = _parse_sender(settings.EMAIL_FROM)
            async with httpx.AsyncClient(timeout=8.0) as client:
                resp = await client.post(
                    "https://api.brevo.com/v3/smtp/email",
                    headers={
                        "api-key": settings.BREVO_API_KEY,
                        "Content-Type": "application/json",
                    },
                    json={
                        "sender": {"name": sender_name, "email": sender_email},
                        "to": [{"email": identifier}],
                        "subject": subject,
                        "textContent": body_text,
                    },
                )
                if resp.is_success:
                    return OTPDeliveryResult(provider="brevo", delivered=True)
                logger.warning("Brevo OTP delivery failed (%s); checking mock fallback.", resp.status_code)

        if settings.EMAIL_PROVIDER == "resend" and settings.RESEND_API_KEY:
            async with httpx.AsyncClient(timeout=8.0) as client:
                resp = await client.post(
                    "https://api.resend.com/emails",
                    headers={"Authorization": f"Bearer {settings.RESEND_API_KEY}"},
                    json={
                        "from": settings.EMAIL_FROM,
                        "to": [identifier],
                        "subject": subject,
                        "text": body_text,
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
