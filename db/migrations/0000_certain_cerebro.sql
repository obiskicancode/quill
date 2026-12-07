CREATE TYPE "public"."block_reason" AS ENUM(
  'maintenance',
  'owner_hold',
  'renovation',
  'other'
);

CREATE TYPE "public"."booking_source" AS ENUM('website', 'admin', 'phone', 'walk_in');

CREATE TYPE "public"."cancellation_policy_type" AS ENUM(
  'flexible',
  'moderate',
  'strict',
  'non_refundable',
  'custom'
);

CREATE TYPE "public"."confirmation_mode" AS ENUM('instant', 'manual_approval');

CREATE TYPE "public"."enquiry_status" AS ENUM('new', 'replied', 'closed', 'converted');

CREATE TYPE "public"."enquiry_type" AS ENUM(
  'booking_enquiry',
  'general',
  'group_booking',
  'event_conference',
  'corporate',
  'complaint_feedback'
);

CREATE TYPE "public"."extra_pricing_unit" AS ENUM(
  'per_stay',
  'per_night',
  'per_guest',
  'per_guest_per_night'
);

CREATE TYPE "public"."gallery_category" AS ENUM(
  'rooms',
  'facilities',
  'exterior',
  'dining',
  'events',
  'surroundings',
  'other'
);

CREATE TYPE "public"."notification_channel" AS ENUM('email', 'whatsapp', 'sms');

CREATE TYPE "public"."notification_status" AS ENUM('queued', 'sent', 'failed');

CREATE TYPE "public"."payment_mode" AS ENUM('full_online', 'deposit_online', 'pay_at_hotel');

CREATE TYPE "public"."payment_provider" AS ENUM(
  'paystack',
  'flutterwave',
  'stripe',
  'bank_transfer',
  'cash'
);

CREATE TYPE "public"."payment_status" AS ENUM('pending', 'paid', 'failed', 'refunded');

CREATE TYPE "public"."payment_type" AS ENUM('deposit', 'balance', 'full', 'refund');

CREATE TYPE "public"."rate_adjustment_type" AS ENUM('fixed_price', 'percent_markup', 'amount_markup');

CREATE TYPE "public"."reservation_status" AS ENUM(
  'pending',
  'confirmed',
  'checked_in',
  'checked_out',
  'cancelled',
  'no_show',
  'expired'
);

CREATE TYPE "public"."room_status" AS ENUM('active', 'maintenance', 'inactive');

CREATE TYPE "public"."staff_role" AS ENUM('owner', 'manager', 'reception');

CREATE TYPE "public"."token_purpose" AS ENUM('reset', 'invite');

