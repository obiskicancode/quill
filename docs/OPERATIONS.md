# Booking operations

Run app and lifecycle worker together. `/api/health` returns 503 if the database
cannot be queried. Alert on unhealthy app, missing `lifecycle.job_completed` for
three configured intervals, `refund.reconciliation_required`, failed delivery
counts and oldest pending refund/proof/notification age. Route alerts through the
existing deployment monitoring system; receiving an HTTP acknowledgement from a
notification service does not prove final recipient delivery.

Apply journal migrations before updated code. Migration 0016 builds a common
allocation exclusion for reservations, blocks and date changes. Existing room/type
mismatches or allocation conflicts deliberately stop migration; investigate and
correct them with hotel authorization rather than deleting history. Pending
date changes created before that migration are expired during rollout while original bookings remain intact.
Delayed charges follow the late-charge reconciliation path.

Migration 0017 consolidates enquiry replies, notes and converted booking links,
then removes their duplicate columns. Reservation extras must reference the
catalog. Missing catalog references stop the migration and roll back its changes;
repair the data explicitly before retrying. Deploy the app and worker together
after migration. Builds that use the removed columns cannot run against the
updated schema; recovery requires a compatible build or a tested database restore.

Refunds use a stable merchant refund reference. Only a provider `processed` result
settles the refund ledger. Pending/processing/attention states remain reserved.
Never manually replay an uncertain refund using a new reference: query the stable
reference and reconcile first. Review historical cancelled paid reservations and
refunds created by the old worker before enabling updated refund processing.

Notification receiver must accept rendered subject/body, use the supplied immutable
notification id to deduplicate deliveries, and return non-2xx on rejection. It must
not log reset links, private proof data or authorization payloads.

Before each release, take a database backup using the database host's supported
snapshot/PITR process and record the recovery point. Restore into an isolated
staging database, apply migrations, run database integration and booking journeys,
and record measured recovery time/data loss. The infrastructure owner must set
RTO/RPO and prove restore access. These objectives and live alert routing cannot be
verified from this repository alone.

Rollback: stop new release traffic and financial worker execution, preserve logs
and pending obligations, and redeploy the last compatible image. Do not roll back
the database blindly after new financial writes. Prefer a reviewed forward repair;
restore a backup only under an incident plan reconciling payments received since
the recovery point. Never rerun seeds or destructive schema push in production.

## Health and financial review

The worker writes an atomic heartbeat after successful batches and between remote
operations. Its Compose health check rejects a missing, future or stale heartbeat
(after three polling intervals, at least 90 seconds). SIGTERM stops taking further
refund/delivery records after the active bounded request; unprocessed refund claims
become eligible again when their five-minute lease expires.

Run `docker compose exec worker node --import tsx scripts/check-operations.ts`
from the existing deployment monitor at least once per minute. A nonzero result or
`operations.attention_required` requires investigation. The command checks the
heartbeat, refund errors/obligations older than 30 minutes, failed or old queued
notifications, and instant bookings left pending with collected money for over
five minutes. It emits counts rather than guest/payment payloads. Monitor container
health and `lifecycle.task_failed` as well. Configure the actual alert destination
and on-call owner in the deployment environment and test receipt before launch.

A provider `failed` refund does not erase the hotel's obligation: its payment
ledger entry remains pending, its refund record and error show the provider failure,
and its source capacity stays reserved. Investigate using the same merchant
reference; never allocate a second obligation to work around an uncertain outcome.
A late `processed` result settles the original obligation exactly once. A paid
charge cannot be changed to failed by a delayed recheck or webhook.

## Reproducible local recovery drill

Use only a disposable PostgreSQL container and a loopback database named
`quill_test` or `quill_test_<hex>`. Set `REMEDIATION_TEST_DATABASE_URL` and
`RECOVERY_TEST_CONTAINER`, then run `pnpm test:recovery`. No `.env` is loaded by this
command. It dumps the explicitly selected test database, restores into a newly
created unique database, compares every public table count, checks allocation
exclusions/orphans, reports measured bytes/rows/time, and drops only that generated
restore database. It never overwrites the source database. This is a schema/data
recovery regression, not a benchmark or a production backup service.

`pnpm test:integration` uses the same two explicit variables. It creates a fresh
migrated database and isolated Next process, uses synthetic secrets, a loopback
payment/delivery simulator, and installed Playwright Chromium. No repository `.env`
files are copied to that process. Install the browser with
`pnpm exec playwright install --with-deps chromium`. CI runs this suite as part of
`pnpm test`, including refund response loss, concurrent financial commands,
shutdown, browser ownership verification and a populated backup/restore drill.

## Release acceptance outside this repository

Before enabling paying customers, the infrastructure owner must record the agreed
RTO/RPO, schedule protected backups/PITR, perform a staging restore using actual
hosting access, test alert receipt, and verify private proof bucket permissions.
The merchant owner must exercise test-mode hosted checkout, signed charge/refund
notifications and reference lookup against their configured Paystack integration.
The notification receiver must prove deduplication and final delivery. Public
provider documentation and local simulators cannot establish those account-specific
facts. No production services were contacted during remediation.
