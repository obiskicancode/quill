-- Alert staff on first confirmation, not unpaid checkout holds. The existing
-- notification_logs trigger schedules delivery in the same transaction.
-- DEMO- references belong to synthetic fixtures, not live reservations.
CREATE FUNCTION enqueue_staff_booking_alert () RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status <> 'confirmed' OR NEW.confirmed_at IS NULL
      OR NEW.reference LIKE 'DEMO-%' THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF OLD.status = 'confirmed' OR OLD.confirmed_at IS NOT NULL THEN
      RETURN NEW;
    END IF;
  END IF;
  IF EXISTS (
    SELECT 1 FROM notification_logs
    WHERE reservation_id = NEW.id AND template_key = 'staff_new_booking'
  ) THEN
    RETURN NEW;
  END IF;
  INSERT INTO notification_logs (reservation_id, template_key, channel, recipient, status)
  SELECT NEW.id, 'staff_new_booking', 'email', addresses.email, 'queued'
  FROM (
    SELECT DISTINCT ON (lower(btrim(email))) btrim(email) AS email
    FROM notification_recipients
    WHERE is_active
      AND btrim(email) ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
      AND (template_key = 'all' OR template_key ~ '(booking|reservation|payment)')
    ORDER BY lower(btrim(email)), id
  ) AS addresses;
  RETURN NEW;
END;
$$;

--> statement-breakpoint
CREATE TRIGGER staff_booking_alert
AFTER INSERT OR UPDATE OF status ON reservations FOR EACH ROW
EXECUTE FUNCTION enqueue_staff_booking_alert ();
