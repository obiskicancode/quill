# Quill Apartments

Single-property hotel booking and administration built with Next.js App Router,
React 19, strict TypeScript, Tailwind 4, PostgreSQL and Drizzle.

Use Node 22 and pnpm 12.4.2 (the packageManager field). Install with
`pnpm install --frozen-lockfile`. Copy `.env.example` to `.env` and configure a
local database and distinct authentication secrets. Never use production data
for tests or demo seeds.

Run `pnpm db:migrate`, `pnpm db:verify`, then `pnpm seed:bootstrap` to initialize
hotel settings and an owner using the documented OWNER_* environment variables.
Run `pnpm dev` and the separate worker. Next development defaults to port 3000;
use `pnpm dev --port 3002` to match the example site URL.

Public booking starts at `/rooms` and `/checkout`; signed booking access is used
at `/booking/confirmation` and `/booking/manage`. Staff sign in at `/admin/login`.
Server commands live in `lib/booking`, `lib/manage` and `lib/db/repositories`;
contracts in `schemas`/`types`; UI features in `components`; SQL migrations in
`db/migrations`. Do not replace journal migrations with schema push: inventory
constraints and triggers are part of booking integrity.

Validate with `pnpm typecheck`, `pnpm exec eslint .`, `pnpm test` and `pnpm build`.
Disposable local database regression tests use `REMEDIATION_TEST_DATABASE_URL`.
The financial/browser/recovery gate also needs `RECOVERY_TEST_CONTAINER` and
`pnpm exec playwright install --with-deps chromium`; see `pnpm test:integration`.
Display fonts are bundled under `app/fonts/` with their SIL Open Font Licenses;
application builds require no font-service network access.
See [operations](docs/OPERATIONS.md) before deploying.

## Local database with Docker Compose

```bash
cp .env.example .env
docker compose -f dev.compose.yaml up -d postgres redis
pnpm db:migrate
docker compose -f dev.compose.yaml up -d --build worker
```

The app runs on the host with `pnpm dev`; development Compose starts PostgreSQL on
`localhost:5432` and Redis on `localhost:6379`, with named persistent volumes.
Set `DATABASE_URL` and `REDIS_URL` in `.env` for host commands. The Docker
worker maps loopback URLs to the Compose service addresses and waits for both
services to be healthy. Its source directories are mounted read-only and Node
watch mode restarts it when imported code changes. Rebuild after changing dependencies.
To use custom host ports, set `POSTGRES_HOST_PORT` or `REDIS_HOST_PORT` and use
the matching port in the host URL.
Stop the services with `docker compose -f dev.compose.yaml down`; volumes are kept.
Adding `-v` deletes both database and queue data.

## Background workers

Development Compose runs the worker, or run `pnpm worker` on the host instead.
`REDIS_URL` is required by the worker and also backs application rate limiting.
Rate limiting retains its in-memory fallback when Redis is unavailable.

Migration `0018_background_tasks` adds a PostgreSQL task ledger and transactional
triggers. Every email notification, online payment/refund, and hold deadline
creates its task in the same transaction as the business write. Rollbacks remove
both. APIs never need Redis to commit a booking or its delivery obligation.

A relay publishes committed tasks every second. Four independent BullMQ queues
process one record per job:

| Queue                 | Work                                                   | Default concurrency |
| --------------------- | ------------------------------------------------------ | ------------------- |
| `quill-notifications` | Deliver one email notification                         | 5                   |
| `quill-refunds`       | Initiate or reconcile one refund                       | 2                   |
| `quill-payments`      | Verify one payment                                     | 3                   |
| `quill-lifecycle`     | Expire one hold/change, or run a bounded expiry repair | 1                   |

Concurrency is enforced globally across replicas and locally per process.
`WORKER_*_CONCURRENCY` overrides the defaults; use identical settings across
replicas. Each queue also limits starts per second to its configured concurrency.
Every worker runs all four queue consumers. `WORKER_RELAY_ENABLED=false`
disables the relay for a service hosting only consumers. At least one service
must run the relay. `WORKER_QUEUES` is no longer used.

PostgreSQL owns business attempts, retry deadlines, execution leases and outcomes.
BullMQ jobs carry only task IDs, generations and a payload version. Redis loss
replays unfinished tasks without resetting attempts. Notification submissions retry transient failures with backoff; the notification
service owns SMTP retries and reports terminal outcomes through signed callbacks
and status polling.
Payment verification starts after two minutes and pending results are rescheduled
fairly. Refunds always retain their original merchant identity; an uncertain
previous submission is reconciled before any further action. External delivery
is at least once. Quill reuses immutable service request IDs after uncertain
submissions; the service deduplicates accepted requests.
Email delivery requires the notification service configuration. Follow the
[notification setup guide](docs/NOTIFICATIONS.md) to provision Quill, create each
template, configure callbacks, and replace the environment placeholders.
Set `NOTIFICATION_FROM` in the worker environment to a single mailbox authorized
by your SMTP provider, such as `Quill Apartments <notifications@example.com>`.

