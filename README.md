# Quill Apartments: home page

Next.js (App Router), TypeScript, Tailwind CSS 3.

```bash
npm install
npm run dev        # http://localhost:3002
npm run typecheck
npm run build
```

## Where things live

- `app/globals.css` and `tailwind.config.ts`: every colour, radius, shadow and type size (design tokens). Rebrand here.
- `lib/site.ts`: hotel name, contact details, nav, trust signals, hero and intro copy. Items in [brackets] are placeholders.
- `lib/data.ts`: sample rooms, amenities, gallery and testimonials. Swap for database queries.
- `components/`: one file per component. `components/ui/` holds Button, Photo, TextLink, SectionHeading.

## Images

Drop files in `public/images/` (see the image list in DESIGN-SPEC.md). Missing files show a "Photo coming soon" placeholder, so the page never breaks.

## Routes this page links to

`/book` (receives `checkIn`, `checkOut`, `adults`, `children`, and `room` from a room card), `/rooms`, `/rooms/[slug]`, `/about`, `/amenities`, `/gallery`, `/contact`, `/enquiry`, `/policies`, `/policies/[slug]` (terms, privacy, cancellation-policy, house-rules).

## Local database with Docker Compose

```bash
cp .env.example .env
docker compose -f dev.compose.yaml up -d postgres
pnpm db:migrate
docker compose -f dev.compose.yaml up -d --build worker
```

The app runs on the host with `pnpm dev`; development Compose starts PostgreSQL on
`localhost:5432` with a named `postgres-data` volume and a lifecycle worker connected
to `postgres:5432` inside Docker. The worker waits for PostgreSQL to be healthy.
Its source directories are mounted read-only and Node watch mode restarts it when
imported code changes. Rebuild the worker after changing dependencies.
Stop both services with `docker compose -f dev.compose.yaml down` (the volume is
kept). Adding `-v` deletes the database volume.

## Booking lifecycle worker

Development Compose runs the worker, or you can run `pnpm worker` on the host
instead. The host command loads `.env`. The worker runs a batch immediately,
then waits `LIFECYCLE_INTERVAL_MS` (default: 60000) after each batch.
It expires booking holds and date changes, reconciles paid reservations, processes
pending refunds, and delivers queued notifications. Email delivery still requires
`NOTIFICATION_WEBHOOK_URL`.

Production Compose includes a separate `worker` service with no exposed ports.
Deploy both services with `docker compose up -d --build quill worker` after running
database migrations. Deployments that explicitly target only `quill` must include
`worker` too. Follow its structured logs with `docker compose logs -f worker`;
watch for `lifecycle.job_failed` and `lifecycle.task_failed` events.

A PostgreSQL session advisory lock prevents worker batches from overlapping.
`DATABASE_URL` must use a direct or session-preserving PostgreSQL connection;
transaction-mode connection pooling does not support this session lock.
Failures are logged, independent tasks still run, and the next batch retries
eligible work. SIGTERM/SIGINT interrupts idle waiting; active tasks finish before
the database connections close. Docker allows five minutes before forcing a stop.
Docker restarts a crashed worker. This polling worker does not provide exactly-once
external delivery; existing refund and notification retry behavior still applies.

The former `/api/cron/lifecycle` route has been removed. Remove external scheduler
calls to that route and the obsolete `CRON_SECRET` deployment variable.

Run `pnpm test` for worker loop, failure isolation, and process shutdown checks.
To verify advisory lock contention against a test database, set
`WORKER_TEST_DATABASE_URL` and run
`node --import tsx --test tests/lifecycle-worker-lock.test.ts`. This check only
acquires advisory locks; it does not read or modify application data.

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
