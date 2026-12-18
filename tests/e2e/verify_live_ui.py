"""Full-stack live browser E2E verification using Playwright + real headless Chrome."""

from __future__ import annotations

import os
import subprocess
import sys
import time
from pathlib import Path

import httpx
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
VENV_PYTHON = str(ROOT / ".venv" / "Scripts" / "python.exe")
NODE_BIN_DIR = r"C:\Users\lleaq\AppData\Local\Programs\nodejs"
NPM_CMD = os.path.join(NODE_BIN_DIR, "npm.cmd")

ALL_ROUTES = [
    "/",
    "/auth",
    "/donor",
    "/safety",
    "/receiver",
    "/matching",
    "/volunteer",
    "/routes",
    "/passport",
    "/events",
    "/whatsapp",
    "/sponsor",
    "/impact",
    "/about",
    "/admin",
]


def wait_http(url: str, timeout: float = 30.0) -> None:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        try:
            r = httpx.get(url, timeout=2.0)
            if r.status_code < 500:
                return
        except Exception:
            pass
        time.sleep(0.4)
    raise TimeoutError(f"Server did not become ready at {url}")


def main() -> int:
    env = os.environ.copy()
    env["PATH"] = f"{NODE_BIN_DIR};{env.get('PATH', '')}"
    env["APP_ENV"] = "test"
    env["DATABASE_URL"] = "sqlite+pysqlite:///./local_storage/e2e_live.db"
    env["CORS_ORIGINS"] = "http://127.0.0.1:4173,http://localhost:4173"
    env["ALLOW_MOCK_OTP"] = "true"

    (ROOT / "local_storage").mkdir(exist_ok=True)
    db_file = ROOT / "local_storage" / "e2e_live.db"
    if db_file.exists():
        db_file.unlink()

    subprocess.run(
        [str(ROOT / ".venv" / "Scripts" / "alembic.exe"), "-c", "db/alembic.ini", "upgrade", "head"],
        cwd=ROOT,
        env=env,
        check=True,
    )
    seed_env = env.copy()
    seed_env["PYTHONPATH"] = f"{ROOT};{ROOT / 'api'}"
    subprocess.run(
        [VENV_PYTHON, "-m", "db.seed.jaipur_seed"],
        cwd=ROOT,
        env=seed_env,
        check=True,
    )

    api_proc = subprocess.Popen(
        [VENV_PYTHON, "-m", "uvicorn", "app.main:app", "--app-dir", "api", "--host", "127.0.0.1", "--port", "8000"],
        cwd=ROOT,
        env=env,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    web_proc = subprocess.Popen(
        [NPM_CMD, "--prefix", "frontend", "run", "preview", "--", "--host", "127.0.0.1", "--port", "4173"],
        cwd=ROOT,
        env=env,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )

    try:
        wait_http("http://127.0.0.1:8000/api/v1/health")
        if api_proc.poll() is not None:
            raise RuntimeError("API test server failed to start on port 8000 (port may already be in use).")
        wait_http("http://127.0.0.1:4173/")

        with sync_playwright() as p:
            browser = p.chromium.launch(channel="chrome", headless=True)

            # 1. Desktop (1280x800): SEO, live backend health, Hindi toggle, full workflows
            desktop_ctx = browser.new_context(viewport={"width": 1280, "height": 800})
            page = desktop_ctx.new_page()
            page_errors: list[str] = []
            local_failures: list[str] = []

            def attach_listeners(target_page) -> None:
                target_page.on("pageerror", lambda err: page_errors.append(str(err)))
                target_page.on(
                    "requestfailed",
                    lambda req: local_failures.append(f"{req.url} ({req.failure})")
                    if "127.0.0.1" in req.url or "localhost" in req.url
                    else None,
                )

            attach_listeners(page)

            page.goto("http://127.0.0.1:4173/", wait_until="domcontentloaded")
            assert "AnnaSetu" in page.title()
            page.locator("h1").wait_for(timeout=15000)
            assert page.locator("h1").count() == 1
            page.get_by_text("Operational", exact=True).wait_for(timeout=15000)

            # Verify Hindi toggle
            page.get_by_role("button", name="Switch language to Hindi").click()
            assert page.locator("html").get_attribute("lang") == "hi"
            page.get_by_text("सक्रिय (Operational)").wait_for(timeout=5000)
            page.get_by_role("button", name="Switch language to English").click()

            # 1b. Verify guest nav hides Admin/Donor, then sign in via Demo Role Login as Admin
            assert page.locator("header nav").get_by_role("link", name="Admin").count() == 0
            page.get_by_role("button", name="Admin / Zone Coordinator").click()
            page.get_by_text("Admin Master Console (Full Platform Access)").wait_for(timeout=5000)

            # Verify robots.txt, sitemap.xml & API security headers
            robots_resp = httpx.get("http://127.0.0.1:4173/robots.txt")
            assert robots_resp.status_code == 200 and "Disallow: /admin" in robots_resp.text
            sitemap_resp = httpx.get("http://127.0.0.1:4173/sitemap.xml")
            assert sitemap_resp.status_code == 200 and "<urlset" in sitemap_resp.text
            health_resp = httpx.get("http://127.0.0.1:8000/api/v1/health")
            assert health_resp.headers.get("X-Content-Type-Options") == "nosniff"
            assert health_resp.headers.get("X-Frame-Options") == "DENY"
            assert "Content-Security-Policy" in health_resp.headers

            # Keyboard Tab focus check on authenticated portal
            page.keyboard.press("Tab")
            focused_tag = page.evaluate("document.activeElement ? document.activeElement.tagName : 'NONE'")
            assert focused_tag != "BODY" and focused_tag != "NONE", "Keyboard Tab focus did not advance cleanly"

            # 2. Smart Matching 500-portion split (as Admin)
            page.locator("header nav").get_by_role("link", name="Match").click()
            page.get_by_role("button", name="Run Smart Match & Reserve").click()
            page.get_by_text("Allocated 500 portions across 3 verified receivers").wait_for(timeout=5000)
            page.get_by_text("UNSUITABLE_STORAGE").wait_for(timeout=5000)

            # 3. Navigate via SPA nav to Transport -> cancel & auto-replan
            page.locator("header nav").get_by_role("link", name="Transport").click()
            page.get_by_role("button", name="Cancel & Auto-Replan").first.click()
            page.get_by_text("Cancelled old offer and reassigned cleanly").wait_for(timeout=5000)

            # 4. Navigate via SPA nav to Passport -> verify timeline, OTP/QR single-use & reload persistence
            page.locator("header nav").get_by_role("link", name="Passport").click()
            page.get_by_text("Append-Only Digital Food Passport Timeline").wait_for(timeout=5000)
            page.get_by_text("DRIVER_CANCELLED_REPLANNED").first.wait_for(timeout=5000)

            # Verify browser refresh (F5) preserves session & local state cleanly
            page.reload(wait_until="domcontentloaded")
            page.get_by_text("DRIVER_CANCELLED_REPLANNED").first.wait_for(timeout=5000)

            # Verify single-use Pickup OTP + Replay Denial
            page.get_by_role("button", name="Fill Demo OTP").first.click()
            page.get_by_role("button", name="Verify Pickup").first.click()
            page.get_by_text("Pickup OTP verified & consumed").wait_for(timeout=5000)
            page.get_by_role("button", name="Verify Pickup").first.click()
            page.get_by_text("409 REPLAY DENIED").wait_for(timeout=5000)

            # Verify browser Back navigation works smoothly
            page.go_back(wait_until="domcontentloaded")
            assert "/volunteer" in page.url

            # 5. WhatsApp Hinglish Assistant missing cooked time prompt
            page.locator("header nav").get_by_role("link", name="WhatsApp").click()
            page.get_by_role(
                "button",
                name="We have 80 vegetarian meals available. Pickup within 45 minutes.",
            ).click()
            page.get_by_text("what exact time was it cooked").wait_for(timeout=5000)
            page.get_by_role(
                "button",
                name="Cooked at 7:30 PM, packed in boxes. Location sent.",
            ).click()
            page.get_by_role("button", name="Confirm & Create Donation Batch").click()
            page.get_by_text("Ready for Safety Reviewer approval").wait_for(timeout=5000)

            # 6. Test RBAC isolation: switch to Receiver / NGO -> verify scoped nav & 403 on /admin
            page.get_by_role("button", name="Switch / Logout").click()
            page.get_by_role("button", name="Receiver / NGO / Shelter").click()
            page.get_by_text("Post Receiver / Shelter Demand").wait_for(timeout=5000)
            page.wait_for_load_state("networkidle", timeout=5000)
            assert page.locator("header nav").get_by_role("link", name="Admin").count() == 0
            assert page.locator("header nav").get_by_role("link", name="Donor").count() == 0
            page.goto("http://127.0.0.1:4173/admin", wait_until="domcontentloaded")
            page.get_by_text("403 — Access Restricted for Role: receiver").wait_for(timeout=5000)

            # 6b. Test real Signup + Email Verification + Pending Admin Approval 403 + Admin Approval
            page.get_by_role("button", name="Switch / Logout").click()
            page.get_by_role("button", name="Sign Up").click()
            page.get_by_role("button", name="Volunteer", exact=True).click()
            page.get_by_label("Full Name *").fill("Priya Volunteer")
            page.get_by_label("Email *").fill("priya.vol@annasetu.in")
            page.get_by_label("Password (min 8 chars) *").fill("VolunteerPass!2026")
            page.get_by_role("button", name="Create volunteer Account & Verify Email").click()
            page.get_by_text("[LOCAL MOCK VERIFICATION OTP]:").wait_for(timeout=5000)
            otp_text = page.locator("code").last.inner_text().strip()
            page.get_by_placeholder("Enter 6-digit email verification code").fill(otp_text)
            page.get_by_role("button", name="Confirm Email Code").click()
            page.get_by_text("Account Awaiting Admin Approval (403)").wait_for(timeout=5000)

            # Sign in as Admin and approve Priya Volunteer in User Approval Queue -> unlocks /volunteer
            page.get_by_role("button", name="Sign Out").click()
            page.get_by_role("button", name="Admin / Zone Coordinator").click()
            page.get_by_text("User Account Approval & RBAC Queue (Server DB)").wait_for(timeout=5000)
            page.get_by_text("priya.vol@annasetu.in").wait_for(timeout=5000)
            page.get_by_role("button", name="Approve User").first.click()
            page.get_by_text("Approved priya.vol@annasetu.in").wait_for(timeout=5000)
            page.wait_for_load_state("networkidle", timeout=5000)

            # Priya logs in with real email + password and reaches /volunteer unlocked + toggles server shift
            page.get_by_role("button", name="Switch / Logout").click()
            page.get_by_label("Email *").fill("priya.vol@annasetu.in")
            page.get_by_label("Password *").fill("VolunteerPass!2026")
            page.get_by_role("button", name="Sign In with Password", exact=True).click()
            page.get_by_text("Transport Job Offers & Replanning").wait_for(timeout=5000)
            page.get_by_role("button", name="End Server Shift").wait_for(timeout=5000)
            page.get_by_role("button", name="End Server Shift").click()
            page.get_by_role("button", name="Start Server Shift").wait_for(timeout=5000)

            # 6c. Test Donor & Safety Reviewer live server portals + Safety Reviewer 403 on /admin & /sponsor
            page.get_by_role("button", name="Switch / Logout").click()
            page.get_by_role("button", name="Donor (Hotel / Caterer)").click()
            page.get_by_role("button", name="Submit Surplus & Run Safety Screening").wait_for(timeout=5000)
            page.get_by_role("button", name="Submit Surplus & Run Safety Screening").click()
            page.get_by_text("Saved to server").wait_for(timeout=5000)
            page.wait_for_load_state("networkidle", timeout=5000)

            page.get_by_role("button", name="Switch / Logout").click()
            page.get_by_role("button", name="Safety Reviewer").click()
            page.get_by_text("Safety Screening & Reviewer Queue").wait_for(timeout=5000)
            page.get_by_role("button", name="Approve Batch").first.click()
            page.get_by_text("on server.").wait_for(timeout=5000)
            page.wait_for_load_state("networkidle", timeout=5000)
            page.goto("http://127.0.0.1:4173/admin", wait_until="domcontentloaded")
            page.get_by_text("403 — Access Restricted for Role: safety_reviewer").wait_for(timeout=5000)
            page.goto("http://127.0.0.1:4173/sponsor", wait_until="domcontentloaded")
            page.get_by_text("403 — Access Restricted for Role: safety_reviewer").wait_for(timeout=5000)

            # Switch back to Admin for full 15-route Desktop & 360px Mobile overflow checks
            page.get_by_role("button", name="Switch / Logout").click()
            page.get_by_role("button", name="Admin / Zone Coordinator").click()
            page.get_by_text("Admin Master Console (Full Platform Access)").wait_for(timeout=5000)
            page.get_by_text("priya.vol@annasetu.in").wait_for(timeout=8000)
            page.wait_for_load_state("networkidle", timeout=5000)

            # 7. Check ALL 15 routes on Desktop (1280px) AND Mobile (360px) for zero horizontal overflow
            for route in ALL_ROUTES:
                page.goto(f"http://127.0.0.1:4173{route}", wait_until="load")
                page.locator("h1").first.wait_for(timeout=8000)
                if route == "/admin":
                    page.get_by_text("priya.vol@annasetu.in").wait_for(timeout=8000)
                if route != "/routes":
                    page.wait_for_timeout(200)
                    page.wait_for_load_state("networkidle", timeout=8000)
                else:
                    page.wait_for_timeout(600)
                overflow = page.evaluate("document.documentElement.scrollWidth > window.innerWidth")
                assert not overflow, f"Desktop horizontal overflow detected on {route}"
                a11y_issues = page.evaluate(
                    """() => {
                        const issues = [];
                        if (document.querySelectorAll('main').length !== 1) issues.push('missing single <main>');
                        if (document.querySelectorAll('h1').length !== 1) issues.push('missing single <h1>');
                        for (const img of document.querySelectorAll('img')) {
                            if (!img.hasAttribute('alt')) issues.push('img missing alt');
                        }
                        return issues;
                    }"""
                )
                assert not a11y_issues, f"Accessibility defect on {route}: {a11y_issues}"

            mobile_ctx = browser.new_context(viewport={"width": 360, "height": 800}, has_touch=True)
            m_page = mobile_ctx.new_page()
            attach_listeners(m_page)
            desktop_ctx.close()
            m_page.goto("http://127.0.0.1:4173/auth", wait_until="load")
            m_btn = m_page.get_by_role("button", name="Admin / Zone Coordinator")
            m_btn.wait_for(timeout=10000)
            m_btn.scroll_into_view_if_needed()
            m_btn.click()
            m_page.get_by_text("Admin Master Console (Full Platform Access)").wait_for(timeout=10000)
            m_page.get_by_text("priya.vol@annasetu.in").wait_for(timeout=10000)
            m_page.wait_for_load_state("networkidle", timeout=5000)
            for route in ALL_ROUTES:
                m_page.goto(f"http://127.0.0.1:4173{route}", wait_until="load")
                m_page.locator("h1").first.wait_for(timeout=8000)
                if route == "/admin":
                    m_page.get_by_text("priya.vol@annasetu.in").wait_for(timeout=8000)
                if route != "/routes":
                    m_page.wait_for_timeout(200)
                    m_page.wait_for_load_state("networkidle", timeout=8000)
                else:
                    m_page.wait_for_timeout(600)
                overflow = m_page.evaluate("document.documentElement.scrollWidth > window.innerWidth")
                assert not overflow, f"360px mobile horizontal overflow detected on {route}"
                if route not in {"/auth", "/", "/about", "/impact"}:
                    assert m_page.locator("nav[aria-label='Mobile navigation']").is_visible(), (
                        f"Mobile bottom navigation missing on {route}"
                    )

            assert not page_errors, f"Uncaught JS page errors: {page_errors}"
            assert not local_failures, f"Local asset/API request failures: {local_failures}"

            browser.close()
        print(
            "E2E_SUCCESS: All 15 routes verified on Desktop (1280px) & Mobile (360px) "
            "(0 overflow, 0 errors, security headers & accessibility pass clean)!"
        )
        return 0
    finally:
        for proc in (api_proc, web_proc):
            try:
                if os.name == "nt":
                    taskkill_exe = str(
                        Path(os.environ.get("SYSTEMROOT", r"C:\Windows")) / "System32" / "taskkill.exe"
                    )
                    subprocess.run(
                        [taskkill_exe, "/F", "/T", "/PID", str(proc.pid)],
                        stdout=subprocess.DEVNULL,
                        stderr=subprocess.DEVNULL,
                        check=False,
                    )
                else:
                    proc.terminate()
                    proc.wait(timeout=5)
            except Exception:
                proc.kill()
        try:
            if db_file.exists():
                db_file.unlink()
        except OSError:
            pass


if __name__ == "__main__":
    sys.exit(main())
