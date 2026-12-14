'use client';

import { PageImageField } from '@/components/admin/content/PageImageField';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import {
  HOME_COPY,
  HOME_SECTION_LABELS,
  type HomeSection,
} from '@/constants/home';
import { useSite } from '@/providers/site.provider';
import type { HomeStructuredContent } from '@/schemas/content-admin.schema';

type TextField = {
  key: Exclude<
    keyof HomeStructuredContent,
    'hiddenSections' | 'showBody' | 'whyChooseUs' | 'hideHeroImage'
  >;
  label: string;
  fallback: string;
  max: number;
  multiline?: boolean;
  useFallbackWhenBlank?: boolean;
};

export function HomePageFields({
  content,
  update,
  uploadImage,
  fieldError,
}: {
  content: HomeStructuredContent;
  update: (fields: Partial<HomeStructuredContent>) => void;
  uploadImage: (file: File, onUploaded: (url: string) => void) => void;
  fieldError: (key: keyof HomeStructuredContent) => string | undefined;
}) {
  const site = useSite();
  const fields: { label: string; items: TextField[] }[] = [
    {
      label: 'Hero',
      items: [
        {
          key: 'heroHeading',
          label: 'Heading',
          fallback: site.hero.headline,
          max: 200,
          useFallbackWhenBlank: true,
        },
        {
          key: 'heroText',
          label: 'Description',
          fallback: site.hero.subheadline,
          max: 500,
          multiline: true,
        },
        {
          key: 'heroBookLabel',
          label: 'Booking button',
          fallback: HOME_COPY.heroBookLabel,
          max: 50,
          useFallbackWhenBlank: true,
        },
        {
          key: 'heroChatLabel',
          label: 'WhatsApp button',
          fallback: HOME_COPY.heroChatLabel,
          max: 50,
          useFallbackWhenBlank: true,
        },
        {
          key: 'heroVideoUrl',
          label: 'Video URL',
          fallback: site.hero.video?.src ?? '',
          max: 2048,
        },
      ],
    },
    {
      label: 'Introduction',
      items: [
        {
          key: 'introHeading',
          label: 'Heading',
          fallback: site.intro.heading,
          max: 200,
        },
        {
          key: 'introText',
          label: 'Description',
          fallback: site.intro.body.join('\n\n'),
          max: 1000,
          multiline: true,
        },
        {
          key: 'introLinkLabel',
          label: 'About page link',
          fallback: HOME_COPY.introLinkLabel,
          max: 50,
          useFallbackWhenBlank: true,
        },
      ],
    },
    {
      label: 'Room listings',
      items: [
        {
          key: 'roomsHeading',
          label: 'Heading',
          fallback: HOME_COPY.roomsHeading,
          max: 200,
          useFallbackWhenBlank: true,
        },
        {
          key: 'roomsIntro',
          label: 'Description',
          fallback: HOME_COPY.roomsIntro,
          max: 300,
        },
        {
          key: 'roomsLinkLabel',
          label: 'Rooms page link',
          fallback: HOME_COPY.roomsLinkLabel,
          max: 50,
          useFallbackWhenBlank: true,
        },
      ],
    },
    {
      label: 'Amenities, gallery, reviews, and location',
      items: [
        {
          key: 'amenitiesHeading',
          label: 'Amenities heading',
          fallback: HOME_COPY.amenitiesHeading,
          max: 200,
          useFallbackWhenBlank: true,
        },
        {
          key: 'amenitiesLinkLabel',
          label: 'Amenities page link',
          fallback: HOME_COPY.amenitiesLinkLabel,
          max: 50,
          useFallbackWhenBlank: true,
        },
        {
          key: 'galleryHeading',
          label: 'Gallery heading',
          fallback: HOME_COPY.galleryHeading,
          max: 200,
          useFallbackWhenBlank: true,
        },
        {
          key: 'galleryLinkLabel',
          label: 'Gallery page link',
          fallback: HOME_COPY.galleryLinkLabel,
          max: 50,
          useFallbackWhenBlank: true,
        },
        {
          key: 'reviewsHeading',
          label: 'Guest reviews heading',
          fallback: HOME_COPY.reviewsHeading,
          max: 200,
          useFallbackWhenBlank: true,
        },
        {
          key: 'locationHeading',
          label: 'Location heading',
          fallback: HOME_COPY.locationHeading,
          max: 200,
          useFallbackWhenBlank: true,
        },
      ],
    },
    {
      label: 'Booking call to action',
      items: [
        {
          key: 'ctaHeading',
          label: 'Heading',
          fallback: site.cta.heading,
          max: 200,
        },
        {
          key: 'ctaText',
          label: 'Description',
          fallback: site.cta.text,
          max: 300,
          multiline: true,
        },
        {
          key: 'ctaButtonLabel',
          label: 'Booking button',
          fallback: site.cta.buttonLabel || HOME_COPY.heroBookLabel,
          max: 50,
        },
        {
          key: 'ctaChatLabel',
          label: 'WhatsApp button',
          fallback: HOME_COPY.ctaChatLabel,
          max: 50,
          useFallbackWhenBlank: true,
        },
      ],
    },
  ];
  const hidden = content.hiddenSections ?? [];

  return (
    <Card className="space-y-6 rounded-card border-line bg-card p-5 shadow-xs">
      <fieldset className="space-y-3">
        <legend className="text-small font-semibold">Visible sections</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {(Object.keys(HOME_SECTION_LABELS) as HomeSection[]).map(
            (section) => (
              <div key={section} className="flex items-center gap-2">
                <Switch
                  id={`home-show-${section}`}
                  checked={!hidden.includes(section)}
                  onCheckedChange={(checked) =>
                    update({
                      hiddenSections: checked
                        ? hidden.filter((item) => item !== section)
                        : [...hidden, section],
                    })
                  }
                />
                <Label htmlFor={`home-show-${section}`}>
                  {HOME_SECTION_LABELS[section]}
                </Label>
              </div>
            ),
          )}
          <div className="flex items-center gap-2">
            <Switch
              id="home-show-body"
              checked={content.showBody ?? false}
              onCheckedChange={(showBody) => update({ showBody })}
            />
            <Label htmlFor="home-show-body">Custom body content</Label>
          </div>
        </div>
      </fieldset>

      {fields.map(({ label, items }) => (
        <fieldset key={label} className="space-y-3">
          <legend className="text-small font-semibold">{label}</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {items.map(
              ({
                key,
                label,
                fallback,
                max,
                multiline,
                useFallbackWhenBlank,
              }) => {
                const id = `home-${key}`;
                const Field = multiline ? Textarea : Input;
                const error = fieldError(key);

                return (
                  <div className="space-y-1" key={key}>
                    <Label htmlFor={id}>{label}</Label>
                    <Field
                      id={id}
                      maxLength={max}
                      value={
                        content[key] ?? (useFallbackWhenBlank ? '' : fallback)
                      }
                      placeholder={useFallbackWhenBlank ? fallback : undefined}
                      aria-invalid={Boolean(error)}
                      aria-describedby={error ? `${id}-error` : undefined}
                      onChange={(event) => {
                        const value = event.target.value;
                        update({
                          [key]:
                            useFallbackWhenBlank && !value ? undefined : value,
                        });
                      }}
                    />
                    {error && (
                      <p
                        id={`${id}-error`}
                        role="alert"
                        className="text-caption text-destructive"
                      >
                        {error}
                      </p>
                    )}
                  </div>
                );
              },
            )}
          </div>
        </fieldset>
      ))}
      <div className="space-y-2">
        <PageImageField
          id="home-intro-image"
          label="Introduction image"
          url={content.introImageUrl ?? site.intro.image.src}
          error={fieldError('introImageUrl')}
          onChange={(url) =>
            update({
              introImageUrl: url,
              ...(url ? {} : { introImageAlt: '' }),
            })
          }
          onUpload={(file) =>
            uploadImage(file, (url) => update({ introImageUrl: url }))
          }
        />
        <Label htmlFor="home-intro-image-alt">
          Introduction image alt text
        </Label>
        <Input
          id="home-intro-image-alt"
          maxLength={255}
          value={content.introImageAlt ?? site.intro.image.alt}
          onChange={(event) =>
            update({
              introImageUrl: content.introImageUrl ?? site.intro.image.src,
              introImageAlt: event.target.value,
            })
          }
        />
      </div>
    </Card>
  );
}