CREATE TABLE "bank_accounts" (
  "id" VARCHAR(36) PRIMARY KEY NOT NULL,
  "bank_name" VARCHAR(150) NOT NULL,
  "account_name" VARCHAR(200) NOT NULL,
  "account_number" VARCHAR(50) NOT NULL,
  "sort_code" VARCHAR(20),
  "iban" VARCHAR(50),
  "swift_bic" VARCHAR(20),
  "currency" VARCHAR(3) DEFAULT 'NGN' NOT NULL,
  "instructions" TEXT,
  "is_active" BOOLEAN DEFAULT TRUE NOT NULL,
  "sort_order" INTEGER DEFAULT 0 NOT NULL,
  "created_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  "updated_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

CREATE TABLE "hotel_settings" (
  "id" SMALLINT PRIMARY KEY DEFAULT 1 NOT NULL,
  "display_name" VARCHAR(200) NOT NULL,
  "legal_name" VARCHAR(200),
  "registration_number" VARCHAR(100),
  "tagline" VARCHAR(255),
  "property_type" VARCHAR(50),
  "year_established" SMALLINT,
  "description" TEXT,
  "logo_url" TEXT,
  "logo_alt" VARCHAR(255),
  "favicon_url" TEXT,
  "primary_color" VARCHAR(9),
  "secondary_color" VARCHAR(9),
  "hero_title" VARCHAR(255),
  "hero_subtitle" VARCHAR(255),
  "hero_image_url" TEXT,
  "hero_image_alt" VARCHAR(255),
  "default_og_image_url" TEXT,
  "address" TEXT NOT NULL,
  "city" VARCHAR(100) NOT NULL,
  "state" VARCHAR(100),
  "country" VARCHAR(2) DEFAULT 'NG' NOT NULL,
  "latitude" NUMERIC(9, 6),
  "longitude" NUMERIC(9, 6),
  "google_maps_url" TEXT,
  "google_maps_embed_url" TEXT,
  "directions_text" TEXT,
  "nearest_airport_note" TEXT,
  "public_phones" TEXT[] DEFAULT '{}'::TEXT[] NOT NULL,
  "whatsapp_number" VARCHAR(30),
  "whatsapp_prefill_message" TEXT DEFAULT 'Hello, I would like to enquire about a room.',
  "public_email" VARCHAR(255),
  "contact_form_recipient" VARCHAR(255),
  "reception_hours" VARCHAR(150),
  "google_reviews_url" TEXT,
  "google_business_url" TEXT,
  "enquiry_response_hours" SMALLINT DEFAULT 24 NOT NULL,
  "timezone" VARCHAR(64) DEFAULT 'Africa/Lagos' NOT NULL,
  "check_in_time" TIME DEFAULT '14:00' NOT NULL,
  "check_out_time" TIME DEFAULT '12:00' NOT NULL,
  "early_checkin_policy" TEXT,
  "late_checkout_policy" TEXT,
  "cancellation_policy_type" TEXT DEFAULT 'moderate' NOT NULL,
  "free_cancellation_hours" SMALLINT DEFAULT 48,
  "after_deadline_rule" JSONB DEFAULT '{"kind":"first_night"}'::JSONB NOT NULL,
  "deposit_bps" SMALLINT DEFAULT 0 NOT NULL,
  "tax_bps" SMALLINT DEFAULT 750 NOT NULL,
  "service_charge_bps" SMALLINT DEFAULT 0 NOT NULL,
  "currency" VARCHAR(3) DEFAULT 'NGN' NOT NULL,
  "currency_minor_unit" SMALLINT DEFAULT 2 NOT NULL,
  "price_display_includes_tax" BOOLEAN DEFAULT FALSE NOT NULL,
  "children_allowed" BOOLEAN DEFAULT TRUE NOT NULL,
  "max_guests_per_room_default" SMALLINT DEFAULT 2 NOT NULL,
  "extra_bed_allowed" BOOLEAN DEFAULT FALSE NOT NULL,
  "extra_bed_price_minor" INTEGER,
  "id_required_at_check_in" BOOLEAN DEFAULT TRUE NOT NULL,
  "id_requirement_text" TEXT,
  "house_rules" TEXT[] DEFAULT '{}'::TEXT[] NOT NULL,
  "pets_allowed" BOOLEAN DEFAULT FALSE NOT NULL,
  "pets_policy_text" TEXT,
  "smoking_policy" VARCHAR(20) DEFAULT 'non_smoking' NOT NULL,
  "min_lead_time_hours" SMALLINT DEFAULT 2 NOT NULL,
  "max_advance_booking_days" INTEGER DEFAULT 365 NOT NULL,
  "hold_minutes" SMALLINT DEFAULT 15 NOT NULL,
  "auto_expire_holds" BOOLEAN DEFAULT TRUE NOT NULL,
  "confirmation_mode_default" TEXT DEFAULT 'instant' NOT NULL,
  "allow_guest_cancellation" BOOLEAN DEFAULT TRUE NOT NULL,
  "guest_cancel_cutoff_hours" SMALLINT DEFAULT 48,
  "refund_bps_after_window" SMALLINT DEFAULT 0 NOT NULL,
  "require_transfer_proof" BOOLEAN DEFAULT TRUE NOT NULL,
  "allow_online_payment" BOOLEAN DEFAULT TRUE NOT NULL,
  "allow_pay_at_hotel" BOOLEAN DEFAULT TRUE NOT NULL,
  "allow_bank_transfer" BOOLEAN DEFAULT TRUE NOT NULL,
  "guest_self_service_change_dates" BOOLEAN DEFAULT TRUE NOT NULL,
  "guest_self_service_cancel" BOOLEAN DEFAULT TRUE NOT NULL,
  "guest_self_service_add_extras" BOOLEAN DEFAULT FALSE NOT NULL,
  "enquiry_response_hours_display" SMALLINT DEFAULT 24 NOT NULL,
  "hero_cta_text" VARCHAR(50) DEFAULT 'Book direct',
  "maintenance_mode" BOOLEAN DEFAULT FALSE NOT NULL,
  "analytics" JSONB,
  "consent" JSONB,
  "social" JSONB,
  "updated_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  CONSTRAINT "hotel_settings_singleton" CHECK ("hotel_settings"."id" = 1),
  CONSTRAINT "chk_bps" CHECK (
    "hotel_settings"."tax_bps" BETWEEN 0 AND 10000
    AND "hotel_settings"."service_charge_bps" BETWEEN 0 AND 10000
    AND "hotel_settings"."deposit_bps" BETWEEN 0 AND 10000
    AND "hotel_settings"."refund_bps_after_window" BETWEEN 0 AND 10000
  )
);

CREATE TABLE "social_links" (
  "id" VARCHAR(36) PRIMARY KEY NOT NULL,
  "platform" VARCHAR(50) NOT NULL,
  "url" TEXT NOT NULL,
  "label" VARCHAR(100),
  "is_active" BOOLEAN DEFAULT TRUE NOT NULL,
  "sort_order" INTEGER DEFAULT 0 NOT NULL,
  "created_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  "updated_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

CREATE TABLE "password_reset_tokens" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "staff_user_id" UUID NOT NULL,
  "token_hash" VARCHAR(255) NOT NULL,
  "purpose" "token_purpose" DEFAULT 'reset' NOT NULL,
  "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL,
  "used_at" TIMESTAMP WITH TIME ZONE,
  "requested_ip" "inet",
  "created_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  CONSTRAINT "password_reset_tokens_token_hash_unique" UNIQUE ("token_hash")
);

CREATE TABLE "staff_recovery_codes" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "staff_user_id" UUID NOT NULL,
  "code_hash" VARCHAR(255) NOT NULL,
  "used_at" TIMESTAMP WITH TIME ZONE,
  "created_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

CREATE TABLE "staff_sessions" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "staff_user_id" UUID NOT NULL,
  "session_token_hash" VARCHAR(255) NOT NULL,
  "user_agent" TEXT,
  "ip_address" "inet",
  "device_info" JSONB,
  "last_seen_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL,
  "revoked_at" TIMESTAMP WITH TIME ZONE,
  "step_up_verified_at" TIMESTAMP WITH TIME ZONE,
  "created_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  CONSTRAINT "staff_sessions_session_token_hash_unique" UNIQUE ("session_token_hash")
);

