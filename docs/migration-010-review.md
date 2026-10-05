# Migration 010: commission modes

The owner confirmed this migration and 009 were applied to **checkpoint-preview**,
project reference `xxmuayqfqnxewvkulsya`, and fixed-commission Sandbox end-to-end
testing succeeded. This final review does not repeat remote verification. Do not rerun
either migration on Preview or apply anything to Production without separate approval.
Both applied migration files remain unchanged. A feature push may automatically build
a Preview, but does not apply migrations.

## Objects and safety

- Adds nullable `site_settings.creator_commission_mode` and
  `creator_commission_fixed_minor bigint`; retains commission bps, version and hold.
- Adds nullable `creator_earnings.commission_mode` and `commission_fixed_minor bigint`.
- Backfills mode `percentage` only for configured percentage settings and calculated
  percentage earnings. No original amount, version, timestamp or refund is rewritten.
- Adds `creator_commission_policy_shape`; replaces `earning_calculation_complete`
  inside the same transaction. Null mode requires both values null; percentage
  requires bps and null fixed value; fixed requires nonnegative integer paise and
  null bps. Explicit null checks prevent SQL CHECK unknown-result bypasses.
- Fixed values are capped at JavaScript's safe integer limit (9007199254740991 paise)
  to preserve precision through JSON. Percentage keeps its existing 0–10000 range.
- Creates admin-only `set_creator_payout_policy_v2(text,bigint,integer)`; revokes
  public, anonymous, authenticated and service execution before granting authenticated
  execution with an internal admin check. The old RPC delegates to v2 as percentage
  (or explicitly unset), retaining compatibility and authorization.
- Replaces `capture_creator_earning`, `creator_net_minor`, and
  `reconcile_creator_calculation`. Existing trigger, function signatures and ACLs
  remain intact. New RPC audit records contain mode, value, hold and a fresh version.
- No new tables, indexes, foreign keys, triggers or RLS policies. All seven financial
  tables retain RLS and existing direct-write restrictions.
- No DROP TABLE/COLUMN, TRUNCATE, DELETE, storage/auth changes or historical payment,
  purchase or entitlement rewrites. The only DROP is replacement of the calculation
  CHECK constraint, transactionally. Ends with PostgREST schema reload notification.

## Calculation and refunds

Fixed platform share is `least(gross_minor, commission_fixed_minor)`; creator share
is the remainder. Percentage platform share is
`floor(gross_minor::numeric * commission_bps / 10000)`; creator share is the remainder.
Numeric multiplication prevents bigint overflow. Amounts remain integer minor units.

Refunds use remaining gross after cumulative immutable adjustments and the earning's
original snapshot, never current policy. Fixed commission is capped again at remaining
gross; a full refund gives zero shares. Percentage rounding remains cumulative and
independent of event order. Existing refund handling flags reserved/submitted/paid
transfers for reconciliation and never changes their amounts or submits negative money.

Every explicit policy save creates a new UUID and audit event, including hold changes.
Missing policy leaves valid purchases fulfilled and earnings uncalculated. Saving a
policy never calculates old pending earnings: the existing admin reason/reconciliation
operation remains required. Already calculated earnings cannot use that operation again.

## UI and server boundary

Admin selects a mode and enters rupees or normal percentages with at most two decimal
places. Exact decimal-text parsing converts to paise/bps without floating-point
multiplication. No initial policy is selected when configuration is absent. Changing
mode clears the input so a rupee value cannot silently become a percentage. Saved and
proposed summaries are shown. Blank hold continues to block payout eligibility.

Admin action retains authentication, Preview isolation, input allowlisting and DB admin
checks. Creator forms expose no commission controls. No Cashfree configuration,
beneficiary behavior, transfer gates or provider endpoints change.

## Validation and recovery

Local PGlite tests cover migration over calculated and pending 009 data, original
table-row preservation, policy switching, caps, rounding, full/partial/duplicate/early
refunds, post-payment reconciliation, invalid shapes, authorization and RLS retention.
They do not prove real remote PostgreSQL multi-connection concurrency. Existing payout
reservation/claim locking functions and constraints are unchanged.

Review and apply only this file in a single authorized Preview transaction after target
verification. Never use a bulk migration push or fresh-project bootstrap. A failure
before COMMIT rolls back all changes; verify state before retrying. After success,
prefer a forward corrective migration. Do not revert to percentage-only functions or
drop snapshots after fixed earnings exist. Preserve financial history. Keep execution
disabled throughout this review. Owner-reported remote results are recorded in the
[Phase 2 guide](creator-payouts-pg.md); manual percentage testing remains postponed.

Local validation: 69 unit tests, 85 database tests and 8 desktop/mobile payout UI
tests passed. Typecheck, lint, build, changed-file formatting and diff whitespace
checks passed. The repository-wide formatting check still reports 181 untouched
files; this change does not reformat unrelated code. Secret/config checks found no
leaks and the cached Preview configuration has execution disabled with the expected
project-reference match. No remote configuration was changed or provider called.
