# Dependency security triage — 2026-10-06

Scope: `feature/production-creator-payouts`, starting at `60db967`.
Network-backed npm audit before: **1 critical, 7 high** package findings.
After targeted patches: **0 critical, 5 high**. `npm audit --omit=dev`: **0 findings**.
The five remaining entries describe one development-only dependency chain, not five
independent exploitable runtime defects. No advisories were suppressed.

## Findings before changes

| Package                  | Installed | Vulnerable range reported                 | Fixed version                  | Dependency / use                                                                  | Reachability assessment                                                                                                                                                                                                                                                                      |
| ------------------------ | --------- | ----------------------------------------- | ------------------------------ | --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| next                     | 16.3.5    | >=16.2.0 <16.3.6                          | 16.3.6                         | Direct, runtime                                                                   | Critical Node ImageResponse SVG RCE. No `next/og` or `ImageResponse` use in application source; affected path not identified. Patched defensively.                                                                                                                                           |
| sharp                    | 0.35.4    | <0.35.5                                   | 0.35.5                         | Transitive via Next, optional runtime                                             | Next image optimization is used. Vulnerable SVG decoding on affected Linux runtimes is mitigated here by default SVG rejection, restricted remote image paths and PNG/JPEG/WebP upload validation. No direct Sharp use; exploitability is not established, but patch the runtime dependency. |
| source-map-js            | 1.2.1     | >=1.0.0 <1.2.2                            | 1.2.2                          | Transitive via Next/PostCSS and Tailwind; runtime dependency tree, build-tool use | Indexed-map offset DoS requires attacker-controlled source maps. No application endpoint accepts source maps or invokes this package. Patched within existing dependency ranges.                                                                                                             |
| braces                   | 3.0.3     | <=3.0.3 (audit aggregate `*`)             | None published                 | Transitive, dev-only                                                              | Deeply nested glob patterns can exhaust the stack. Only reached through ESLint project-file discovery, not customer HTTP input.                                                                                                                                                              |
| micromatch               | 4.0.8     | >=0.2.0 (inherited audit range)           | No safe forward fix identified | Transitive, dev-only                                                              | Inherits the braces finding; same trusted lint pattern path.                                                                                                                                                                                                                                 |
| fast-glob                | 3.3.1     | `*` (inherited audit range)               | No safe forward fix identified | Transitive, dev-only                                                              | Inherits micromatch/braces finding; same lint path.                                                                                                                                                                                                                                          |
| @next/eslint-plugin-next | 16.3.5    | >=14.3.0-canary.0 (inherited audit range) | No safe forward fix identified | Transitive, dev-only                                                              | Supplies the lint file-discovery path; no request-time application import.                                                                                                                                                                                                                   |
| eslint-config-next       | 16.3.5    | >=14.3.0-canary.0 (inherited audit range) | No safe forward fix identified | Direct, dev-only                                                                  | Imports the affected plugin only for ESLint. npm proposes a downgrade to 14.2.35, not a compatible Next 16 security patch. Not applied.                                                                                                                                                      |

Reachability is a code/configuration assessment, not proof that all deployment-specific
exploits are impossible. Untrusted repository changes can influence development tools;
do not run arbitrary contributor-controlled tooling with privileged credentials.

Sources: [Next advisory](https://github.com/advisories/GHSA-vcvr-r3jv-pc5j),
[Sharp maintainer advisory](https://github.com/lovell/sharp/security/advisories/GHSA-wq5f-xc86-pv6w),
[braces advisory](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm),
[source-map-js advisory](https://github.com/advisories/GHSA-68fv-2mgg-jv7q).
Installed versions and inherited ranges were checked against npm audit and npm ls.
Relevant application evidence: `next.config.ts`, `src/lib/uploads.ts`,
`src/lib/storage.ts`, `eslint.config.mjs`, and imports under `src`.

## Smallest fixes applied

- Pin Next 16.3.5 → 16.3.6, the first patched version, with its matching env/SWC packages.
- Update locked Sharp 0.35.4 → 0.35.5 and its platform/libvips packages.
- Update locked source-map-js 1.2.1 → 1.2.2.
- Keep ESLint configuration and all unrelated package versions unchanged.
- No force, major upgrade, audit suppression, application code or migration changes.

## Validation and release limits

Completed after the patches: 72 unit tests passed; 86 database tests passed;
83 browser/component tests passed with one existing skip. Typecheck, lint, production
build, formatting and diff checks passed. The browser/rendered-artifact scan found zero
secret leaks with synthetic credentials present during the build. Follow-up full audit:
zero critical/five dev-only high; runtime-only audit: zero findings. Database tests are
isolated PGlite tests, not evidence of independent PostgreSQL lock contention. All
provider calls are mocked.

The remaining five dev-only highs are not a demonstrated runtime release blocker.
Track an upstream braces fix and reassess when dependency paths or lint inputs change.
This triage does not approve Production deployment or override Phase 3 rollout gates:
Production migration 011/binding needs separate authorization and verification before
schema-dependent feature use. Deferred PostgreSQL concurrency and manual percentage
E2E risks remain documented; live activation is outside this task.