CREATE TABLE "staff_users" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "email" VARCHAR(255) NOT NULL,
  "password_hash" VARCHAR(255),
  "first_name" VARCHAR(100) NOT NULL,
  "last_name" VARCHAR(100) NOT NULL,
  "role" "staff_role" DEFAULT 'reception' NOT NULL,
  "phone" VARCHAR(30),
  "is_active" BOOLEAN DEFAULT TRUE NOT NULL,
  "invited_at" TIMESTAMP WITH TIME ZONE,
  "invited_by" UUID,
  "invite_expires_at" TIMESTAMP WITH TIME ZONE,
  "last_login_at" TIMESTAMP WITH TIME ZONE,
  "last_login_ip" "inet",
  "mfa_enabled" BOOLEAN DEFAULT FALSE NOT NULL,
  "mfa_secret_encrypted" TEXT,
  "deactivated_at" TIMESTAMP WITH TIME ZONE,
  "deactivated_by" UUID,
  "created_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  "updated_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  CONSTRAINT "staff_users_email_unique" UNIQUE ("email")
);

CREATE TABLE "amenities" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "key" VARCHAR(50) NOT NULL,
  "label" VARCHAR(100) NOT NULL,
  "icon" VARCHAR(50),
  "description" TEXT,
  "sort_order" INTEGER DEFAULT 0 NOT NULL,
  "is_active" BOOLEAN DEFAULT TRUE NOT NULL,
  "created_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  CONSTRAINT "amenities_key_unique" UNIQUE ("key")
);

CREATE TABLE "extras" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "name" VARCHAR(150) NOT NULL,
  "slug" VARCHAR(150) NOT NULL,
  "description" TEXT,
  "price_minor" INTEGER DEFAULT 0 NOT NULL,
  "pricing_unit" "extra_pricing_unit" DEFAULT 'per_stay' NOT NULL,
  "is_active" BOOLEAN DEFAULT TRUE NOT NULL,
  "sort_order" INTEGER DEFAULT 0 NOT NULL,
  "created_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  "updated_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  CONSTRAINT "extras_slug_unique" UNIQUE ("slug")
);

CREATE TABLE "rate_rules" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "room_type_id" UUID,
  "name" VARCHAR(150) NOT NULL,
  "start_date" date NOT NULL,
  "end_date" date NOT NULL,
  "min_nights" SMALLINT DEFAULT 1,
  "max_nights" SMALLINT,
  "days_of_week" SMALLINT[],
  "adjustment_type" "rate_adjustment_type" NOT NULL,
  "adjustment_value" INTEGER NOT NULL,
  "priority" INTEGER DEFAULT 0 NOT NULL,
  "is_active" BOOLEAN DEFAULT TRUE NOT NULL,
  "created_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  "updated_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  CONSTRAINT "chk_rule_dates" CHECK (
    "rate_rules"."end_date" >= "rate_rules"."start_date"
  )
);

CREATE TABLE "room_blocks" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "room_id" UUID NOT NULL,
  "start_date" date NOT NULL,
  "end_date" date NOT NULL,
  "reason" "block_reason" DEFAULT 'maintenance' NOT NULL,
  "notes" TEXT,
  "created_by" UUID,
  "created_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  "updated_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  CONSTRAINT "chk_block_dates" CHECK (
    "room_blocks"."end_date" > "room_blocks"."start_date"
  )
);

CREATE TABLE "room_type_amenities" (
  "room_type_id" UUID NOT NULL,
  "amenity_id" UUID NOT NULL,
  "created_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

CREATE TABLE "room_types" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "name" VARCHAR(150) NOT NULL,
  "slug" VARCHAR(150) NOT NULL,
  "short_description" TEXT,
  "description" TEXT,
  "bed_config" VARCHAR(100),
  "max_adults" SMALLINT DEFAULT 2 NOT NULL,
  "max_children" SMALLINT DEFAULT 0 NOT NULL,
  "max_occupancy" SMALLINT DEFAULT 2 NOT NULL,
  "base_price_minor" INTEGER DEFAULT 0 NOT NULL,
  "weekend_price_minor" INTEGER,
  "extra_adult_price_minor" INTEGER DEFAULT 0,
  "extra_child_price_minor" INTEGER DEFAULT 0,
  "size_sqm" NUMERIC(6, 2),
  "floor_info" VARCHAR(50),
  "smoking_allowed" BOOLEAN DEFAULT FALSE NOT NULL,
  "pets_allowed" BOOLEAN DEFAULT FALSE NOT NULL,
  "is_active" BOOLEAN DEFAULT TRUE NOT NULL,
  "is_featured" BOOLEAN DEFAULT FALSE NOT NULL,
  "sort_order" INTEGER DEFAULT 0 NOT NULL,
  "meta_title" VARCHAR(160),
  "meta_description" VARCHAR(320),
  "cover_image_url" TEXT,
  "cover_image_alt" VARCHAR(255),
  "created_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  "updated_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  CONSTRAINT "room_types_slug_unique" UNIQUE ("slug"),
  CONSTRAINT "chk_rt_price" CHECK (
    "room_types"."base_price_minor" >= 0
    AND "room_types"."max_adults" >= 1
  )
);

