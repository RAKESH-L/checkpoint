# Preview suite investigation

No matching Playwright, npm test:previews, or preview-harness process was running when the interruption request was investigated. No development process was killed and no files were reset.

There is no confirmed hanging test. The earlier six-worker run actually exited after 33.4 seconds with 29 passes and one failure:

- Desktop: `prices, carousel boundaries, keyboard, locked CTA and mobile layout`
- Location: `tests/previews/previews.spec.ts:50`, `viewer.screenshot()`
- Error: `SyntaxError: Unexpected end of JSON input`, followed by `locator.screenshot: Test ended`.

That evidence identifies a browser/screenshot communication failure, not a Cashfree checkout wait. Its underlying cause and the apparent 30-minute wait could not be established from the available evidence. Do not describe the earlier run as a reproduced 30-minute test hang.

All 30 tests were listed with the requested Playwright command. The unmodified suite then passed serially in 48.6 seconds. Cashfree JS is mocked through the harness's next/script boundary; the SDK checkout method is a deterministic stub and create-order responses are intercepted. No real checkout popup, iframe, payment session or third-party transaction is required.

Hardening:

- Line reporter identifies the currently running test.
- Two default workers reduce concurrent browser/PDF-rendering load.
- Existing 60-second per-test timeout retained.
- Five-minute global suite timeout, 30-second harness startup timeout.
- 15-second action/navigation timeouts.
- Failure traces retained; failure screenshots enabled.
- The previously failed screenshot disables animations and has a 10-second timeout.
- Payment tests abort unexpected external requests and assert none occurred.
- No payment verification/security logic was relaxed and no meaningful test was removed.

Verification:

| Run                               | Passed | Failed | Skipped | Duration |
| --------------------------------- | -----: | -----: | ------: | -------: |
| Requested serial diagnosis        |     30 |      0 |       0 |    48.6s |
| Affected carousel + payment tests |      8 |      0 |       0 |     8.5s |
| Final npm run test:previews       |     30 |      0 |       0 |    31.5s |

Real Cashfree testing remains the separately invoked sandbox integration script and manual hosted-checkout test plan.
