CREATE TABLE "quotes" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "reference" VARCHAR(20) NOT NULL,
  "check_in" date NOT NULL,
  "check_out" date NOT NULL,
  "breakdown" JSONB NOT NULL,
  "old_total_minor" INTEGER NOT NULL,
  "new_total_minor" INTEGER NOT NULL,
  "settle" VARCHAR(10) NOT NULL,
  "room_reassigned" BOOLEAN DEFAULT FALSE NOT NULL,
  "policy" JSONB NOT NULL,
  "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL,
  "created_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

CREATE INDEX "idx_quotes_ref" ON "quotes" USING btree ("reference");

CREATE INDEX "idx_quotes_expires" ON "quotes" USING btree ("expires_at");
