ALTER TABLE "staff_users"
ADD COLUMN "failed_login_count" SMALLINT DEFAULT 0 NOT NULL;

ALTER TABLE "staff_users"
ADD COLUMN "locked_until" TIMESTAMP WITH TIME ZONE;
