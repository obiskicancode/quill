CREATE TABLE "payment_proofs" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "payment_id" UUID NOT NULL,
  "storage_key" TEXT NOT NULL,
  "mime_type" VARCHAR(100) NOT NULL,
  "size_bytes" INTEGER NOT NULL,
  "uploaded_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

CREATE TABLE "refunds" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "reservation_id" UUID NOT NULL,
  "payment_id" UUID,
  "amount_minor" INTEGER NOT NULL,
  "method" VARCHAR(30) DEFAULT 'none' NOT NULL,
  "status" VARCHAR(30) DEFAULT 'none' NOT NULL,
  "timeline" VARCHAR(100),
  "reason" TEXT,
  "provider_ref" VARCHAR(150),
  "created_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  "processed_at" TIMESTAMP WITH TIME ZONE
);

CREATE TABLE "reservation_changes" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "reservation_id" UUID NOT NULL,
  "quote_id" UUID,
  "new_room_id" UUID,
  "check_in" date NOT NULL,
  "check_out" date NOT NULL,
  "breakdown" JSONB NOT NULL,
  "total_minor" INTEGER NOT NULL,
  "amount_due_minor" INTEGER NOT NULL,
  "status" VARCHAR(30) DEFAULT 'awaiting_payment' NOT NULL,
  "method" VARCHAR(20),
  "room_reassigned" BOOLEAN DEFAULT FALSE NOT NULL,
  "policy" JSONB NOT NULL,
  "hold_expires_at" TIMESTAMP WITH TIME ZONE NOT NULL,
  "payment_id" UUID,
  "created_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  "updated_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

ALTER TABLE "facilities"
ADD COLUMN "kind" VARCHAR(30) DEFAULT 'other' NOT NULL;

ALTER TABLE "facilities"
ADD COLUMN "opening_hours" VARCHAR(255);

ALTER TABLE "facilities"
ADD COLUMN "pricing" VARCHAR(20);

ALTER TABLE "facilities"
ADD COLUMN "price_note" TEXT;

ALTER TABLE "facilities"
ADD COLUMN "capacity" VARCHAR(100);

ALTER TABLE "facilities"
ADD COLUMN "layouts" TEXT[] DEFAULT '{}'::TEXT[] NOT NULL;

ALTER TABLE "facilities"
ADD COLUMN "cta_label" VARCHAR(100);

ALTER TABLE "facilities"
ADD COLUMN "cta_topic" VARCHAR(50);

ALTER TABLE "gallery_images"
ADD COLUMN "thumbnail_url" TEXT;

ALTER TABLE "gallery_images"
ADD COLUMN "room_type_id" UUID;

ALTER TABLE "gallery_images"
ADD COLUMN "facility_id" UUID;

ALTER TABLE "gallery_images"
ADD COLUMN "width" INTEGER;

ALTER TABLE "gallery_images"
ADD COLUMN "height" INTEGER;

ALTER TABLE "gallery_images"
ADD COLUMN "color" VARCHAR(9);

ALTER TABLE "gallery_images"
ADD COLUMN "blur_data_url" TEXT;

ALTER TABLE "site_pages"
ADD COLUMN "intro" TEXT;

ALTER TABLE "site_pages"
ADD COLUMN "hero_image_url" TEXT;

ALTER TABLE "site_pages"
ADD COLUMN "hero_image_alt" VARCHAR(255);

ALTER TABLE "site_pages"
ADD COLUMN "content" JSONB;

ALTER TABLE "testimonials"
ADD COLUMN "room_type_id" UUID;

ALTER TABLE "extras"
ADD COLUMN "max_quantity" INTEGER DEFAULT 10 NOT NULL;

ALTER TABLE "room_types"
ADD COLUMN "min_stay_nights" SMALLINT DEFAULT 1 NOT NULL;

ALTER TABLE "room_types"
ADD COLUMN "extra_bed_available" BOOLEAN DEFAULT FALSE NOT NULL;