CREATE TABLE "rooms" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "room_type_id" UUID NOT NULL,
  "room_number" VARCHAR(20) NOT NULL,
  "floor" VARCHAR(20),
  "status" "room_status" DEFAULT 'active' NOT NULL,
  "notes" TEXT,
  "is_active" BOOLEAN DEFAULT TRUE NOT NULL,
  "created_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  "updated_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

CREATE TABLE "idempotency_keys" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "key" VARCHAR(255) NOT NULL,
  "method" VARCHAR(10),
  "path" VARCHAR(255),
  "request_hash" VARCHAR(64),
  "response" JSONB,
  "status_code" INTEGER,
  "reservation_id" UUID,
  "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL,
  "created_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  CONSTRAINT "idempotency_keys_key_unique" UNIQUE ("key")
);

CREATE TABLE "payment_webhook_events" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "provider" "payment_provider" NOT NULL,
  "event_id" VARCHAR(150) NOT NULL,
  "event_type" VARCHAR(100),
  "payload" JSONB NOT NULL,
  "headers" JSONB,
  "processed" BOOLEAN DEFAULT FALSE NOT NULL,
  "processed_at" TIMESTAMP WITH TIME ZONE,
  "error" TEXT,
  "created_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

CREATE TABLE "payments" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "reservation_id" UUID NOT NULL,
  "reference" VARCHAR(50) NOT NULL,
  "provider" "payment_provider" NOT NULL,
  "type" "payment_type" DEFAULT 'full' NOT NULL,
  "status" "payment_status" DEFAULT 'pending' NOT NULL,
  "amount_minor" INTEGER NOT NULL,
  "currency" VARCHAR(3) DEFAULT 'NGN' NOT NULL,
  "fee_minor" INTEGER DEFAULT 0,
  "net_amount_minor" INTEGER,
  "provider_ref" VARCHAR(150),
  "provider_response" JSONB,
  "refund_of_payment_id" UUID,
  "channel" VARCHAR(50),
  "ip_address" "inet",
  "reconciled" BOOLEAN DEFAULT FALSE NOT NULL,
  "reconciled_at" TIMESTAMP WITH TIME ZONE,
  "reconciled_by" UUID,
  "note" TEXT,
  "paid_at" TIMESTAMP WITH TIME ZONE,
  "failed_at" TIMESTAMP WITH TIME ZONE,
  "created_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  "updated_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  CONSTRAINT "payments_reference_unique" UNIQUE ("reference"),
  CONSTRAINT "chk_pay_amount" CHECK ("payments"."amount_minor" > 0)
);

CREATE TABLE "reservation_extras" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "reservation_id" UUID NOT NULL,
  "extra_id" UUID,
  "name" VARCHAR(150) NOT NULL,
  "quantity" INTEGER DEFAULT 1 NOT NULL,
  "unit_price_minor" INTEGER NOT NULL,
  "total_minor" INTEGER NOT NULL,
  "pricing_unit" "extra_pricing_unit" DEFAULT 'per_stay' NOT NULL,
  "created_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

CREATE TABLE "reservation_nights" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "reservation_id" UUID NOT NULL,
  "date" date NOT NULL,
  "rate_minor" INTEGER NOT NULL,
  "created_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

CREATE TABLE "reservation_status_history" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "reservation_id" UUID NOT NULL,
  "from_status" "reservation_status",
  "to_status" "reservation_status" NOT NULL,
  "reason" TEXT,
  "changed_by" UUID,
  "metadata" JSONB,
  "created_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

