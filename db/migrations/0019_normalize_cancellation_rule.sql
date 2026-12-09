UPDATE hotel_settings
SET
  after_deadline_rule = jsonb_build_object(
    'kind',
    'refund_percent',
    'percent',
    refund_bps_after_window::numeric / 100
  ),
  updated_at = now()
WHERE
  after_deadline_rule ->> 'kind' = 'percent'
  AND CASE
    WHEN jsonb_typeof(after_deadline_rule -> 'value') = 'number' THEN (after_deadline_rule ->> 'value')::numeric = refund_bps_after_window::numeric / 100
    ELSE false
  END;

ALTER TABLE "hotel_settings"
ADD CONSTRAINT "hotel_settings_after_deadline_rule" CHECK (
  CASE
    WHEN jsonb_typeof("hotel_settings"."after_deadline_rule") = 'object' THEN CASE
      WHEN "hotel_settings"."after_deadline_rule" ->> 'kind' IN ('first_night', 'full') THEN true
      WHEN "hotel_settings"."after_deadline_rule" ->> 'kind' = 'refund_percent'
      AND jsonb_typeof(
        "hotel_settings"."after_deadline_rule" -> 'percent'
      ) = 'number' THEN (
        "hotel_settings"."after_deadline_rule" ->> 'percent'
      )::numeric BETWEEN 0 AND 100
      ELSE false
    END
    ELSE false
  END
);
