CREATE TABLE "public_image_cleanup" (
  "url" text PRIMARY KEY NOT NULL,
  "legacy_attachment" boolean DEFAULT false NOT NULL,
  "version_id" text,
  "available_at" timestamp with time zone DEFAULT now()
);

CREATE FUNCTION queue_detached_public_images () RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  column_name text;
  old_image_text text;
  new_image_text text;
BEGIN
  FOREACH column_name IN ARRAY TG_ARGV LOOP
    old_image_text := to_jsonb(OLD) ->> column_name;
    new_image_text := CASE WHEN TG_OP = 'UPDATE' THEN to_jsonb(NEW) ->> column_name END;
    IF old_image_text IS NULL OR old_image_text IS NOT DISTINCT FROM new_image_text THEN
      CONTINUE;
    END IF;

    INSERT INTO public_image_cleanup (url, legacy_attachment)
    SELECT DISTINCT match[1], TG_TABLE_NAME IN ('facilities', 'nearby_attractions', 'team_members', 'testimonials')
    FROM regexp_matches(
      old_image_text,
      $pattern$((?:https?://[^[:space:]"<>]+|/uploads)/(?:brand|gallery|rooms)/[a-zA-Z0-9_-]+\.(?:webp|png))$pattern$,
      'g'
    ) AS match
    WHERE strpos(coalesce(new_image_text, ''), match[1]) = 0
    ON CONFLICT (url) DO UPDATE
      SET legacy_attachment = public_image_cleanup.legacy_attachment OR excluded.legacy_attachment,
          available_at = now();
  END LOOP;

  RETURN NULL;
END;
$$;

CREATE TRIGGER queue_detached_page_images
AFTER UPDATE OR DELETE ON site_pages FOR EACH ROW
EXECUTE FUNCTION queue_detached_public_images ('hero_image_url', 'og_image_url', 'content');

CREATE TRIGGER queue_detached_brand_images
AFTER UPDATE OR DELETE ON hotel_settings FOR EACH ROW
EXECUTE FUNCTION queue_detached_public_images (
  'logo_url',
  'favicon_url',
  'hero_image_url',
  'default_og_image_url',
  'site_config'
);

CREATE TRIGGER queue_detached_gallery_images
AFTER UPDATE OR DELETE ON gallery_images FOR EACH ROW
EXECUTE FUNCTION queue_detached_public_images ('image_url', 'thumbnail_url');

CREATE TRIGGER queue_detached_room_cover
AFTER UPDATE OR DELETE ON room_types FOR EACH ROW
EXECUTE FUNCTION queue_detached_public_images ('cover_image_url');

CREATE TRIGGER queue_detached_facility_image
AFTER UPDATE OR DELETE ON facilities FOR EACH ROW
EXECUTE FUNCTION queue_detached_public_images ('image_url');

CREATE TRIGGER queue_detached_attraction_image
AFTER UPDATE OR DELETE ON nearby_attractions FOR EACH ROW
EXECUTE FUNCTION queue_detached_public_images ('image_url');

CREATE TRIGGER queue_detached_team_image
AFTER UPDATE OR DELETE ON team_members FOR EACH ROW
EXECUTE FUNCTION queue_detached_public_images ('image_url');

CREATE TRIGGER queue_detached_testimonial_image
AFTER UPDATE OR DELETE ON testimonials FOR EACH ROW
EXECUTE FUNCTION queue_detached_public_images ('image_url');