CREATE TABLE "reservations" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "reference" VARCHAR(20) NOT NULL,
  "room_id" UUID NOT NULL,
  "room_type_id" UUID NOT NULL,
  "guest_name" VARCHAR(200) NOT NULL,
  "guest_email" VARCHAR(255),
  "guest_email_missing" BOOLEAN DEFAULT FALSE NOT NULL,
  "guest_phone" VARCHAR(30) NOT NULL,
  "guest_country" VARCHAR(2),
  "arrival_time" VARCHAR(20),
  "special_requests" TEXT,
  "check_in" date NOT NULL,
  "check_out" date NOT NULL,
  "adults" SMALLINT DEFAULT 1 NOT NULL,
  "children" SMALLINT DEFAULT 0 NOT NULL,
  "nights" SMALLINT NOT NULL,
  "status" "reservation_status" DEFAULT 'pending' NOT NULL,
  "booking_source" "booking_source" DEFAULT 'website' NOT NULL,
  "payment_mode" "payment_mode" DEFAULT 'full_online' NOT NULL,
  "confirmation_mode" "confirmation_mode" DEFAULT 'instant' NOT NULL,
  "channel" VARCHAR(50),
  "subtotal_minor" INTEGER DEFAULT 0 NOT NULL,
  "extras_minor" INTEGER DEFAULT 0 NOT NULL,
  "discount_minor" INTEGER DEFAULT 0 NOT NULL,
  "tax_minor" INTEGER DEFAULT 0 NOT NULL,
  "service_charge_minor" INTEGER DEFAULT 0 NOT NULL,
  "total_minor" INTEGER DEFAULT 0 NOT NULL,
  "deposit_required_minor" INTEGER DEFAULT 0 NOT NULL,
  "amount_paid_minor" INTEGER DEFAULT 0 NOT NULL,
  "amount_refunded_minor" INTEGER DEFAULT 0 NOT NULL,
  "balance_minor" INTEGER DEFAULT 0 NOT NULL,
  "currency" VARCHAR(3) DEFAULT 'NGN' NOT NULL,
  "hold_expires_at" TIMESTAMP WITH TIME ZONE,
  "terms_accepted_at" TIMESTAMP WITH TIME ZONE,
  "terms_accepted_ip" "inet",
  "staff_terms_accepted" BOOLEAN DEFAULT FALSE NOT NULL,
  "confirmed_at" TIMESTAMP WITH TIME ZONE,
  "confirmed_by" UUID,
  "checked_in_at" TIMESTAMP WITH TIME ZONE,
  "checked_out_at" TIMESTAMP WITH TIME ZONE,
  "cancelled_at" TIMESTAMP WITH TIME ZONE,
  "cancellation_reason" TEXT,
  "change_count" SMALLINT DEFAULT 0 NOT NULL,
  "snapshot" JSONB,
  "notes" TEXT,
  "created_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  "updated_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  CONSTRAINT "reservations_reference_unique" UNIQUE ("reference"),
  CONSTRAINT "chk_res_dates" CHECK (
    "reservations"."check_out" > "reservations"."check_in"
  ),
  CONSTRAINT "chk_res_guests" CHECK (
    "reservations"."adults" >= 1
    AND "reservations"."children" >= 0
  ),
  CONSTRAINT "chk_res_money" CHECK (
    "reservations"."total_minor" >= 0
    AND "reservations"."amount_paid_minor" >= 0
    AND "reservations"."amount_refunded_minor" >= 0
    AND "reservations"."deposit_required_minor" >= 0
  ),
  CONSTRAINT "chk_res_email" CHECK (
    "reservations"."guest_email" IS NOT NULL
    OR "reservations"."guest_email_missing" = TRUE
  )
);

CREATE TABLE "enquiries" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "type" "enquiry_type" DEFAULT 'general' NOT NULL,
  "name" VARCHAR(200) NOT NULL,
  "email" VARCHAR(255) NOT NULL,
  "phone" VARCHAR(30),
  "subject" VARCHAR(200),
  "message" TEXT NOT NULL,
  "check_in" date,
  "check_out" date,
  "guests" INTEGER,
  "room_type_interest" VARCHAR(150),
  "status" "enquiry_status" DEFAULT 'new' NOT NULL,
  "source" VARCHAR(50),
  "ip_address" "inet",
  "user_agent" TEXT,
  "is_spam" BOOLEAN DEFAULT FALSE NOT NULL,
  "read_at" TIMESTAMP WITH TIME ZONE,
  "anonymised_at" TIMESTAMP WITH TIME ZONE,
  "converted_reservation_id" UUID,
  "created_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  "updated_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

CREATE TABLE "enquiry_notes" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "enquiry_id" UUID NOT NULL,
  "staff_user_id" UUID,
  "note" TEXT NOT NULL,
  "created_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

CREATE TABLE "enquiry_replies" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "enquiry_id" UUID NOT NULL,
  "staff_user_id" UUID,
  "message" TEXT NOT NULL,
  "sent_via" VARCHAR(20) DEFAULT 'email',
  "created_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

CREATE TABLE "facilities" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "name" VARCHAR(150) NOT NULL,
  "slug" VARCHAR(150) NOT NULL,
  "description" TEXT,
  "icon" VARCHAR(50),
  "image_url" TEXT,
  "image_alt" VARCHAR(255),
  "storage_key" VARCHAR(255),
  "is_active" BOOLEAN DEFAULT TRUE NOT NULL,
  "sort_order" INTEGER DEFAULT 0 NOT NULL,
  "created_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  "updated_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  CONSTRAINT "facilities_slug_unique" UNIQUE ("slug")
);

CREATE TABLE "faqs" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "question" VARCHAR(255) NOT NULL,
  "answer" TEXT NOT NULL,
  "category" VARCHAR(50),
  "is_active" BOOLEAN DEFAULT TRUE NOT NULL,
  "sort_order" INTEGER DEFAULT 0 NOT NULL,
  "created_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  "updated_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

CREATE TABLE "gallery_images" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "category" "gallery_category" DEFAULT 'other' NOT NULL,
  "title" VARCHAR(150),
  "alt_text" VARCHAR(255) NOT NULL,
  "image_url" TEXT NOT NULL,
  "storage_key" VARCHAR(255),
  "caption" TEXT,
  "is_active" BOOLEAN DEFAULT TRUE NOT NULL,
  "sort_order" INTEGER DEFAULT 0 NOT NULL,
  "created_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  "updated_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

CREATE TABLE "nearby_attractions" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "name" VARCHAR(150) NOT NULL,
  "distance" VARCHAR(50),
  "description" TEXT,
  "image_url" TEXT,
  "image_alt" VARCHAR(255),
  "storage_key" VARCHAR(255),
  "sort_order" INTEGER DEFAULT 0 NOT NULL,
  "is_active" BOOLEAN DEFAULT TRUE NOT NULL,
  "created_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  "updated_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

