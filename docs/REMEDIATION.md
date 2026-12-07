# Booking audit remediation

The original audit in `.tmp/audit/` is a historical snapshot. This document records
repository changes against its 33 findings; it does not replace the business
questions or certify an untested production environment. Application changes were
authorized after the audit. No live payments, production writes or deployment were
performed.

## Finding disposition

“Resolved locally” means the repository defect has been corrected and checked in
the local environment. External deployment acceptance remains explicit below.

| Finding         | Disposition                                                  | Implementation and verification                                                                                                                                                                                                                                             |
| --------------- | ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PAYMENT-001     | Resolved locally                                             | `lib/booking/store.ts` makes settled charges no-ops. Lifecycle polling verifies pending attempts rather than refunding cancelled settled charges. Late/duplicate/cancelled charge regressions.                                                                              |
| PRICING-001     | Resolved locally                                             | Room mapper preserves full rule units/scope/year/eligibility; guest pricing uses `resolveNightlyRate`. Pricing regression and existing rate-resolution suite.                                                                                                               |
| BOOKING-001     | Resolved locally                                             | `guestReservationCommand` holds the parent lock through loading, writes, outbox and replay. Aggregate writes reject stale versions. Financial writes roll back together; scoped replay hashes reject changed bodies.                                                        |
| PAYMENT-002     | Resolved locally                                             | Structured provider outcomes in `lib/payments/refunds.ts`: acceptance remains pending, only processed settles. Failed outcomes preserve reserved entitlement for reconciliation. Replay/out-of-order tests.                                                                 |
| PAYMENT-003     | Resolved locally                                             | Stable merchant refund references, documented reference lookup before retry, leased claims. Simulator accepts then loses the response; retry retrieves the original refund without another POST.                                                                            |
| PAYMENT-004     | Resolved locally                                             | `reservationCommand` atomically claims, locks, executes and stores a response; exact versions serialize admin changes. Simultaneous admin refunds and replay tested.                                                                                                        |
| PAYMENT-005     | Resolved locally                                             | Initialization rechecks locked current obligation, supersedes old attempts; completion rejects or refunds unapplied stale/duplicate charges. Saved deposit requirement is authoritative.                                                                                    |
| PAYMENT-006     | Resolved locally                                             | Initialization explicitly sends NGN. Completion/recheck verify exact amount/currency, including duplicate events. Mismatch regressions.                                                                                                                                     |
| PAYMENT-007     | Resolved locally                                             | `requestReservationRefund` allocates across original charges after reserving pending/settled refunds; cancellation subtracts prior obligations. Simultaneous requests cannot exceed source capacity.                                                                        |
| BOOKING-002     | Resolved locally                                             | Manual pay-at-hotel stays pending; approval and paid state are independent. HTTP creation and unpaid projection tests.                                                                                                                                                      |
| BOOKING-003     | Resolved locally                                             | Common DB allocations include pending changes, record the selected physical room and allow the same booking's overlapping original/new dates. Paid change completion and failed-change preservation tested.                                                                 |
| BOOKING-004     | Resolved locally                                             | Admin change quotes retain extras/extra bed; saved snapshot, nights, extras and ledger are committed together through shared stay-change helpers. Integration regression verifies retained per-night extra quantities, guest snapshot and total after an admin date change. |
| BOOKING-005     | Resolved locally                                             | Proof-backed unpaid holds expire under the same allocation rules as other holds. Real proof-row expiry restores availability in integration tests.                                                                                                                          |
| BOOKING-006     | Resolved locally                                             | Dashboard check-in checks arrival in the configured property zone while holding the reservation lock. Future-arrival rejection tested.                                                                                                                                      |
| BOOKING-007     | Resolved locally                                             | Shared server stay validation enforces `childrenAllowed`; HTTP quote regression.                                                                                                                                                                                            |
| DATABASE-001    | Resolved locally                                             | Migration 0016 creates one trigger-maintained allocation domain with a PostgreSQL exclusion. Concurrent reservation/block inserts cannot both commit.                                                                                                                       |
| DATABASE-002    | Resolved locally                                             | DB triggers reject room/type mismatches; admin creation/assignment checks type and active status. Direct SQL mismatch regression.                                                                                                                                           |
| SECURITY-001    | Resolved locally                                             | Authentication endpoints inspect limiter `.allowed`; step-up has a bounded limiter. HTTP login regression verifies the eleventh request is throttled after the IP budget, alongside existing auth/limiter checks.                                                           |
| SECURITY-002    | Resolved locally                                             | Embedded paid booking creation requires `payments.record`; no-show refund overrides require `payments.refund` in both route/command, and are hidden for reception. Permission rejection leaves no financial write.                                                          |
| SECURITY-003    | Resolved locally                                             | Shared admin API guard checks CSRF on mutations before authentication/permissions. Missing and cross-origin token regressions.                                                                                                                                              |
| SECURITY-004    | Resolved locally                                             | Webhook listing projects an allowlist of diagnostic fields rather than returning raw financial/customer payloads. Raw retained events remain privileged recovery data.                                                                                                      |
| API-001         | Resolved locally                                             | Provider/type-scoped identity plus unique index and conflict-safe insert; signed replay has one durable event. Demo fixtures honor the same invariant.                                                                                                                      |
| API-002         | Resolved locally                                             | Real ISO calendar dates replace shape-only validation. Availability bounds ranges, advance days and nights before inventory queries. Reversed/impossible/overlong cases rejected.                                                                                           |
| RELIABILITY-001 | Resolved locally                                             | Remote payment/delivery calls have ten-second deadlines, independent jobs survive failures, shutdown stops between records. Real hung HTTP request abort verified.                                                                                                          |
| NOTIFY-001      | Resolved locally                                             | Worker renders saved/registered templates with booking variables; aliases map changed/cancelled/paid events, and obsolete confirmations report current truth. Delivery outage/retry tested.                                                                                 |
| DEVOPS-001      | Resolved locally                                             | Deploy dispatch requires successful CI for the tested push SHA. CI includes migration verification, financial/database/browser/recovery tests and build.                                                                                                                    |
| DEVOPS-002      | Repository work complete; operational acceptance outstanding | App/worker probes, obligation monitor, bounded shutdown, restore drill and runbook implemented. Actual alert destination, backup/PITR service and agreed RTO/RPO require infrastructure-owner evidence.                                                                     |
| QA-001          | Resolved locally                                             | Real HTTP/DB/provider/browser suite exercises the requested critical scenarios and runs in CI; E2E workers start an app using their own cloned DB. See matrix below.                                                                                                        |
| DOCS-001        | Resolved locally                                             | README uses current runtime/package manager, migrations, bootstrap, routes and worker commands; frozen install, migration checks and bootstrap exercised.                                                                                                                   |
| ARCH-001        | Resolved locally                                             | Admin commands separated into `lib/reservations/admin-commands.ts`; guest model/loader separated from writes; loader cannot persist projected expiry. Pricing/refund/transaction rules shared without additional infrastructure.                                            |
| BOOKING-008     | Resolved locally                                             | API cutoffs use `zonedClock`; cancellation deadlines use elapsed instants in the saved property zone. DST gap/fold regressions define earliest fold and forward-shift gap policy.                                                                                           |
| FRONTEND-001    | Resolved locally                                             | Confirmation/payment projection uses collected/refunded money rather than booking confirmation alone; unpaid confirmed stays show pay-at-hotel/full balance. Ownership-verification browser journey passes.                                                                 |
| PERFORMANCE-001 | Resolved locally                                             | Scoped room relation reads, no alternative-date counts for available stays, SQL-grouped payment summaries. Aggregated report equals raw ledger calculation.                                                                                                                 |