`LIFECYCLE_INTERVAL_MS` (default 60000) controls the bounded expiry repair sweep;
it never sends emails or calls payment providers. The relay repairs expired
execution leases every second and missing task records every five minutes.
The worker exposes loopback-only `/live` and `/ready` endpoints on
`WORKER_HEALTH_PORT` (default 9091). Readiness checks current dependencies and
configured worker responsibilities, including while queues are idle.
SIGTERM/SIGINT stops acquisition and drains active work before closing connections.
See [operations](docs/OPERATIONS.md) for retries, rollout, alerts and recovery.

Production Compose includes Redis (`redis:7.4.2-alpine`), AOF persistence,
`noeviction`, an internal network and a worker health check. A single Redis
container provides restart recovery, not high availability. Run migrations before
starting the worker, and stop the previous worker instance during cutover:

```bash
docker compose stop worker
# Apply database migrations using the deployment's migration step.
docker compose up -d --build quill worker
```

To test against disposable services, set `TASK_TEST_DATABASE_URL` (a local
PostgreSQL database with `test` in its name) and `REDIS_TEST_URL`, then run
`pnpm test:queues`. Tests create and remove their own database and use unique
Redis prefixes. CI runs these tests alongside the booking, financial, browser and
backup/recovery gates. `pnpm test` skips external-service suites when their
explicit test variables are absent.

## Logging

Server code and maintenance scripts use the shared Winston logger in
`lib/logger.ts`. Logs are timestamped JSON on stdout, with warnings and errors on
stderr, so both Compose services work with Docker's existing log rotation.
Set `LOG_LEVEL=debug` for lifecycle task timings and diagnostic events; the default
is `info`. Use `logger.info('event.name', { reservationId })` or
`logger.error('event.failed', { error })` to retain error stacks and causes.

Credentials, reset links, request bodies and sensitive metadata fields are
redacted. Avoid passing entire requests, payment payloads or user records to the
logger. Next.js instrumentation captures uncaught server errors; caught API
failures log their route and operation. Browser error boundaries submit bounded,
rate-limited reports to `/api/telemetry/errors`, which writes them through Winston.

## Upload and payment providers

Set `PAYMENT_PROVIDER=paystack` and `PAYMENT_PAYSTACK_SECRET_KEY` for online
payments. Optional settings are `PAYMENT_PAYSTACK_PUBLIC_KEY` and
`PAYMENT_PAYSTACK_BASE_URL`. Other payment IDs require a registered adapter;
selecting an ID alone does not enable it. The go-live check tests adapter availability.

Uploads use local storage only when `NODE_ENV=development`; production defaults
to Oracle Object Storage and refuses the local provider, even if explicitly selected.
Development files live in `.uploads/public` and `.uploads/private`; receipts are
served only through the authenticated admin endpoint. The public local-upload
route is disabled outside development.

Each upload path selects its own destination and passes its bucket to the adapter.
There is no shared `STORAGE_ORACLE_BUCKET`. Configure four distinct OCI buckets:

| Upload purpose    | Bucket environment variable      | Recommended name         | Access  |
| ----------------- | -------------------------------- | ------------------------ | ------- |
| Transfer receipts | `STORAGE_ORACLE_RECEIPTS_BUCKET` | `quill-payment-receipts` | Private |
| Brand assets      | `STORAGE_ORACLE_BRAND_BUCKET`    | `quill-brand-assets`     | Public  |
| Room images       | `STORAGE_ORACLE_ROOMS_BUCKET`    | `quill-room-images`      | Public  |
| Gallery images    | `STORAGE_ORACLE_GALLERY_BUCKET`  | `quill-gallery-images`   | Public  |

Set `STORAGE_ORACLE_REGION`, `STORAGE_ORACLE_ACCESS_KEY_ID` and
`STORAGE_ORACLE_SECRET_ACCESS_KEY` using an OCI Customer Secret Key pair.
`STORAGE_ORACLE_ENDPOINT` must be the namespace compatibility endpoint, for example
`https://<namespace>.compat.objectstorage.<region>.oraclecloud.com`.
`STORAGE_ORACLE_FORCE_PATH_STYLE=true` is the default. The AWS SDK is only the
client for Oracle's [S3-compatible API](https://docs.oracle.com/en-us/iaas/Content/Object/Tasks/s3compatibleapi.htm).
Create these buckets in OCI; configuring their names does not provision them.