CREATE TABLE "site_page_revisions" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "page_id" UUID NOT NULL,
  "content" JSONB NOT NULL,
  "edited_by" UUID,
  "note" VARCHAR(255),
  "created_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

CREATE TABLE "site_pages" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "slug" VARCHAR(150) NOT NULL,
  "title" VARCHAR(200) NOT NULL,
  "template" VARCHAR(50) DEFAULT 'default',
  "status" VARCHAR(20) DEFAULT 'draft' NOT NULL,
  "meta_title" VARCHAR(160),
  "meta_description" VARCHAR(320),
  "og_image_url" TEXT,
  "published_at" TIMESTAMP WITH TIME ZONE,
  "created_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  "updated_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  CONSTRAINT "site_pages_slug_unique" UNIQUE ("slug")
);

CREATE TABLE "team_members" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "name" VARCHAR(150) NOT NULL,
  "role" VARCHAR(100),
  "bio" TEXT,
  "image_url" TEXT,
  "image_alt" VARCHAR(255),
  "storage_key" VARCHAR(255),
  "email" VARCHAR(255),
  "phone" VARCHAR(30),
  "is_active" BOOLEAN DEFAULT TRUE NOT NULL,
  "sort_order" INTEGER DEFAULT 0 NOT NULL,
  "created_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  "updated_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

CREATE TABLE "testimonials" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "guest_name" VARCHAR(150) NOT NULL,
  "location" VARCHAR(100),
  "quote" TEXT NOT NULL,
  "rating" INTEGER,
  "stay_type" VARCHAR(50),
  "is_featured" BOOLEAN DEFAULT FALSE NOT NULL,
  "is_active" BOOLEAN DEFAULT TRUE NOT NULL,
  "sort_order" INTEGER DEFAULT 0 NOT NULL,
  "image_url" TEXT,
  "image_alt" VARCHAR(255),
  "storage_key" VARCHAR(255),
  "created_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  "updated_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

CREATE TABLE "notification_logs" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "reservation_id" UUID,
  "template_key" VARCHAR(100),
  "channel" "notification_channel" NOT NULL,
  "recipient" VARCHAR(255) NOT NULL,
  "subject" VARCHAR(255),
  "body" TEXT,
  "status" "notification_status" DEFAULT 'queued' NOT NULL,
  "attempts" INTEGER DEFAULT 0 NOT NULL,
  "last_attempt_at" TIMESTAMP WITH TIME ZONE,
  "sent_at" TIMESTAMP WITH TIME ZONE,
  "error" TEXT,
  "provider_response" JSONB,
  "dedupe_key" VARCHAR(100),
  "created_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

CREATE TABLE "notification_recipients" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "template_key" VARCHAR(100) NOT NULL,
  "recipient_type" VARCHAR(20) NOT NULL,
  "email" VARCHAR(255),
  "phone" VARCHAR(30),
  "is_active" BOOLEAN DEFAULT TRUE NOT NULL,
  "created_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  "updated_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

CREATE TABLE "notification_templates" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "key" VARCHAR(100) NOT NULL,
  "name" VARCHAR(150) NOT NULL,
  "channel" "notification_channel" NOT NULL,
  "subject" VARCHAR(255),
  "body" TEXT NOT NULL,
  "variables" JSONB,
  "is_active" BOOLEAN DEFAULT TRUE NOT NULL,
  "updated_by" UUID,
  "created_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  "updated_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  CONSTRAINT "notification_templates_key_unique" UNIQUE ("key")
);

CREATE TABLE "audit_logs" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "actor_id" UUID,
  "actor_role" "staff_role",
  "entity" VARCHAR(50) NOT NULL,
  "entity_id" VARCHAR(64) NOT NULL,
  "action" VARCHAR(30) NOT NULL,
  "reason" TEXT,
  "changes" JSONB,
  "ip_address" "inet",
  "user_agent" TEXT,
  "created_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

CREATE TABLE "seed_records" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "table_name" VARCHAR(64) NOT NULL,
  "row_id" VARCHAR(64) NOT NULL,
  "seed_name" VARCHAR(50) NOT NULL,
  "created_at" TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

ALTER TABLE "password_reset_tokens"
ADD CONSTRAINT "password_reset_tokens_staff_user_id_staff_users_id_fk" FOREIGN KEY ("staff_user_id") REFERENCES "public"."staff_users" ("id") ON DELETE CASCADE ON UPDATE NO ACTION;

ALTER TABLE "staff_recovery_codes"
ADD CONSTRAINT "staff_recovery_codes_staff_user_id_staff_users_id_fk" FOREIGN KEY ("staff_user_id") REFERENCES "public"."staff_users" ("id") ON DELETE CASCADE ON UPDATE NO ACTION;

ALTER TABLE "staff_sessions"
ADD CONSTRAINT "staff_sessions_staff_user_id_staff_users_id_fk" FOREIGN KEY ("staff_user_id") REFERENCES "public"."staff_users" ("id") ON DELETE CASCADE ON UPDATE NO ACTION;

ALTER TABLE "rate_rules"
ADD CONSTRAINT "rate_rules_room_type_id_room_types_id_fk" FOREIGN KEY ("room_type_id") REFERENCES "public"."room_types" ("id") ON DELETE CASCADE ON UPDATE NO ACTION;

