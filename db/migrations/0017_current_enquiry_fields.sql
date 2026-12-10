-- Consolidate enquiry data into the canonical fields before removing duplicate columns.
UPDATE "enquiry_replies"
SET
  "sent_by" = COALESCE("sent_by", "staff_user_id"),
  "channel" = COALESCE("sent_via", "channel", 'email');

UPDATE "enquiry_notes"
SET
  "created_by" = COALESCE("created_by", "staff_user_id"),
  "body" = COALESCE("body", "note", '');

UPDATE "enquiries"
SET
  "reservation_id" = COALESCE("reservation_id", "converted_reservation_id");

ALTER TABLE "enquiry_notes"
DROP CONSTRAINT "enquiry_notes_staff_user_id_staff_users_id_fk";

ALTER TABLE "enquiry_replies"
DROP CONSTRAINT "enquiry_replies_staff_user_id_staff_users_id_fk";

ALTER TABLE "enquiry_notes"
ALTER COLUMN "body"
SET NOT NULL;

ALTER TABLE "enquiries"
DROP COLUMN "converted_reservation_id";

ALTER TABLE "enquiry_notes"
DROP COLUMN "staff_user_id";

ALTER TABLE "enquiry_notes"
DROP COLUMN "note";

ALTER TABLE "enquiry_replies"
DROP COLUMN "staff_user_id";

ALTER TABLE "enquiry_replies"
DROP COLUMN "sent_via";

ALTER TABLE "reservation_extras"
ALTER COLUMN "extra_id"
SET NOT NULL;
