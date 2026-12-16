# Booking operations

Run app and lifecycle worker together. `/api/health` returns 503 if the database
cannot be queried. Alert on unhealthy app, stale worker readiness, overdue task publication or execution, `refund.reconciliation_required`, failed delivery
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

Automated emails use Distributed-Notification-System exclusively. Follow
[the setup and migration guide](NOTIFICATIONS.md) for template provisioning,
credentials, signed callbacks, reconciliation, and cutover. Never log reset links,
private proof data or authorization payloads.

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

The worker serves HTTP health checks on `127.0.0.1:9091` inside its container
(`WORKER_HEALTH_PORT` overrides the port). No port is published. `/live` returns
200 while the process can respond. `/ready` returns 200 only after startup, with
all configured consumers running, Redis/PostgreSQL responding, and recent relay
progress when the relay is enabled. Dependency checks are read-only, coalesced
across simultaneous requests, and each probe has a 1.5-second response deadline.
Probe failures return 503 without exposing dependency errors or credentials.
Readiness is checked directly; there are no heartbeat files or periodic readiness
writes. Idle queues remain ready. Queue configuration reconciliation still runs
independently of health probes.

SIGTERM/SIGINT marks readiness unavailable immediately and stops acquisition.
The health server continues answering `/live` (200) and `/ready` (503) while active
jobs drain, then closes before database connections are released. After 270
seconds the process exits with a failure; Docker allows five minutes in total.
Expired database leases recover interrupted work after restart. Docker probes
`/ready` using Node's built-in fetch with a two-second timeout. Queue backlog and
blocked obligations remain separate operational alerts; process readiness does
not establish business progress.

Run `docker compose exec worker node --import tsx scripts/check-operations.ts`
from the existing deployment monitor at least once per minute. A nonzero result or
`operations.attention_required` requires investigation. The command checks the
worker readiness, refund errors/obligations older than 30 minutes, failed or old queued
notifications, and instant bookings left pending with collected money for over
five minutes. It emits counts rather than guest/payment payloads. Monitor container
health and `queue.maintenance_task_failed` as well. Configure the actual alert destination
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

## Durable task execution and recovery

Migration 0018 adds `background_tasks` and transactional triggers on
`notification_logs`, `payments`, `reservations`, and `reservation_changes`.
Triggers insert tasks without Redis access. Admin notification retry changes
increment the existing task generation atomically; lifetime attempt counters are
preserved. A unique `(kind, record_id)` key prevents duplicate obligations.
`quill_repair_tasks(100)` backfills missing tasks in bounded batches without
resetting existing task state. Startup drains these batches; steady-state repair
runs every five minutes.

The relay runs every second, claims publication leases with `SKIP LOCKED`, commits,
publishes outside the transaction, then conditionally acknowledges the lease.
It publishes tasks up to two minutes before due, using BullMQ delay. A publication
lease lasts 30 seconds. An acknowledged task that remains pending beyond its due
time and a 60-second visibility grace is republished with a new dispatch version.
The relay reuses an existing waiting, delayed or active job instead of multiplying
a healthy backlog. Missing or terminal jobs are replaced. This includes jobs lost
after complete Redis data loss. Before publishing, the relay restores missing
queue concurrency limits and the maintenance scheduler; an expiring configuration
marker also triggers reconciliation every 30 seconds. Pending work is never
considered finished merely because a job was published.

Processors claim a 120-second PostgreSQL execution lease, renewed every 30 seconds.
Claims check generation, due time and state. Settlement locks the task, checks the
unexpired token, then commits the domain outcome and task outcome atomically.
The relay also closes unfinished tasks whose domain records were settled by a
late authenticated webhook, including previously blocked work.
Stale workers cannot commit results. External requests remain at least once:
notification submissions reuse immutable request IDs and payloads; refunds keep one merchant
identity and reconcile uncertain outcomes. No global PostgreSQL advisory lock is
needed by the workers. Delivery and reconciliation execute through durable tasks;
there is no parallel batch delivery entry point.

PostgreSQL owns retries; BullMQ jobs use one automatic attempt. A pending result
gets a new generation and durable retry deadline. Unexpected errors use
exponential backoff with jitter, capped at one hour. Ten consecutive execution
failures or lease expirations block the task; ordinary pending provider responses
reset this failure count and do not consume the failure budget. Lifetime execution
attempts remain visible. Notification submission retries use backoff and bounded `Retry-After` handling.
Accepted jobs are reconciled by polling and signed callbacks; the notification
service owns SMTP retries. Invalid requests fail; missing configuration, credentials,
templates, or provider setup block the submission for operator repair.

Pending payment checks run every five minutes, hourly after one day; after seven
days unresolved payments require operator reconciliation. Expired/cancelled
bookings remain eligible for provider verification so late charges reach the
existing late-charge handling path. Payment and refund settlement remains
monotonic when webhooks race with workers.

A refund initiation that may have reached the provider is never blindly submitted
again. Subsequent attempts call the adapter's refund lookup using the same stable
reference. If lookup cannot establish the previous outcome, the task blocks for
review; the financial obligation and reserved capacity remain intact. Verify the
provider's actual lookup/idempotency contract in merchant test mode before launch.
Resuming a blocked task does not authorize creating a new refund identity.

