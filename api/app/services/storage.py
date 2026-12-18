"""Private photo evidence validation, hashing, and signed URL storage adapter."""

from __future__ import annotations

import hashlib
import hmac
import time
import uuid
from dataclasses import dataclass
from pathlib import Path

import httpx
from fastapi import status

from app.core.config import Settings
from app.core.errors import AppError

_JPEG_MAGIC = b"\xff\xd8\xff"
_PNG_MAGIC = b"\x89PNG\r\n\x1a\n"
_WEBP_RIFF = b"RIFF"


@dataclass(frozen=True)
class StoredEvidence:
    storage_key: str
    sha256_hex: str
    content_type: str
    size_bytes: int
    signed_url: str


def detect_and_validate_image(data: bytes, content_type: str, max_bytes: int) -> str:
    if len(data) == 0 or len(data) > max_bytes:
        raise AppError(
            status_code=status.HTTP_400_BAD_REQUEST,
            code="INVALID_FILE_SIZE",
            message=f"Evidence image must be between 1 byte and {max_bytes} bytes.",
        )

    if data.startswith(_JPEG_MAGIC) and content_type in {"image/jpeg", "image/jpg"}:
        return "image/jpeg"
    if data.startswith(_PNG_MAGIC) and content_type == "image/png":
        return "image/png"
    if (
        data.startswith(_WEBP_RIFF)
        and len(data) > 12
        and data[8:12] == b"WEBP"
        and content_type == "image/webp"
    ):
        return "image/webp"

    raise AppError(
        status_code=status.HTTP_400_BAD_REQUEST,
        code="INVALID_IMAGE_FORMAT",
        message="Only valid JPEG, PNG, or WEBP image files are permitted.",
    )


def sign_local_evidence_url(storage_key: str, settings: Settings) -> str:
    exp = int(time.time()) + settings.SIGNED_URL_TTL_SECONDS
    msg = f"{storage_key}:{exp}".encode()
    sig = hmac.new(settings.TOKEN_PEPPER.encode("utf-8"), msg, hashlib.sha256).hexdigest()
    return f"{settings.API_BASE_URL}{settings.API_V1_PREFIX}/donations/evidence/{storage_key}?exp={exp}&sig={sig}"


def verify_local_evidence_signature(storage_key: str, exp: int, sig: str, settings: Settings) -> bool:
    if int(time.time()) > exp:
        return False
    msg = f"{storage_key}:{exp}".encode()
    expected = hmac.new(settings.TOKEN_PEPPER.encode("utf-8"), msg, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, sig)


def store_private_evidence(
    *,
    raw_bytes: bytes,
    content_type: str,
    settings: Settings,
) -> StoredEvidence:
    verified_mime = detect_and_validate_image(raw_bytes, content_type, settings.MAX_UPLOAD_BYTES)
    digest = hashlib.sha256(raw_bytes).hexdigest()
    ext = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}[verified_mime]
    key = f"{uuid.uuid4().hex}.{ext}"

    if settings.STORAGE_PROVIDER == "supabase":
        if not settings.SUPABASE_URL or not settings.SUPABASE_SERVICE_ROLE_KEY:
            raise AppError(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                code="STORAGE_UNCONFIGURED",
                message="Supabase Storage URL and service role key are required in supabase mode.",
            )
        base_url = settings.SUPABASE_URL.rstrip("/")
        bucket = settings.SUPABASE_STORAGE_BUCKET
        secret_key = settings.SUPABASE_SERVICE_ROLE_KEY.strip()
        # Modern Supabase `sb_secret_*` keys are opaque (non-JWT) and must be sent only via `apikey`.
        headers: dict[str, str] = {"apikey": secret_key}
        if not secret_key.startswith("sb_secret_"):
            headers["Authorization"] = f"Bearer {secret_key}"
        with httpx.Client(timeout=10.0) as client:
            upload_resp = client.post(
                f"{base_url}/storage/v1/object/{bucket}/{key}",
                headers={**headers, "Content-Type": verified_mime, "x-upsert": "false"},
                content=raw_bytes,
            )
            if not upload_resp.is_success:
                raise AppError(
                    status_code=status.HTTP_502_BAD_GATEWAY,
                    code="STORAGE_UPLOAD_FAILED",
                    message="Failed to upload evidence image to Supabase Storage.",
                )
            sign_resp = client.post(
                f"{base_url}/storage/v1/object/sign/{bucket}/{key}",
                headers={**headers, "Content-Type": "application/json"},
                json={"expiresIn": settings.SIGNED_URL_TTL_SECONDS},
            )
            if not sign_resp.is_success:
                raise AppError(
                    status_code=status.HTTP_502_BAD_GATEWAY,
                    code="STORAGE_SIGN_FAILED",
                    message="Failed to generate signed URL for uploaded evidence.",
                )
            sign_json = sign_resp.json()
            signed_rel = str(sign_json.get("signedURL") or sign_json.get("signedUrl") or "")
            if signed_rel.startswith("http"):
                signed = signed_rel
            else:
                signed = f"{base_url}/storage/v1{signed_rel if signed_rel.startswith('/') else '/' + signed_rel}"

        return StoredEvidence(
            storage_key=key,
            sha256_hex=digest,
            content_type=verified_mime,
            size_bytes=len(raw_bytes),
            signed_url=signed,
        )

    # Local fallback writes inside an isolated private directory never served as static public files.
    local_dir = Path("local_storage") / "evidence"
    local_dir.mkdir(parents=True, exist_ok=True)
    (local_dir / key).write_bytes(raw_bytes)

    signed = sign_local_evidence_url(key, settings)
    return StoredEvidence(
        storage_key=key,
        sha256_hex=digest,
        content_type=verified_mime,
        size_bytes=len(raw_bytes),
        signed_url=signed,
    )
