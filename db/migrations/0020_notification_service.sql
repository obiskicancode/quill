ALTER TYPE "public"."notification_status"
ADD VALUE 'submitted' BEFORE 'queued';

ALTER TYPE "public"."notification_status"
ADD VALUE 'processing' BEFORE 'queued';

CREATE TABLE "notification_events" (
  "id" uuid PRIMARY KEY NOT NULL,
  "notification_id" uuid NOT NULL,
  "received_at" timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE "notification_templates" DISABLE ROW LEVEL SECURITY;

DROP TABLE "notification_templates" CASCADE;

ALTER TABLE "notification_logs"
ADD COLUMN "variables" jsonb;

ALTER TABLE "notification_logs"
ADD COLUMN "submission_payload" jsonb;

ALTER TABLE "notification_logs"
ADD COLUMN "service_notification_id" uuid;

ALTER TABLE "notification_logs"
ADD COLUMN "submitted_at" timestamp with time zone;

ALTER TABLE "notification_logs"
ADD COLUMN "service_updated_at" timestamp with time zone;

ALTER TABLE "notification_logs"
ADD COLUMN "provider_attempts" integer DEFAULT 0 NOT NULL;

ALTER TABLE "notification_events"
ADD CONSTRAINT "notification_events_notification_id_notification_logs_id_fk" FOREIGN KEY ("notification_id") REFERENCES "public"."notification_logs" ("id") ON DELETE no action ON UPDATE no action;

ALTER TABLE "notification_logs"
ADD CONSTRAINT "notification_logs_service_notification_id_unique" UNIQUE ("service_notification_id");

-- Staff-composed enquiry text becomes native service variables at cutover.
UPDATE notification_logs
SET
  variables = jsonb_build_object(
    'subject',
    coalesce(subject, 'Your enquiry'),
    'reply_body',
    body
  )
WHERE
  channel = 'email'
  AND status = 'queued'
  AND template_key LIKE 'enquiry_%'
  AND body IS NOT NULL;

-- Old non-booking messages cannot safely reconstruct security/refund inputs.
-- Preserve their history; an operator must recreate the original action.
UPDATE notification_logs
SET
  status = 'failed',
  error = 'Recreate this notification after service migration: structured variables unavailable'
WHERE
  channel = 'email'
  AND status = 'queued'
  AND reservation_id IS NULL
  AND variables IS NULL;

UPDATE background_tasks
SET
  state = 'dead',
  last_error = 'Notification requires recreation after service migration',
  lease_token = NULL,
  lease_expires_at = NULL,
  dispatch_token = NULL,
  dispatch_expires_at = NULL,
  published_at = NULL,
  updated_at = now()
WHERE
  kind = 'notification'
  AND record_id IN (
    SELECT
      id
    FROM
      notification_logs
    WHERE
      error = 'Recreate this notification after service migration: structured variables unavailable'
  );
