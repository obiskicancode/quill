-- A single exclusion domain covers reservations, blocks and pending date changes.
-- Fail rather than silently repair existing conflicts or room/type mismatches.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM reservations r JOIN rooms u ON u.id=r.room_id WHERE r.room_type_id<>u.room_type_id) THEN
    RAISE EXCEPTION 'Resolve reservation room/type mismatches before applying 0016_booking_integrity';
  END IF;
END $$;

CREATE TABLE room_allocations (
  owner_kind TEXT NOT NULL CHECK (owner_kind IN ('reservation', 'block', 'change')),
  owner_id UUID NOT NULL,
  booking_key UUID NOT NULL,
  room_id UUID NOT NULL REFERENCES rooms (id) ON DELETE CASCADE,
  start_date date NOT NULL,
  end_date date NOT NULL CHECK (end_date > start_date),
  PRIMARY KEY (owner_kind, owner_id),
  CONSTRAINT no_conflicting_room_allocations EXCLUDE USING gist (
    room_id
    WITH
      =,
      booking_key
    WITH
      <>,
      daterange (start_date, end_date, '[)')
    WITH
      &&
  )
);

CREATE INDEX idx_alloc_booking ON room_allocations (booking_key);

CREATE OR REPLACE FUNCTION sync_room_allocation () RETURNS trigger AS $$
DECLARE kind text; own_id uuid; key_id uuid; target uuid; starts date; ends date; active boolean;
BEGIN
  kind := CASE TG_TABLE_NAME WHEN 'reservations' THEN 'reservation' WHEN 'room_blocks' THEN 'block' ELSE 'change' END;
  IF TG_OP='DELETE' THEN
    DELETE FROM room_allocations WHERE owner_kind=kind AND owner_id=OLD.id;
    RETURN OLD;
  END IF;
  own_id := NEW.id;
  IF kind='reservation' THEN
    key_id:=NEW.id; target:=NEW.room_id; starts:=NEW.check_in; ends:=NEW.check_out;
    active:=NEW.status IN ('pending','confirmed','checked_in');
    IF NOT EXISTS (SELECT 1 FROM rooms WHERE id=target AND room_type_id=NEW.room_type_id) THEN
      RAISE EXCEPTION 'Reservation room/type mismatch' USING ERRCODE='23514';
    END IF;
    IF NOT active THEN
      UPDATE reservation_changes SET status='cancelled',updated_at=now()
        WHERE reservation_id=NEW.id AND status IN ('awaiting_payment','awaiting_transfer','awaiting_verification','payment_failed');
    END IF;
  ELSIF kind='block' THEN
    key_id:=NEW.id; target:=NEW.room_id; starts:=NEW.start_date; ends:=NEW.end_date; active:=true;
  ELSE
    key_id:=NEW.reservation_id; target:=NEW.new_room_id; starts:=NEW.check_in; ends:=NEW.check_out;
    active:=NEW.status IN ('awaiting_payment','awaiting_transfer','awaiting_verification','payment_failed');
    IF active AND target IS NULL THEN RAISE EXCEPTION 'A date change requires an allocated room' USING ERRCODE='23514'; END IF;
    IF active AND NOT EXISTS (SELECT 1 FROM reservations r JOIN rooms u ON u.id=target
      WHERE r.id=key_id AND r.status IN ('pending','confirmed') AND r.room_type_id=u.room_type_id AND u.is_active AND u.status='active') THEN
      RAISE EXCEPTION 'Invalid date change room or reservation' USING ERRCODE='23514';
    END IF;
  END IF;
  IF active THEN
    INSERT INTO room_allocations(owner_kind,owner_id,booking_key,room_id,start_date,end_date)
      VALUES(kind,own_id,key_id,target,starts,ends)
      ON CONFLICT(owner_kind,owner_id) DO UPDATE SET booking_key=excluded.booking_key,
        room_id=excluded.room_id,start_date=excluded.start_date,end_date=excluded.end_date;
  ELSE
    DELETE FROM room_allocations WHERE owner_kind=kind AND owner_id=own_id;
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

-- Old holds never reserved new inventory. Expire them without moving the original stay;
-- any delayed payment is handled by the existing late-charge refund path.
UPDATE reservation_changes
SET
  status = 'expired',
  updated_at = now()
WHERE
  status IN (
    'awaiting_payment',
    'awaiting_transfer',
    'awaiting_verification',
    'payment_failed'
  );

INSERT INTO
  room_allocations
SELECT
  'reservation',
  id,
  id,
  room_id,
  check_in,
  check_out
FROM
  reservations
WHERE
  status IN ('pending', 'confirmed', 'checked_in');

INSERT INTO
  room_allocations
SELECT
  'block',
  id,
  id,
  room_id,
  start_date,
  end_date
FROM
  room_blocks;

DROP TRIGGER IF EXISTS trg_reservation_vs_blocks ON reservations;

DROP TRIGGER IF EXISTS trg_block_vs_reservations ON room_blocks;

CREATE TRIGGER trg_reservation_allocation
AFTER INSERT OR UPDATE OR DELETE ON reservations FOR EACH ROW
EXECUTE FUNCTION sync_room_allocation ();

CREATE TRIGGER trg_block_allocation
AFTER INSERT OR UPDATE OR DELETE ON room_blocks FOR EACH ROW
EXECUTE FUNCTION sync_room_allocation ();

CREATE TRIGGER trg_change_allocation
AFTER INSERT OR UPDATE OR DELETE ON reservation_changes FOR EACH ROW
EXECUTE FUNCTION sync_room_allocation ();

-- Historical duplicate deliveries remain in the table, but get a distinct legacy key.
WITH
  duplicates AS (
    SELECT
      id,
      row_number() OVER (
        PARTITION BY
          provider,
          event_id
        ORDER BY
          processed DESC,
          created_at,
          id
      ) AS n
    FROM
      payment_webhook_events
  )
UPDATE payment_webhook_events e
SET
  event_id = left(e.event_id, 106) || ':legacy:' || e.id::TEXT
FROM
  duplicates d
WHERE
  e.id = d.id
  AND d.n > 1;

CREATE UNIQUE INDEX uq_webhook_event ON payment_webhook_events (provider, event_id);

CREATE INDEX idx_pay_refund_source ON payments (refund_of_payment_id)
WHERE
  type = 'refund';

CREATE UNIQUE INDEX uq_active_reservation_change ON reservation_changes (reservation_id)
WHERE
  status IN (
    'awaiting_payment',
    'awaiting_transfer',
    'awaiting_verification',
    'payment_failed'
  );
