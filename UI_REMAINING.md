# AnnaSetu UI — remaining work

## Follow-up checks

- [x] Bilingual Hindi (`useTranslation` / `locale`) wired across all 15 pages; optional micro-copy refinement remains non-blocking.
- [ ] Verify signed-in workflows with production accounts when available. Role testing used local demo accounts & real local signup/approval E2E; live Vercel checks verified `/` and `/auth` loading (`200 OK`) alongside live Render `/health`, CORS, and `/api/v1/impact/public`.
- [x] Wired `/impact` ([PublicImpactPage.tsx](file:///d:/Hackathon/ENIGMA%202.0/Project/frontend/src/pages/PublicImpactPage.tsx)) to live `GET /api/v1/impact/public` aggregate server totals in production (`!demoEnabled`); persistent notification inbox deferred by design (explicit approval required).

## Completed redesign checks

- [x] Verified the polish changes on GitHub main in c7f4680, alongside the concurrent OTP update.
- [x] Built the frontend after moving theme initialization out of inline HTML for the production script policy.
- [x] Passed lint, 42 API tests, 8 frontend tests, 6 Playwright specs with a local admin session and the 15-route desktop and mobile walkthrough.
- [x] Reviewed screenshots for all five roles and public pages. All 240 captures at 360, 768 and 1280 pixels passed overflow checks. Guest and admin axe scans reported no violations.
- [x] Generated the local gallery at `playwright-report/redesign/index.html` and recorded Lighthouse performance and accessibility scores. Performance was 92 on login and 96 on home. Accessibility was 100 on both.