ALTER TABLE "room_types"
ADD COLUMN "show_price" BOOLEAN DEFAULT TRUE NOT NULL;

ALTER TABLE "room_types"
ADD COLUMN "breakfast_included" BOOLEAN DEFAULT FALSE NOT NULL;

ALTER TABLE "room_types"
ADD COLUMN "taxes_included" BOOLEAN DEFAULT FALSE NOT NULL;

ALTER TABLE "room_types"
ADD COLUMN "view_notes" TEXT;

ALTER TABLE "hotel_settings"
ADD COLUMN "min_nights" SMALLINT DEFAULT 1 NOT NULL;

ALTER TABLE "hotel_settings"
ADD COLUMN "max_nights" SMALLINT DEFAULT 30 NOT NULL;

ALTER TABLE "hotel_settings"
ADD COLUMN "same_day_cutoff" VARCHAR(5) DEFAULT '18:00' NOT NULL;

ALTER TABLE "hotel_settings"
ADD COLUMN "site_config" JSONB;

ALTER TABLE "hotel_settings"
ADD COLUMN "manage_settings" JSONB;

ALTER TABLE "hotel_settings"
ADD COLUMN "policy_settings" JSONB;

ALTER TABLE "payment_proofs"
ADD CONSTRAINT "payment_proofs_payment_id_payments_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payments" ("id") ON DELETE CASCADE ON UPDATE NO ACTION;

ALTER TABLE "refunds"
ADD CONSTRAINT "refunds_reservation_id_reservations_id_fk" FOREIGN KEY ("reservation_id") REFERENCES "public"."reservations" ("id") ON DELETE CASCADE ON UPDATE NO ACTION;

ALTER TABLE "refunds"
ADD CONSTRAINT "refunds_payment_id_payments_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payments" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

ALTER TABLE "reservation_changes"
ADD CONSTRAINT "reservation_changes_reservation_id_reservations_id_fk" FOREIGN KEY ("reservation_id") REFERENCES "public"."reservations" ("id") ON DELETE CASCADE ON UPDATE NO ACTION;

ALTER TABLE "reservation_changes"
ADD CONSTRAINT "reservation_changes_quote_id_quotes_id_fk" FOREIGN KEY ("quote_id") REFERENCES "public"."quotes" ("id") ON DELETE SET NULL ON UPDATE NO ACTION;

ALTER TABLE "reservation_changes"
ADD CONSTRAINT "reservation_changes_new_room_id_rooms_id_fk" FOREIGN KEY ("new_room_id") REFERENCES "public"."rooms" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

ALTER TABLE "reservation_changes"
ADD CONSTRAINT "reservation_changes_payment_id_payments_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payments" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

CREATE INDEX "idx_pp_payment" ON "payment_proofs" USING btree ("payment_id");

CREATE INDEX "idx_refunds_res" ON "refunds" USING btree ("reservation_id");

CREATE INDEX "idx_refunds_status" ON "refunds" USING btree ("status");

CREATE INDEX "idx_rc_res" ON "reservation_changes" USING btree ("reservation_id");

CREATE INDEX "idx_rc_status" ON "reservation_changes" USING btree ("status");

CREATE INDEX "idx_rc_hold" ON "reservation_changes" USING btree ("hold_expires_at");

ALTER TABLE "gallery_images"
ADD CONSTRAINT "gallery_images_room_type_id_room_types_id_fk" FOREIGN KEY ("room_type_id") REFERENCES "public"."room_types" ("id") ON DELETE SET NULL ON UPDATE NO ACTION;

ALTER TABLE "testimonials"
ADD CONSTRAINT "testimonials_room_type_id_room_types_id_fk" FOREIGN KEY ("room_type_id") REFERENCES "public"."room_types" ("id") ON DELETE SET NULL ON UPDATE NO ACTION;
