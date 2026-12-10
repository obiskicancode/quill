CREATE TABLE "background_tasks" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "kind" TEXT NOT NULL,
  "record_id" UUID NOT NULL,
  "payload_version" INTEGER DEFAULT 1 NOT NULL,
  "generation" INTEGER DEFAULT 1 NOT NULL,
  "state" TEXT DEFAULT 'pending' NOT NULL,
  "available_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  "attempts" INTEGER DEFAULT 0 NOT NULL,
  "failures" INTEGER DEFAULT 0 NOT NULL,
  "last_error" TEXT,
  "lease_token" UUID,
  "lease_expires_at" TIMESTAMP WITH TIME ZONE,
  "dispatch_token" UUID,
  "dispatch_expires_at" TIMESTAMP WITH TIME ZONE,
  "dispatch_version" INTEGER DEFAULT 0 NOT NULL,
  "published_at" TIMESTAMP WITH TIME ZONE,
  "created_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  "updated_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  CONSTRAINT "background_tasks_kind" CHECK (
    "background_tasks"."kind" IN (
      'notification',
      'refund',
      'payment',
      'hold-expiry',
      'change-expiry'
    )
  ),
  CONSTRAINT "background_tasks_state" CHECK (
    "background_tasks"."state" IN (
      'pending',
      'running',
      'succeeded',
      'blocked',
      'dead'
    )
  ),
  CONSTRAINT "background_tasks_counters" CHECK (
    "background_tasks"."attempts" >= 0
    AND "background_tasks"."failures" >= 0
    AND "background_tasks"."generation" > 0
    AND "background_tasks"."dispatch_version" >= 0
    AND "background_tasks"."payload_version" = 1
  ),
  CONSTRAINT "background_tasks_lease" CHECK (
    (
      "background_tasks"."state" = 'running'
      AND "background_tasks"."lease_token" IS NOT NULL
      AND "background_tasks"."lease_expires_at" IS NOT NULL
    )
    OR (
      "background_tasks"."state" <> 'running'
      AND "background_tasks"."lease_token" IS NULL
      AND "background_tasks"."lease_expires_at" IS NULL
    )
  )
);

CREATE UNIQUE INDEX "background_tasks_business_key" ON "background_tasks" USING btree ("kind", "record_id");

CREATE INDEX "background_tasks_due" ON "background_tasks" USING btree ("available_at", "id")
WHERE
  "background_tasks"."state" = 'pending';

CREATE INDEX "background_tasks_leases" ON "background_tasks" USING btree ("lease_expires_at")
WHERE
  "background_tasks"."state" = 'running';

-- All task creation shares the caller's transaction, including nested commands,
-- admin retries and direct repository writes. No Redis call is made by triggers.
CREATE FUNCTION quill_schedule_task (
  task_kind TEXT,
  target_id UUID,
  due_at TIMESTAMPTZ,
  replace_existing BOOLEAN DEFAULT FALSE
) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO background_tasks(kind, record_id, available_at)
  VALUES(task_kind, target_id, due_at)
  ON CONFLICT (kind, record_id) DO UPDATE SET
    state='pending', generation=background_tasks.generation+1,
    available_at=EXCLUDED.available_at, lease_token=NULL, lease_expires_at=NULL,
    dispatch_token=NULL, dispatch_expires_at=NULL, published_at=NULL,
    last_error=NULL, updated_at=now()
  WHERE replace_existing;
END;
$$;

CREATE FUNCTION quill_notification_task () RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.channel='email' AND NEW.status='queued' THEN
    IF TG_OP='INSERT' THEN
      PERFORM quill_schedule_task('notification', NEW.id,
        greatest(now(), coalesce(NEW.last_attempt_at + interval '5 minutes', now())));
    ELSIF OLD.status IS DISTINCT FROM NEW.status THEN
      PERFORM quill_schedule_task('notification', NEW.id,
        greatest(now(), coalesce(NEW.last_attempt_at + interval '5 minutes', now())), true);
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER notification_task
AFTER INSERT OR UPDATE OF status ON notification_logs FOR EACH ROW
EXECUTE FUNCTION quill_notification_task ();