ALTER TABLE "room_blocks"
ADD CONSTRAINT "room_blocks_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms" ("id") ON DELETE CASCADE ON UPDATE NO ACTION;

ALTER TABLE "room_type_amenities"
ADD CONSTRAINT "room_type_amenities_room_type_id_room_types_id_fk" FOREIGN KEY ("room_type_id") REFERENCES "public"."room_types" ("id") ON DELETE CASCADE ON UPDATE NO ACTION;

ALTER TABLE "room_type_amenities"
ADD CONSTRAINT "room_type_amenities_amenity_id_amenities_id_fk" FOREIGN KEY ("amenity_id") REFERENCES "public"."amenities" ("id") ON DELETE CASCADE ON UPDATE NO ACTION;

ALTER TABLE "rooms"
ADD CONSTRAINT "rooms_room_type_id_room_types_id_fk" FOREIGN KEY ("room_type_id") REFERENCES "public"."room_types" ("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE "idempotency_keys"
ADD CONSTRAINT "idempotency_keys_reservation_id_reservations_id_fk" FOREIGN KEY ("reservation_id") REFERENCES "public"."reservations" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

ALTER TABLE "payments"
ADD CONSTRAINT "payments_reservation_id_reservations_id_fk" FOREIGN KEY ("reservation_id") REFERENCES "public"."reservations" ("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE "payments"
ADD CONSTRAINT "payments_reconciled_by_staff_users_id_fk" FOREIGN KEY ("reconciled_by") REFERENCES "public"."staff_users" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

ALTER TABLE "reservation_extras"
ADD CONSTRAINT "reservation_extras_reservation_id_reservations_id_fk" FOREIGN KEY ("reservation_id") REFERENCES "public"."reservations" ("id") ON DELETE CASCADE ON UPDATE NO ACTION;

ALTER TABLE "reservation_extras"
ADD CONSTRAINT "reservation_extras_extra_id_extras_id_fk" FOREIGN KEY ("extra_id") REFERENCES "public"."extras" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

ALTER TABLE "reservation_nights"
ADD CONSTRAINT "reservation_nights_reservation_id_reservations_id_fk" FOREIGN KEY ("reservation_id") REFERENCES "public"."reservations" ("id") ON DELETE CASCADE ON UPDATE NO ACTION;

ALTER TABLE "reservation_status_history"
ADD CONSTRAINT "reservation_status_history_reservation_id_reservations_id_fk" FOREIGN KEY ("reservation_id") REFERENCES "public"."reservations" ("id") ON DELETE CASCADE ON UPDATE NO ACTION;

ALTER TABLE "reservation_status_history"
ADD CONSTRAINT "reservation_status_history_changed_by_staff_users_id_fk" FOREIGN KEY ("changed_by") REFERENCES "public"."staff_users" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

ALTER TABLE "reservations"
ADD CONSTRAINT "reservations_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms" ("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE "reservations"
ADD CONSTRAINT "reservations_room_type_id_room_types_id_fk" FOREIGN KEY ("room_type_id") REFERENCES "public"."room_types" ("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE "reservations"
ADD CONSTRAINT "reservations_confirmed_by_staff_users_id_fk" FOREIGN KEY ("confirmed_by") REFERENCES "public"."staff_users" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

ALTER TABLE "enquiry_notes"
ADD CONSTRAINT "enquiry_notes_enquiry_id_enquiries_id_fk" FOREIGN KEY ("enquiry_id") REFERENCES "public"."enquiries" ("id") ON DELETE CASCADE ON UPDATE NO ACTION;

ALTER TABLE "enquiry_notes"
ADD CONSTRAINT "enquiry_notes_staff_user_id_staff_users_id_fk" FOREIGN KEY ("staff_user_id") REFERENCES "public"."staff_users" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

ALTER TABLE "enquiry_replies"
ADD CONSTRAINT "enquiry_replies_enquiry_id_enquiries_id_fk" FOREIGN KEY ("enquiry_id") REFERENCES "public"."enquiries" ("id") ON DELETE CASCADE ON UPDATE NO ACTION;

ALTER TABLE "enquiry_replies"
ADD CONSTRAINT "enquiry_replies_staff_user_id_staff_users_id_fk" FOREIGN KEY ("staff_user_id") REFERENCES "public"."staff_users" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

ALTER TABLE "site_page_revisions"
ADD CONSTRAINT "site_page_revisions_page_id_site_pages_id_fk" FOREIGN KEY ("page_id") REFERENCES "public"."site_pages" ("id") ON DELETE CASCADE ON UPDATE NO ACTION;

ALTER TABLE "site_page_revisions"
ADD CONSTRAINT "site_page_revisions_edited_by_staff_users_id_fk" FOREIGN KEY ("edited_by") REFERENCES "public"."staff_users" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

ALTER TABLE "notification_logs"
ADD CONSTRAINT "notification_logs_reservation_id_reservations_id_fk" FOREIGN KEY ("reservation_id") REFERENCES "public"."reservations" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

ALTER TABLE "notification_templates"
ADD CONSTRAINT "notification_templates_updated_by_staff_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."staff_users" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

ALTER TABLE "audit_logs"
ADD CONSTRAINT "audit_logs_actor_id_staff_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."staff_users" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

CREATE INDEX "idx_prt_user" ON "password_reset_tokens" USING btree ("staff_user_id");

CREATE INDEX "idx_prt_token" ON "password_reset_tokens" USING btree ("token_hash");

CREATE INDEX "idx_prt_expires" ON "password_reset_tokens" USING btree ("expires_at");

CREATE INDEX "idx_staff_sessions_user" ON "staff_sessions" USING btree ("staff_user_id");

CREATE INDEX "idx_staff_sessions_expires" ON "staff_sessions" USING btree ("expires_at");

CREATE INDEX "idx_staff_sessions_token" ON "staff_sessions" USING btree ("session_token_hash");

CREATE INDEX "idx_staff_email" ON "staff_users" USING btree ("email");

CREATE INDEX "idx_staff_role" ON "staff_users" USING btree ("role");

CREATE INDEX "idx_staff_active" ON "staff_users" USING btree ("is_active");

CREATE INDEX "idx_rr_room_type" ON "rate_rules" USING btree ("room_type_id");

CREATE INDEX "idx_rr_dates" ON "rate_rules" USING btree ("start_date", "end_date");

CREATE INDEX "idx_rr_active" ON "rate_rules" USING btree ("is_active");

CREATE INDEX "idx_rb_room" ON "room_blocks" USING btree ("room_id");

CREATE INDEX "idx_rb_dates" ON "room_blocks" USING btree ("start_date", "end_date");

CREATE INDEX "idx_rta_room_type" ON "room_type_amenities" USING btree ("room_type_id");

CREATE INDEX "idx_rt_slug" ON "room_types" USING btree ("slug");

CREATE INDEX "idx_rt_active" ON "room_types" USING btree ("is_active");

CREATE INDEX "idx_rooms_type" ON "rooms" USING btree ("room_type_id");

CREATE INDEX "idx_rooms_status" ON "rooms" USING btree ("status");

CREATE INDEX "idx_ik_key" ON "idempotency_keys" USING btree ("key");

CREATE INDEX "idx_ik_expires" ON "idempotency_keys" USING btree ("expires_at");

CREATE INDEX "idx_pwe_provider_event" ON "payment_webhook_events" USING btree ("provider", "event_id");

CREATE INDEX "idx_pwe_processed" ON "payment_webhook_events" USING btree ("processed");

CREATE INDEX "idx_pay_res" ON "payments" USING btree ("reservation_id");

CREATE INDEX "idx_pay_ref" ON "payments" USING btree ("reference");

CREATE INDEX "idx_pay_status" ON "payments" USING btree ("status");

CREATE INDEX "idx_pay_provider" ON "payments" USING btree ("provider");

CREATE INDEX "idx_pay_created" ON "payments" USING btree ("created_at");

CREATE INDEX "idx_rn_res" ON "reservation_nights" USING btree ("reservation_id");

CREATE INDEX "idx_rsh_res" ON "reservation_status_history" USING btree ("reservation_id");

CREATE INDEX "idx_rsh_created" ON "reservation_status_history" USING btree ("created_at");

CREATE INDEX "idx_res_ref" ON "reservations" USING btree ("reference");

CREATE INDEX "idx_res_room" ON "reservations" USING btree ("room_id");

CREATE INDEX "idx_res_room_type" ON "reservations" USING btree ("room_type_id");

CREATE INDEX "idx_res_status" ON "reservations" USING btree ("status");

CREATE INDEX "idx_res_dates" ON "reservations" USING btree ("check_in", "check_out");

CREATE INDEX "idx_res_guest_email" ON "reservations" USING btree ("guest_email");

CREATE INDEX "idx_res_hold" ON "reservations" USING btree ("hold_expires_at");

CREATE INDEX "idx_res_created" ON "reservations" USING btree ("created_at");

CREATE INDEX "idx_enq_status" ON "enquiries" USING btree ("status");

CREATE INDEX "idx_enq_type" ON "enquiries" USING btree ("type");

CREATE INDEX "idx_enq_email" ON "enquiries" USING btree ("email");

CREATE INDEX "idx_enq_created" ON "enquiries" USING btree ("created_at");

CREATE INDEX "idx_enq_spam" ON "enquiries" USING btree ("is_spam");

CREATE INDEX "idx_gi_category" ON "gallery_images" USING btree ("category");

CREATE INDEX "idx_nl_res" ON "notification_logs" USING btree ("reservation_id");

CREATE INDEX "idx_nl_status" ON "notification_logs" USING btree ("status");

CREATE INDEX "idx_nl_channel" ON "notification_logs" USING btree ("channel");

CREATE INDEX "idx_nl_created" ON "notification_logs" USING btree ("created_at");

CREATE INDEX "idx_nl_dedupe" ON "notification_logs" USING btree ("dedupe_key");

CREATE INDEX "idx_audit_entity" ON "audit_logs" USING btree ("entity", "entity_id");

CREATE INDEX "idx_audit_actor" ON "audit_logs" USING btree ("actor_id");

CREATE INDEX "idx_audit_created" ON "audit_logs" USING btree ("created_at");

CREATE INDEX "idx_audit_action" ON "audit_logs" USING btree ("action");

CREATE INDEX "idx_sr_table_row" ON "seed_records" USING btree ("table_name", "row_id");
