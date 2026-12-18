# AnnaSetu UI — remaining work

## Follow-up checks

- [ ] Finish Hindi translations for remaining role-specific fields and technical messages.
- [ ] Verify signed-in workflows with production accounts when available. Role testing used local demo accounts. The deployed smoke test checked public pages.
- [ ] Confirm scope before showing network-wide totals or a persistent inbox. Impact counts and notifications currently reflect session data.

## Completed redesign checks

- [x] Verified the polish changes on GitHub main in c7f4680, alongside the concurrent OTP update.
- [x] Built the frontend after moving theme initialization out of inline HTML for the production script policy.
- [x] Passed lint, 42 API tests, 8 frontend tests, 6 Playwright specs with a local admin session and the 15-route desktop and mobile walkthrough.
- [x] Reviewed screenshots for all five roles and public pages. All 240 captures at 360, 768 and 1280 pixels passed overflow checks. Guest and admin axe scans reported no violations.
- [x] Generated the local gallery at `playwright-report/redesign/index.html` and recorded Lighthouse performance and accessibility scores. Performance was 92 on login and 96 on home. Accessibility was 100 on both.
