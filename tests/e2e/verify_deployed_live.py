"""Phase 7 live production E2E & health verification against deployed Vercel + Render URLs."""

from __future__ import annotations

import argparse
import os
import sys

from playwright.sync_api import sync_playwright

DEFAULT_API_URL = "https://annasetu-api-zdby.onrender.com"
DEFAULT_WEB_URL = "https://annasetu-azure.vercel.app"


def main() -> int:
    parser = argparse.ArgumentParser(description="Verify live deployed AnnaSetu site")
    parser.add_argument("--api-url", default=DEFAULT_API_URL)
    parser.add_argument("--web-url", default=DEFAULT_WEB_URL)
    args = parser.parse_args()

    api_url = args.api_url.rstrip("/")
    web_url = args.web_url.rstrip("/")

    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", headless=True)
        ctx = browser.new_context(viewport={"width": 1280, "height": 800})
        page = ctx.new_page()

        def req_get_retry(url: str, **kwargs):
            import time

            for attempt in range(3):
                try:
                    return page.request.get(url, **kwargs)
                except Exception:
                    if attempt == 2:
                        raise
                    time.sleep(2.0)

        # 1. Verify live Render API health, DB connection, PostGIS, and production zero-demo status
        health = req_get_retry(f"{api_url}/health", timeout=70000)
        assert health.status == 200, f"Unexpected /health status: {health.status} {health.text()}"
        health_json = health.json()
        assert health_json["status"] == "ok", f"Unhealthy status: {health_json}"
        assert health_json["environment"] == "production", f"Not production: {health_json}"
        assert health_json["database"]["connected"] is True, f"DB disconnected: {health_json}"
        assert health_json["database"]["postgis_enabled"] is True, f"PostGIS disabled: {health_json}"
        print(
            f"[LIVE API OK] env={health_json['environment']} dialect={health_json['database']['dialect']} "
            f"postgis={health_json['database']['postgis_version']}",
            flush=True,
        )

        # Security headers check on Render API
        assert health.headers.get("x-content-type-options") == "nosniff"
        assert health.headers.get("x-frame-options") == "DENY"
        assert "content-security-policy" in health.headers

        # Verify demo accounts strictly disabled in production
        demo_res = req_get_retry(
            f"{api_url}/api/v1/auth/demo-accounts",
            headers={"Origin": web_url},
            timeout=25000,
        )
        assert demo_res.status == 200
        assert demo_res.json() == {"demo_enabled": False, "accounts": []}, (
            f"Demo accounts leaked in prod: {demo_res.json()}"
        )
        demo_login = page.request.post(f"{api_url}/api/v1/auth/demo-login", data={"role": "admin"}, timeout=20000)
        assert demo_login.status == 403, f"Demo login not blocked: {demo_login.status}"

        # Check CORS header for live Vercel origin
        acao = demo_res.headers.get("access-control-allow-origin")
        print(f"[CORS CHECK] origin={web_url} -> ACAO={acao}", flush=True)
        if acao != web_url:
            print(
                f"WARNING_CORS_MISMATCH: Render CORS_ORIGINS returned ACAO={acao!r}, expected {web_url!r}",
                flush=True,
            )

        # Check public impact endpoint
        impact_res = page.request.get(f"{api_url}/api/v1/impact/public", timeout=20000)
        assert impact_res.status == 200, f"/impact/public failed: {impact_res.status}"
        print(f"[PUBLIC IMPACT OK] {impact_res.json()}", flush=True)

        # 2. Verify live Vercel frontend (Desktop 1280px)
        console_errors: list[str] = []
        failed_requests: list[str] = []
        api_calls: list[str] = []
        page.on(
            "console",
            lambda m: console_errors.append(m.text) if m.type == "error" else None,
        )
        page.on(
            "request",
            lambda req: api_calls.append(f"{req.method} {req.url}")
            if "onrender.com" in req.url or "/api/" in req.url
            else None,
        )
        page.on(
            "response",
            lambda res: api_calls.append(
                f"RES {res.status} {res.url} ACAO={res.headers.get('access-control-allow-origin')}"
            )
            if "onrender.com" in res.url or "/api/" in res.url
            else None,
        )
        page.on(
            "requestfailed",
            lambda req: failed_requests.append(f"{req.method} {req.url} ({req.failure})"),
        )

        def goto_with_retry(target_page, url: str) -> None:
            import time

            for attempt in range(4):
                try:
                    target_page.goto(url, wait_until="domcontentloaded", timeout=20000)
                    return
                except Exception:
                    if attempt == 3:
                        raise
                    time.sleep(1.0)

        goto_with_retry(page, f"{web_url}/")
        page.locator("h1").first.wait_for(timeout=15000)
        page.wait_for_timeout(4000)
        bundle_api = page.evaluate(
            """async () => {
                const scripts = [...document.querySelectorAll('script[type="module"]')].map(s => s.src);
                for (const src of scripts) {
                    const txt = await fetch(src).then(r => r.text()).catch(() => '');
                    const m = txt.match(/https:\\/\\/[a-z0-9-]+\\.onrender\\.com/);
                    if (m) return m[0];
                }
                return 'NOT_FOUND_OR_SAME_ORIGIN';
            }"""
        )
        print(f"[LIVE WEB OK] title={page.title()!r} baked_api={bundle_api!r}", flush=True)
        print(f"[LIVE API CALLS FROM FRONTEND] {api_calls}", flush=True)

        # Check bilingual toggle live
        hi_btn = page.get_by_role("button", name="Switch language to Hindi")
        if hi_btn.count() > 0:
            hi_btn.first.click()
            assert page.locator("html").get_attribute("lang") == "hi"
            page.get_by_role("button", name="Switch language to English").first.click()
            assert page.locator("html").get_attribute("lang") == "en"
        else:
            lang_btn = page.get_by_role("button", name="HI").or_(page.get_by_role("button", name="हिं"))
            if lang_btn.count() > 0:
                lang_btn.first.click()
                assert page.locator("html").get_attribute("lang") == "hi"

        # Check zero demo buttons visible on /auth in production
        goto_with_retry(page, f"{web_url}/auth")
        page.locator("main").wait_for(timeout=15000)
        page.wait_for_timeout(2000)
        demo_btn_count = page.get_by_text("Admin / Zone Coordinator").count()
        assert demo_btn_count == 0, "Production /auth must NOT show synthetic demo buttons!"

        # Optional live authenticated Admin check if credentials supplied via env
        admin_email = os.getenv("LIVE_ADMIN_EMAIL", "").strip()
        admin_password = os.getenv("LIVE_ADMIN_PASSWORD", "").strip()
        if admin_email and admin_password:
            page.get_by_label("Email *").fill(admin_email)
            page.get_by_label("Password *").fill(admin_password)
            page.get_by_role("button", name="Log in", exact=True).click()
            page.wait_for_url("**/admin", timeout=20000)
            print("[LIVE ADMIN LOGIN OK] Reached /admin cleanly!", flush=True)

        # Desktop + Mobile 360px layout check reusing warm page across public & gated routes
        for label, vp in [("DESKTOP_1280", {"width": 1280, "height": 800}), ("MOBILE_360", {"width": 360, "height": 800})]:
            page.set_viewport_size(vp)
            for route in ["/", "/auth", "/impact", "/about", "/admin", "/donor", "/receiver", "/volunteer", "/safety"]:
                goto_with_retry(page, f"{web_url}{route}")
                page.locator("h1, main").first.wait_for(timeout=15000)
                page.wait_for_timeout(600)
                ov = page.evaluate("document.documentElement.scrollWidth > window.innerWidth")
                assert not ov, f"{label} horizontal overflow on {route}"
            print(f"[{label} OVERFLOW CHECK OK] 0 horizontal overflow across checked live routes", flush=True)

        if failed_requests or console_errors:
            print("CONSOLE ERRORS:", console_errors, flush=True)
            print("FAILED REQUESTS:", failed_requests, flush=True)
        browser.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