Set `STORAGE_ORACLE_BRAND_BASE_URL`, `STORAGE_ORACLE_ROOMS_BASE_URL` and
`STORAGE_ORACLE_GALLERY_BASE_URL` to each public bucket's object URL prefix or
CDN base URL. URLs must include any namespace/bucket/object prefix needed before
an object key. Compose passes these public URLs during the image-optimization
build as well as at runtime. Production does not mount a local upload volume and
never falls back to local files when Oracle is unavailable.

The background worker deletes superseded and removed public images after checking
their current references. Abandoned uploads are eligible after 24 hours. The
worker deletes the specific OCI object version when the upload recorded one.
Page revisions restore text and images that are still referenced by current
content, including drafts.

Run `pnpm images:reconcile` with the database and public buckets for the same
deployment to count older, unreferenced uploads. Run it with `--apply` only when
those buckets are exclusive to that database. This queues matching objects for
the worker, which checks references again before deleting. Gallery drafts and
private receipts remain outside the reconciliation. For historical uploads
without a recorded version ID, use OCI's noncurrent-version lifecycle policy if
the public bucket has versioning enabled.

Inside the worker container, run the same command as
`node --import tsx scripts/reconcile-public-images.ts`.

Receipt reads require `payments.view`, select a proof belonging to the requested
reservation/payment, and audit access on the server. Receipts have no public URL
and use no-store caching. Existing receipt keys refer to the configured receipt
bucket; migrate existing objects before changing that destination. Development
uploads are not copied to production automatically.

The configuration uses `STORAGE_ORACLE_*` and `PAYMENT_PAYSTACK_*` under
`config.STORAGE.ORACLE` and `config.PAYMENT.PAYSTACK`.
See `.env.example` for the complete configuration.

## Seeding development data

The current database schema is defined in `db/schema/` and versioned by
`db/migrations/`. Apply migrations before seeding; seed commands do not replace them.

```bash
pnpm db:migrate
pnpm db:verify
pnpm seed:bootstrap
pnpm seed:demo
```

Bootstrap needs `OWNER_EMAIL` and `OWNER_PASSWORD` when creating the first owner.
It preserves existing owner credentials and edited settings. Notification recipients
are configured separately under Admin → Settings → Notifications. Email templates are configured in the notification service. Seeds use the current schema and do not convert
older data formats. Runtime reads use current content fields, notification keys
and cancellation rules. Recreate disposable datasets instead of converting old
formats at runtime. Legal pages remain drafts; configure real hotel contact
details, payment accounts and policies before publishing.

Demo seeding needs the three `DEMO_*_PASSWORD` values and a matching
`DEMO_DB_HOST_ALLOWLIST`. It is refused in production. The explicit
`--i-understand-this-is-demo-data` flag bypasses the host allowlist only; it cannot
bypass the production guard. Demo images are local, and synthetic transfer receipts
use `.uploads/private/proofs/seed-demo/` with local development storage, never a
public receipt URL. Demo seeding does not upload files to Oracle. For proof previews, run the app
with `NODE_ENV=development` and `STORAGE_PROVIDER=local`.

Rerunning preserves existing records and credentials. To replace an older demo
dataset or to regenerate dates, use the dedicated
reset first, then reseed:

```bash
pnpm seed:reset-demo
pnpm seed:demo
```

Reset removes tracked demo records and child records belonging to demo bookings.
It preserves bootstrap/E2E data. Database constraints abort reset if independent
records still reference demo data, including bookings using demo inventory or
audit history referring to demo staff. Asset cleanup follows a
successful database commit; a failed reset preserves both data and assets.
`SEED_NOW` and `SEED_RANDOM_SEED` make demonstration dates and arrival choices
reproducible. A real application's transactional records should never use demo
inventory.

`pnpm seed:e2e` recreates a separate template database on the same local PostgreSQL
server. `E2E_TEMPLATE_DATABASE_URL` must contain `e2e` in the database name and must
not point to `DATABASE_URL`; the default appends `_e2e_template`. The template is
recreated deliberately, so use a disposable database. Templates use synthetic
credentials, with optional `E2E_OWNER_EMAIL` and `E2E_OWNER_PASSWORD` overrides; real `OWNER_*` values are not copied. `pnpm test:e2e` creates
worker clones and runs each app against its matching clone.

Run seed regression checks with `SEED_TEST_DATABASE_URL` pointing at a disposable
local PostgreSQL server:

```bash
node --import tsx --test tests/seed-guards.test.ts tests/seed-integration.test.ts
```

The tests create their own migrated scratch database and check booking views,
price itemization, payment/refund totals, relations, reruns, template rendering,
current content contracts and reset rollback. They do not seed the supplied
base database.