CREATE FUNCTION quill_payment_task () RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status='pending' AND NEW.provider IN ('paystack','flutterwave','stripe') THEN
    IF TG_OP='INSERT' THEN
      PERFORM quill_schedule_task(CASE WHEN NEW.type='refund' THEN 'refund' ELSE 'payment' END,
        NEW.id, CASE WHEN NEW.type='refund' THEN greatest(now(), coalesce(NEW.refund_claimed_at + interval '5 minutes', now()))
        ELSE greatest(now(), NEW.created_at + interval '2 minutes') END);
    ELSIF OLD.status IS DISTINCT FROM NEW.status THEN
      PERFORM quill_schedule_task(CASE WHEN NEW.type='refund' THEN 'refund' ELSE 'payment' END,
        NEW.id, now(), true);
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER payment_task
AFTER INSERT OR UPDATE OF status ON payments FOR EACH ROW
EXECUTE FUNCTION quill_payment_task ();

CREATE FUNCTION quill_expiry_task () RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE kind text;
BEGIN
  kind := CASE WHEN TG_TABLE_NAME='reservations' THEN 'hold-expiry' ELSE 'change-expiry' END;
  IF NEW.hold_expires_at IS NOT NULL THEN
    IF TG_OP='INSERT' THEN
      PERFORM quill_schedule_task(kind, NEW.id, NEW.hold_expires_at);
    ELSIF OLD.hold_expires_at IS DISTINCT FROM NEW.hold_expires_at THEN
      PERFORM quill_schedule_task(kind, NEW.id, NEW.hold_expires_at, true);
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER reservation_expiry_task
AFTER INSERT OR UPDATE OF hold_expires_at ON reservations FOR EACH ROW
EXECUTE FUNCTION quill_expiry_task ();

CREATE TRIGGER change_expiry_task
AFTER INSERT OR UPDATE OF hold_expires_at ON reservation_changes FOR EACH ROW
EXECUTE FUNCTION quill_expiry_task ();

-- Online repair uses the same idempotent function. Bounded calls are made outside
-- the delivery queues; existing task states/attempts are never reset by repair.
CREATE FUNCTION quill_repair_tasks (batch_size INTEGER DEFAULT 100) RETURNS INTEGER LANGUAGE plpgsql AS $$
DECLARE repaired integer := 0; affected integer;
BEGIN
  INSERT INTO background_tasks(kind,record_id,available_at)
  SELECT 'notification',n.id,greatest(now(),coalesce(n.last_attempt_at+interval '5 minutes',now()))
  FROM notification_logs n WHERE n.channel='email' AND n.status='queued'
  AND NOT EXISTS (SELECT 1 FROM background_tasks t WHERE t.kind='notification' AND t.record_id=n.id)
  ORDER BY n.created_at,n.id LIMIT batch_size ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS affected = ROW_COUNT; repaired := repaired+affected;
  INSERT INTO background_tasks(kind,record_id,available_at)
  SELECT CASE WHEN p.type='refund' THEN 'refund' ELSE 'payment' END,p.id,
    CASE WHEN p.type='refund' THEN greatest(now(),coalesce(p.refund_claimed_at+interval '5 minutes',now()))
      ELSE greatest(now(),p.created_at+interval '2 minutes') END
  FROM payments p WHERE p.status='pending' AND p.provider IN ('paystack','flutterwave','stripe')
  AND NOT EXISTS (SELECT 1 FROM background_tasks t WHERE t.kind=CASE WHEN p.type='refund' THEN 'refund' ELSE 'payment' END AND t.record_id=p.id)
  ORDER BY p.created_at,p.id LIMIT batch_size ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS affected = ROW_COUNT; repaired := repaired+affected;
  INSERT INTO background_tasks(kind,record_id,available_at)
  SELECT 'hold-expiry',r.id,r.hold_expires_at FROM reservations r
  WHERE r.status='pending' AND r.hold_expires_at IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM background_tasks t WHERE t.kind='hold-expiry' AND t.record_id=r.id)
  ORDER BY r.hold_expires_at,r.id LIMIT batch_size ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS affected = ROW_COUNT; repaired := repaired+affected;
  INSERT INTO background_tasks(kind,record_id,available_at)
  SELECT 'change-expiry',r.id,r.hold_expires_at FROM reservation_changes r
  WHERE r.status IN ('awaiting_payment','awaiting_transfer','payment_failed','awaiting_verification')
  AND NOT EXISTS (SELECT 1 FROM background_tasks t WHERE t.kind='change-expiry' AND t.record_id=r.id)
  ORDER BY r.hold_expires_at,r.id LIMIT batch_size ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS affected = ROW_COUNT; RETURN repaired+affected;
END;
$$;

-- Bound migration duration; startup repair continues draining any larger backlog.
SELECT
  quill_repair_tasks (1000);
