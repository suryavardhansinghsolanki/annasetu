# AnnaSetu UI — remaining work

Steps 1–9 are committed. Step 10 covers polish and verification.

## Final checks

- [ ] Rebuild after moving theme initialization out of inline HTML for the production security policy.
- [ ] Rerun lint, frontend tests and the Python browser walkthrough. API tests passed (41). All six Playwright specs passed with a local demo admin session.
- [ ] Recheck search, profile and role names with axe. Repeat overflow checks at 360, 768 and 1280 pixels.
- [ ] Review desktop and mobile screenshots for all five roles and public pages. Generate the local gallery at playwright-report/redesign/index.html.
- [ ] Measure Lighthouse performance and accessibility on login and home.
- [ ] Push the polish commit and verify GitHub main.

## Coverage to verify separately

- Some role-specific fields and technical messages still use English in Hindi mode.
- Impact counts and notifications reflect available session data. Verify production figures before treating them as network-wide totals.
- The deployed smoke check covers public pages. Signed-in role testing uses local demo accounts.