The browser regression also found pre-hydration native verification submission.
The form now waits for attached handlers and uses POST as its native fallback,
preventing email leakage into query strings. Both normal and global-error layouts
use the same bundled SIL-licensed fonts, so builds do not fetch Google fonts.

## Required scenario coverage

Primary assertions are in `tests/workflows-integration.test.ts`, supported by
`tests/allocation-integration.test.ts`, `tests/timezone-deadlines.test.ts` and the
existing unit suites. A skipped optional database test in a default developer run
is not counted as integration evidence; CI supplies explicit disposable DB access.

| Requested scenario          | Executable coverage                                                         |
| --------------------------- | --------------------------------------------------------------------------- |
| Successful creation         | Real quote → HTTP creation → database/snapshot assertion                    |
| Unavailable resource        | Occupied stay quote returns unavailable                                     |
| Concurrency beyond capacity | Two independent HTTP requests; exactly one creation                         |
| Overlaps                    | Existing reservation/date-change and concurrent block exclusion             |
| Invalid dates               | Impossible/reversed date API and schema checks                              |
| Expiration                  | Unpaid proof-backed hold expires and releases inventory                     |
| Duplicate submissions       | Same key returns same reservation; row count stays one                      |
| Unauthorized access         | Wrong email cannot verify; another guest cannot cancel                      |
| Price manipulation          | Altered expected total rejected before persistence                          |
| Failed payment              | Failure leaves collected amount zero                                        |
| Duplicate webhook           | Authenticated repeats produce one stored event/charge                       |
| Payment after expiry        | Booking stays expired; one refund obligation                                |
| Cancellation                | Prior refunds deducted; replay creates no duplicate obligation              |
| Unauthorized cancellation   | Guest without manage session receives 401                                   |
| Failed rescheduling         | Old stay/allocation persists; paid change holds real inventory              |
| Refund processing           | Lost response, lookup retry, pending/processed/failed/out-of-order outcomes |
| Timezone boundaries         | DST elapsed-hour/gap/fold and saved-deadline assertions                     |
| External failures           | Delivery 503/retry and actual ten-second provider timeout                   |
| Transaction rollback        | Injected write failure rolls back money and replay claim                    |
| Admin permissions           | Missing/cross-origin CSRF, missing auth, reception payment/refund denial    |