Review `queue.enqueue_failed`, `queue.relay_failed`, `queue.job_failed`,
`queue.task_failed`, `queue.settlement_failed`, `queue.stale_result_ignored`, and
`queue.configuration_failed`. `pnpm ops:check` also reports blocked/dead tasks, expired
execution leases, and tasks overdue by more than five minutes. Alert on Redis
memory/rejected writes, disk/AOF errors, queue backlog age and relay publication
lag through the existing deployment monitor. Logs and Redis payloads carry IDs,
not recipient details or rendered content.

After fixing the underlying configuration/provider problem, a trusted operator
with database access can resume a blocked task and record an active owner's
identity and reason in the same transaction:

```bash
pnpm worker:resume <task-id> owner@example.com 'Provider configuration repaired and verified'
# In the worker image:
docker compose exec worker node --import tsx scripts/resume-background-task.ts \
  <task-id> owner@example.com 'Provider configuration repaired and verified'
```

This CLI records attribution; it is not an authentication boundary. Restrict
container/database access. It preserves counters and resumes only blocked tasks.
Rejected submissions and confirmed service delivery failures use the authenticated
admin retry action. Uncertain submissions retain the same request ID and payload;
a confirmed remote failure creates an audited resend with a new identity.

## Worker rollout and rollback

1. Stop the previous worker instance. Keep the app available for domain writes.
2. Apply migration 0018 using journal migrations. It backfills up to 1000 records
   of each category; startup repair handles any remaining backlog.
3. Deploy the app and new worker with Redis, then verify readiness, decreasing
   task age and notification/provider simulator results.
4. Preserve PostgreSQL and Redis volumes across deployments. If Redis is lost,
   restart consumers/relay; unfinished due work is republished after its visibility
   grace or execution lease expiry. No data repair or new financial identity is
   required for queue reconstruction.
5. Roll back code only to a schema-compatible release using the durable task
   executor. Stop current consumers before replacing them, and preserve the task
   ledger and domain records for reconciliation.

Development Compose uses `redis:7.4.2-alpine`, AOF with `appendfsync everysec`,
`noeviction`, and `redis-data`. Production connects to the shared Redis instance
through `REDIS_URL`. Monitor memory and disk usage. Financial correctness relies
on the durable PostgreSQL ledger and verified provider outcomes. In development,
the worker resolves loopback Redis and PostgreSQL URLs to the Compose services.

## Departure and credit controls

For an ordinary departure, settle the balance first. Record only money actually received. Open the reservation detail to review checkout. The dashboard quick action cannot grant credit or reduce the agreed charge.

- An owner or manager can approve credit for the outstanding balance. Enter the responsible payer, collection due date in the hotel's calendar and business reason. A same-day due date is valid. Do not put payment credentials or identity document numbers into these fields.
- For early departure, leave unused nights unchanged to retain the agreed charge. To grant a concession, enter the reduction against each unused night and a reason. The hotel date of checkout is the first eligible unused night. Each reduction is limited to the recorded nightly rate. The combined reduction cannot exceed the remaining stay value. This is a final invoice concession. It preserves the rate history, taxes, extras and scheduled dates. Review the treatment of tax and service charges with the property's accountant before enabling concessions.
- If a concession creates a surplus, checkout reserves a refund against the original payments. A request is not proof of payout. Reconcile the resulting provider or manual obligations in Payments. Existing unsettled refunds must be resolved first.
- The checkout transaction records the actor, original price, adjustments and credit decision. It releases the unit and retains the actual departure timestamp separately from the scheduled departure. Refresh after a stale edit or uncertain response before retrying.
- Review outstanding post-checkout balances in dashboard attention items each day. Follow the reservation link to review the payer and due date. Record later receipts against the same booking. The balance closes through ordinary collection. Credit approval is not a payment or a write-off.

## Payment origin rollout

Apply migration 0024 before deploying writers that use the POS provider. Upgrade the worker and API together. Retain the additive enum value if rolling back. A legacy process must not route a POS return to an online gateway. Pause such work until compatible readers are active.

Review historical manual card receipts with the hotel's terminal records before releasing any associated online refunds. Do not relabel all card transactions. For previously cancelled bookings compare settled and pending refund records to the agreed cancellation fee before correcting any historical balance or retention. The migration does not rewrite old receipts or initiate payments.

## Payment reconciliation

Apply migration 0025 before deploying the app and worker. It adds nullable recorder and review-note fields. Keep them during rollback. Older writers automatically mark some entries reconciled, so check any transactions recorded during a rollback. No historical review or recorder is inferred.

1. Review pending transfers against the hotel bank statement from the reservation. Confirm received funds or reject an unmatched proof. Review pending refunds separately. A gateway status check establishes the payment status only.
2. In Payments, choose **Needs Reconciliation**. The review queue uses the payment date. Its amount adds receipts and refunds as positive values to review. Net revenue subtracts refunds.
3. Match each completed transaction to the cash count, terminal settlement, bank statement or payout evidence. For gateway batches, check fees and the batch total against the deposit. A different manager or owner must review cash and POS entries where Quill knows the recorder. For older entries without that attribution, verify who recorded them independently.
4. Select only matched entries. Record a statement or till reference without bank credentials. Review skipped and missing counts. Unverified online charges stay open for investigation.
5. Only an owner can undo a review with a reason. Both decisions are audited per transaction. Neither changes the amount received, booking state or payout status.