## Final verification — 6 December 2026

All checks below use synthetic data and local services. The final full run and
Playwright run used Node **22.23.5**. No database tests were skipped.

| Check                                          | Actual result                                                                                          | Local evidence                                                 |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------- |
| Frozen offline dependency install              | Passed; lockfile unchanged                                                                             | `.tmp/remediation/install-final.log`                           |
| Full unit/database/HTTP/provider/browser suite | **258 passed, 0 failed, 0 skipped**, 34 suites                                                         | `.tmp/remediation/full-final.log`                              |
| Separate Playwright worker/database tests      | **2 passed**                                                                                           | `.tmp/remediation/e2e-final.log`                               |
| TypeScript                                     | Passed, including Node 22 check                                                                        | `.tmp/remediation/typecheck-final.log`, `typecheck-node22.log` |
| ESLint                                         | Passed, no errors or warnings                                                                          | `.tmp/remediation/lint-final.log`                              |
| Prettier                                       | All matched files pass                                                                                 | `.tmp/remediation/format-check.log`                            |
| Migration metadata/DB verification             | Passed; required allocation constraints, enabled triggers and unique indexes present                   | `.tmp/remediation/schema-check.log`, `migrations-final.log`    |
| Generate next schema migration                 | No schema changes; no duplicate allocation migration                                                   | `.tmp/remediation/schema-next.log`                             |
| Populated 0015 → 0016 upgrade                  | Mismatch refuses atomically; corrected retry preserves original stay and expires legacy pending change | `.tmp/remediation/upgrade-final.log`, full suite               |
| Node 22 production build                       | Passed in isolated container with synthetic environment; no repository `.env` copied                   | `.tmp/remediation/build-final.log`                             |
| Built standalone Node 22 runtime               | `/api/health` and `/rooms` returned HTTP 200                                                           | `.tmp/remediation/runtime-node22.log`                          |
| Local obligation monitor                       | Passed; emitted zero review counts against the test baseline                                           | `.tmp/remediation/monitor-final.log`                           |
| Populated backup/restore                       | 42 public tables, 168 fixture rows, 171737-byte archive; 485 ms local drill; constraints preserved     | Full suite diagnostics                                         |
| Patch whitespace                               | `git diff --check` passed                                                                              | Working-tree verification                                      |

The restore timing is for a small synthetic fixture and is not a production RTO
measurement. Intermediate failures were retained as work evidence where available:
the new event uniqueness constraint exposed a duplicate demo fixture, cold browser
compilation exceeded earlier test timeouts under concurrent builds, and stopping
the disposable database interrupted one run. These were corrected or rerun in the
fully passing final gates above. The standalone runtime and build were also
verified independently of the development-server tests.

To reproduce the full database suite, supply `REMEDIATION_TEST_DATABASE_URL`,
`TASK_TEST_DATABASE_URL` and `SEED_TEST_DATABASE_URL` pointing to a migrated local
`quill_test` database; set `REDIS_TEST_URL` to disposable Redis and
`RECOVERY_TEST_CONTAINER` to its PostgreSQL container,
install Playwright Chromium, and run `pnpm test` with Node 22. CI supplies its local
service URL and runs migration/verification before the suite. For the separate
Playwright fixture suite, seed a dedicated local template with
`E2E_TEMPLATE_DATABASE_URL`, then run `pnpm test:e2e`.

## Rollout and residual acceptance

Apply migration 0016 before the new application and worker. It refuses historical
room/type mismatches or allocation conflicts. It expires legacy pending date
changes while preserving original stays; communicate/reconcile those requests and
any late charge before launch. Retain the SQL triggers/exclusion when generating
later migrations; `0016_snapshot.json` records the corresponding ORM schema.
Review historical refunds created by the former reconciliation behavior.

Refund retry behavior follows Paystack's documented merchant-reference contract:
[refund guide](https://paystack.com/docs/payments/refunds/) and
[refund API](https://paystack.com/docs/api/refund/). Fetch by merchant reference
uses `GET /refund?reference=...`; only `processed` settles local refunded money.
Local contract tests do not replace merchant-account test-mode acceptance.

Business decisions remain those in `.tmp/audit/16-OPEN-QUESTIONS.md`: inbox proof
versus email knowledge, proof hold length, price/policy changes, refunds/no-show
exceptions, finite extras, retention, and infrastructure ownership. Existing
semantics were retained except where the implementation contradicted its own
configured policy. Optional enterprise features were not invented.

Use [operations](OPERATIONS.md) for commands, alert thresholds and recovery.
Repository remediation does not authorize production deployment or establish live
provider delivery, protected backups, alarm receipt or agreed RTO/RPO. Those
checks remain explicit release acceptance requirements.
