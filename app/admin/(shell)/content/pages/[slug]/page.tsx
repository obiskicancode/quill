'use client';

import Link from 'next/link';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  AlertTriangle,
  ArrowLeft,
  ExternalLink,
  History,
  Search,
  Sparkles,
} from 'lucide-react';
import { use, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import type { z } from 'zod';

import { ServiceError } from '@/app/api/services/base.service';
import { MarkdownEditor } from '@/components/admin/content/MarkdownEditor';
import { PageImageField } from '@/components/admin/content/PageImageField';
import { RevisionDrawer } from '@/components/admin/content/RevisionDrawer';
import { SaveBar } from '@/components/admin/settings/SaveBar';
import { Button, ButtonLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { POLICY_SLUGS, sitePagePublicPath } from '@/constants/content';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import {
  useRestorePageRevision,
  useSaveSitePage,
  useSitePage,
} from '@/hooks/services/admin/use-content';
import { useUploadBrandAsset } from '@/hooks/services/admin/use-settings';
import { formatGuestTime } from '@/lib/format';
import { useSite } from '@/providers/site.provider';
import { PageEditorFormSchema } from '@/schemas/content-admin.schema';
import type { SitePageDetail } from '@/types/content-admin.types';

const STARTER_LEGAL_TEMPLATES: Record<string, string> = {
  terms: `## 1. Booking & Reservation Policy
All reservations made through this website or directly with Quill Apartments are subject to availability and confirmation. A valid government-issued photo ID is required upon check-in.

## 2. Rates & Taxes
Room rates are quoted in Nigerian Naira (₦). Rates include Value Added Tax (VAT) and applicable service charges as specified during checkout.

## 3. Check-In & Departure
Standard check-in begins at 2:00 PM and check-out is by 11:00 AM. Early check-in or late check-out is subject to room availability and may incur supplemental charges.

## 4. Damages & Guest Conduct
Guests are expected to treat the premises, furnishings, and fellow residents with care and respect. Any intentional damage or loss will be charged to the guest's folio.`,

  privacy: `## 1. Overview & Regulatory Compliance
Quill Apartments is committed to safeguarding the privacy of our guests and website visitors in strict compliance with the **Nigeria Data Protection Act (NDPA 2023)**.

## 2. Personal Information We Collect
We collect information necessary to process your reservations and ensure your safety:
- Full contact name, email address, and phone number
- Booking arrival dates, departure dates, and special stay requests
- Payment verification records (we never store raw debit/credit card CVV or PIN numbers)
- Government identification presented at the reception desk

## 3. How We Use Your Data
Your personal data is used solely for reservation fulfillment, front desk check-in verification, and critical service notifications. We do not sell or lease guest data to third parties.

## 4. Guest Rights & Inquiries
Under the NDPA, you have the right to request access to, correction of, or deletion of your personal data. Contact our Data Protection Officer at privacy@quillapartments.com.`,

  'cancellation-policy': `## 1. Standard Cancellation Windows
We understand that travel plans change. Cancellations received within our designated free-cancellation window receive a full refund.

## 2. Refund Processing & Deductions
- Cancellations made prior to the free deadline: 100% refund.
- Late cancellations made after the window: Subject to the retention percentage defined in hotel booking terms.
- Refunds are processed to the original payment method within 5 to 10 banking business days.

## 3. No-Show Policy
Guests who do not arrive on their scheduled check-in date without prior written notice will be recorded as a No-Show, and the reservation deposit will be retained.`,

  'house-rules': `## 1. Arrival & Check-In
Please present a valid photo ID (National ID, International Passport, Driver's License, or Voter's Card) at the reception desk upon check-in.

## 2. Quiet Hours & Residential Calm
To ensure restful sleep for all guests, quiet hours are observed nightly between 10:00 PM and 7:00 AM. Loud music or disruptive gatherings in guest corridors are prohibited.

## 3. Smoking & Fire Safety
Smoking is strictly prohibited inside all guest bedrooms, suites, and indoor corridors. Designated outdoor smoking areas are available on the terrace.

## 4. Visitors & Key Access
Registered guests may receive visitors in the lobby and dining lounge. Overnight visitors must be registered with the front desk for security compliance.`,
};

function PageEditor({
  slug,
  initialPage,
}: {
  slug: string;
  initialPage: SitePageDetail;
}) {
  const saveSitePageMutation = useSaveSitePage();
  const restorePageRevisionMutation = useRestorePageRevision();
  const uploadImage = useUploadBrandAsset();

  const site = useSite();

  const form = useForm<
    z.input<typeof PageEditorFormSchema>,
    unknown,
    z.output<typeof PageEditorFormSchema>
  >({
    resolver: zodResolver(PageEditorFormSchema),
    defaultValues: {
      title: initialPage.title,
      status: initialPage.status,
      metaTitle: initialPage.metaTitle || '',
      metaDescription: initialPage.metaDescription || '',
      ogImageUrl: initialPage.ogImageUrl || '',
      intro: initialPage.intro || '',
      heroImageUrl: initialPage.heroImageUrl || '',
      heroImageAlt: initialPage.heroImageAlt || '',
      bodyMarkdown: initialPage.bodyMarkdown || '',
      structured: initialPage.structuredContent,
    },
  });

  const page = initialPage;
  const [initialVersion, setInitialVersion] = useState<string | null>(
    initialPage.updatedAt,
  );

  const isSaving =
    form.formState.isSubmitting || saveSitePageMutation.isPending;
  const heroImageUrl =
    useWatch({ control: form.control, name: 'heroImageUrl' }) ?? '';
  const busy = isSaving || uploadImage.isPending;
  const { isDirty } = form.formState;
  const [staleError, setStaleError] = useState<string | null>(null);

  const title = useWatch({ control: form.control, name: 'title' }) ?? '';
  function setTitle(value: z.input<typeof PageEditorFormSchema>['title']) {
    form.setValue('title', value, { shouldDirty: true });
  }
  const status = useWatch({ control: form.control, name: 'status' }) ?? 'draft';
  function setStatus(value: z.input<typeof PageEditorFormSchema>['status']) {
    form.setValue('status', value, { shouldDirty: true });
  }
  const metaTitle =
    useWatch({ control: form.control, name: 'metaTitle' }) ?? '';
  function setMetaTitle(
    value: z.input<typeof PageEditorFormSchema>['metaTitle'],
  ) {
    form.setValue('metaTitle', value, { shouldDirty: true });
  }
  const metaDescription =
    useWatch({ control: form.control, name: 'metaDescription' }) ?? '';
  function setMetaDescription(
    value: z.input<typeof PageEditorFormSchema>['metaDescription'],
  ) {
    form.setValue('metaDescription', value, { shouldDirty: true });
  }
  const ogImageUrl =
    useWatch({ control: form.control, name: 'ogImageUrl' }) ?? '';
  async function uploadPageImage(
    file: File,
    onUploaded: (url: string) => void,
  ) {
    const data = new FormData();
    data.append('file', file);
    try {
      const response = await uploadImage.mutateAsync([data, 'page']);
      onUploaded(response.data.url);
      toast.add({
        title: 'Image uploaded. Save to apply it.',
        type: 'success',
      });
    } catch (error) {
      toast.add({
        title: ERROR_MESSAGES.FAILED_TO_UPLOAD_IMAGE,
        description: error instanceof Error ? error.message : undefined,
        type: 'error',
      });
    }
  }
  const bodyMarkdown =
    useWatch({ control: form.control, name: 'bodyMarkdown' }) ?? '';
  function setBodyMarkdown(
    value: z.input<typeof PageEditorFormSchema>['bodyMarkdown'],
  ) {
    form.setValue('bodyMarkdown', value, { shouldDirty: true });
  }
  const structured =
    useWatch({ control: form.control, name: 'structured' }) ?? {};
  function setStructured(
    next:
      | z.input<typeof PageEditorFormSchema>['structured']
      | ((
          previous: z.input<typeof PageEditorFormSchema>['structured'],
        ) => z.input<typeof PageEditorFormSchema>['structured']),
  ) {
    form.setValue(
      'structured',
      typeof next === 'function' ? next(form.getValues('structured')) : next,
      { shouldDirty: true },
    );
  }
  const [savedStatus, setSavedStatus] = useState(initialPage.status);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  async function submitPage(values: z.output<typeof PageEditorFormSchema>) {
    if (
      !initialVersion ||
      saveSitePageMutation.isPending ||
      uploadImage.isPending
    )
      return;
    setStaleError(null);
    const { structured, ...fields } = values;
    const payload = {
      ...fields,
      metaTitle: fields.metaTitle || null,
      metaDescription: fields.metaDescription || null,
      ogImageUrl: fields.ogImageUrl || null,
      structuredContent: structured,
      expectedVersion: initialVersion,
    };
    try {
      const res = await saveSitePageMutation.mutateAsync([slug, payload]);

      const data = res;

      toast.add({
        title: 'Saved',
        description: 'Page updated successfully.',
        type: 'success',
      });

      form.reset(form.getValues());
      setInitialVersion(data.data.updatedAt);
      setSavedStatus(data.data.status);
    } catch (err) {
      if (err instanceof ServiceError && err.status === 409)
        setStaleError(err.message);
      toast.add({
        title: ERROR_MESSAGES.SAVE_FAILED,
        description:
          err instanceof Error ? err.message : ERROR_MESSAGES.ERROR_SAVING_PAGE,
        type: 'error',
      });
    }
  }

  const handleSave = form.handleSubmit(submitPage);

  function handleInsertStarterTemplate() {
    const template = STARTER_LEGAL_TEMPLATES[slug];
    if (!template) return;

    if (bodyMarkdown.trim().length > 0) {
      toast.add({
        title: ERROR_MESSAGES.ACTION_BLOCKED,
        description:
          'Starter template can only be inserted into an empty body to prevent overwriting your text.',
        type: 'warning',
      });
      return;
    }

    setBodyMarkdown(
      template
        .replaceAll('Quill Apartments', site.name)
        .replaceAll(
          'privacy@quillapartments.com',
          site.contact.email || '[hotel contact email]',
        )
        .replaceAll(
          '2:00 PM',
          page?.policyContext?.checkInTime
            ? formatGuestTime(page.policyContext.checkInTime)
            : '2:00 PM',
        )
        .replaceAll(
          '11:00 AM',
          page?.policyContext?.checkOutTime
            ? formatGuestTime(page.policyContext.checkOutTime)
            : '11:00 AM',
        ),
    );
    toast.add({
      title: 'Template inserted',
      description:
        'Starter text inserted into editor. Please review and tailor before publishing.',
      type: 'info',
    });
  }

  if (!page) {
    return (
      <div className="py-20 text-center text-small text-destructive">
        Page &apos;{slug}&apos; not found.
      </div>
    );
  }

  const isLegalPage = POLICY_SLUGS.some((policy) => policy === slug);
  const isHome = slug === 'home';
  const isAbout = slug === 'about';
  const publicPath = sitePagePublicPath(slug);
  const publishLocked = (isHome || isLegalPage) && savedStatus === 'published';
  const showBody = isAbout || isLegalPage;

  return (
    <div className="space-y-6 pb-24">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/content/pages"
            className="flex size-9 items-center justify-center rounded-md border border-line text-muted-foreground transition-colors hover:bg-muted hover:text-ink"
          >
            <ArrowLeft className="size-4" />
          </Link>
          <div>
            <h1 className="font-display text-figure-sm font-bold tracking-tight text-ink">
              Edit Page: {title || slug}
            </h1>
            <p className="font-mono text-caption text-muted-foreground">
              Public URL: {publicPath}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setIsDrawerOpen(true)}
            className="h-9 gap-1.5 px-3 text-caption font-semibold"
          >
            <History className="size-4 text-brand-ink" />
            Revision History
          </Button>

          <ButtonLink href={publicPath} external variant="ghost" size="sm">
            <ExternalLink className="size-3.5" />
            View Public Page
          </ButtonLink>
        </div>
      </div>

      <form id="page-editor-form" noValidate onSubmit={handleSave}>
        <fieldset disabled={busy} className="contents">
          {isLegalPage && (
            <Card className="space-y-3 rounded-card border-line bg-muted/70 p-4">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-brand-ink" />
                <div className="space-y-1">
                  <p className="text-caption font-semibold text-ink">
                    Legal & Regulatory Alignment Notice
                  </p>
                  <p className="text-caption leading-relaxed text-muted-foreground">
                    {slug === 'privacy' &&
                      'The privacy policy must comply with the Nigeria Data Protection Act (NDPA 2023). Ensure your data collection notices reflect actual operations.'}
                    {slug === 'cancellation-policy' &&
                      'Your cancellation text must align with the structured cancellation policy configured in Hotel Settings.'}
                    {slug === 'house-rules' &&
                      'House rules must reflect the clock check-in/out times, smoking rules, and pet policies in Hotel Settings.'}
                    {slug === 'terms' &&
                      'Terms of service define liability, booking conditions, and payment schedules for online guests.'}
                  </p>
                </div>

                {!bodyMarkdown.trim() && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={handleInsertStarterTemplate}
                    className="ml-auto h-8 shrink-0 gap-1 border-primary/30 bg-card text-caption font-semibold text-brand-ink hover:bg-card/80"
                  >
                    <Sparkles className="size-3.5" />
                    Insert Starter Template
                  </Button>
                )}
              </div>

              {page.policyContext && (
                <div className="grid gap-3 rounded-lg border-t border-line/60 bg-card/60 p-3 pt-3 text-caption sm:grid-cols-3">
                  {page.policyContext.cancellationPolicyType && (
                    <div>
                      <span className="text-muted-foreground">
                        Configured Policy:
                      </span>{' '}
                      <strong className="text-ink capitalize">
                        {page.policyContext.cancellationPolicyType.replace(
                          '_',
                          ' ',
                        )}
                      </strong>
                    </div>
                  )}
                  {page.policyContext.freeCancellationHours !== undefined && (
                    <div>
                      <span className="text-muted-foreground">
                        Free Window:
                      </span>{' '}
                      <strong className="text-ink">
                        {page.policyContext.freeCancellationHours
                          ? `${page.policyContext.freeCancellationHours} hours`
                          : 'None'}
                      </strong>
                    </div>
                  )}
                  {page.policyContext.checkInTime && (
                    <div>
                      <span className="text-muted-foreground">
                        Check-in / Check-out:
                      </span>{' '}
                      <strong className="text-ink">
                        {page.policyContext.checkInTime} /{' '}
                        {page.policyContext.checkOutTime}
                      </strong>
                    </div>
                  )}
                </div>
              )}
            </Card>
          )}

          <div className="space-y-6">
            <Card className="space-y-4 rounded-card border-line bg-card p-5 shadow-xs">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="page-title">Page Title *</Label>
                  <>
                    <Input
                      {...form.register('title')}
                      aria-invalid={Boolean(
                        form.getFieldState('title', form.formState).error,
                      )}
                      aria-describedby={
                        form.getFieldState('title', form.formState).error
                          ? 'page-title-validation-error'
                          : undefined
                      }
                      id="page-title"
                      value={title}
                      onChange={(e) => {
                        setTitle(e.target.value);
                      }}
                      required
                      className="mt-1 min-h-10 text-small font-semibold"
                    />
                    {form.getFieldState('title', form.formState).error && (
                      <p
                        id="page-title-validation-error"
                        role="alert"
                        className="text-caption text-destructive"
                      >
                        {
                          form.getFieldState('title', form.formState).error
                            ?.message
                        }
                      </p>
                    )}
                  </>
                </div>

                <div className="flex items-center justify-between rounded-lg border border-line p-3">
                  <div>
                    <p
                      id="page-publish-status"
                      className="text-caption font-semibold text-ink"
                    >
                      Publish Status
                    </p>
                    <p className="text-caption text-muted-foreground">
                      {status === 'published'
                        ? 'Published changes go live immediately.'
                        : isHome
                          ? 'The homepage uses default content until you publish these edits.'
                          : 'Draft content stays private until you publish it.'}
                    </p>
                  </div>
                  <Switch
                    aria-labelledby="page-publish-status"
                    checked={status === 'published'}
                    disabled={publishLocked}
                    onCheckedChange={(checked) => {
                      setStatus(checked ? 'published' : 'draft');
                    }}
                  />
                </div>
              </div>

              {(isHome || isLegalPage) && (
                <p className="text-caption text-muted-foreground italic">
                  Home and core legal pages stay published after their first
                  publication.
                </p>
              )}
            </Card>

            <Card className="space-y-4 rounded-card border-line bg-card p-5 shadow-xs">
              <h2 className="text-small font-semibold">Page appearance</h2>
              {!isHome && (
                <>
                  <Label htmlFor="page-intro">
                    {isLegalPage ? 'Policy summary' : 'Page introduction'}
                  </Label>
                  <Textarea
                    id="page-intro"
                    maxLength={1000}
                    {...form.register('intro')}
                  />
                </>
              )}
              {!isLegalPage && (
                <>
                  <PageImageField
                    id="page-hero-image"
                    label="Hero image"
                    url={heroImageUrl}
                    error={form.formState.errors.heroImageUrl?.message}
                    onChange={(url) => {
                      form.setValue('heroImageUrl', url, { shouldDirty: true });
                      if (!url)
                        form.setValue('heroImageAlt', '', {
                          shouldDirty: true,
                        });
                    }}
                    onUpload={(file) =>
                      void uploadPageImage(file, (url) =>
                        form.setValue('heroImageUrl', url, {
                          shouldDirty: true,
                        }),
                      )
                    }
                  />
                  <Label htmlFor="page-hero-alt">Hero image alt text</Label>
                  <Input
                    id="page-hero-alt"
                    maxLength={255}
                    {...form.register('heroImageAlt')}
                  />
                </>
              )}
            </Card>

            {isHome && (
              <Card className="space-y-4 rounded-card border-line bg-card p-5 shadow-xs">
                <h2 className="text-small font-semibold text-ink">
                  Home Page Structured Sections
                </h2>

                <Label htmlFor="home-video-url">Hero video URL</Label>
                <Input
                  id="home-video-url"
                  value={structured.heroVideoUrl ?? site.hero.video?.src ?? ''}
                  onChange={(event) =>
                    setStructured((previous) => ({
                      ...previous,
                      heroVideoUrl: event.target.value,
                    }))
                  }
                  placeholder="Optional MP4 or WebM URL"
                />
                {form.getFieldState('structured.heroVideoUrl', form.formState)
                  .error && (
                  <p role="alert" className="text-caption text-destructive">
                    {
                      form.getFieldState(
                        'structured.heroVideoUrl',
                        form.formState,
                      ).error?.message
                    }
                  </p>
                )}
                <p className="text-caption text-muted-foreground">
                  Clear the URL to show only the hero image.
                </p>
                <Label htmlFor="home-cta-heading">Call to action heading</Label>
                <Input
                  id="home-cta-heading"
                  maxLength={200}
                  {...form.register('structured.ctaHeading')}
                />
                <PageImageField
                  id="home-intro-image"
                  label="Introduction image"
                  url={structured.introImageUrl ?? site.intro.image.src}
                  error={
                    form.getFieldState(
                      'structured.introImageUrl',
                      form.formState,
                    ).error?.message
                  }
                  onChange={(url) =>
                    setStructured((prev) => ({
                      ...prev,
                      introImageUrl: url,
                      ...(url ? {} : { introImageAlt: '' }),
                    }))
                  }
                  onUpload={(file) =>
                    void uploadPageImage(file, (url) =>
                      setStructured((prev) => ({
                        ...prev,
                        introImageUrl: url,
                      })),
                    )
                  }
                />
                <Label htmlFor="home-intro-image-alt">
                  Introduction image alt text
                </Label>
                <Input
                  id="home-intro-image-alt"
                  maxLength={255}
                  value={structured.introImageAlt ?? site.intro.image.alt}
                  onChange={(event) =>
                    setStructured((prev) => ({
                      ...prev,
                      introImageUrl: prev.introImageUrl ?? site.intro.image.src,
                      introImageAlt: event.target.value,
                    }))
                  }
                />

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="home-intro-heading">
                      Intro Section Heading
                    </Label>
                    <>
                      <Input
                        {...form.register('structured.introHeading')}
                        aria-invalid={Boolean(
                          form.getFieldState(
                            'structured.introHeading',
                            form.formState,
                          ).error,
                        )}
                        aria-describedby={
                          form.getFieldState(
                            'structured.introHeading',
                            form.formState,
                          ).error
                            ? 'home-intro-heading-validation-error'
                            : undefined
                        }
                        id="home-intro-heading"
                        value={structured.introHeading || ''}
                        onChange={(e) => {
                          setStructured((prev) => ({
                            ...prev,
                            introHeading: e.target.value,
                          }));
                        }}
                        placeholder="e.g. Welcome to Quill Apartments"
                        className="mt-1 text-caption"
                      />
                      {form.getFieldState(
                        'structured.introHeading',
                        form.formState,
                      ).error && (
                        <p
                          id="home-intro-heading-validation-error"
                          role="alert"
                          className="text-caption text-destructive"
                        >
                          {
                            form.getFieldState(
                              'structured.introHeading',
                              form.formState,
                            ).error?.message
                          }
                        </p>
                      )}
                    </>
                  </div>

                  <div>
                    <Label htmlFor="home-cta-label">
                      Footer CTA Button Label
                    </Label>
                    <>
                      <Input
                        {...form.register('structured.ctaButtonLabel')}
                        aria-invalid={Boolean(
                          form.getFieldState(
                            'structured.ctaButtonLabel',
                            form.formState,
                          ).error,
                        )}
                        aria-describedby={
                          form.getFieldState(
                            'structured.ctaButtonLabel',
                            form.formState,
                          ).error
                            ? 'home-cta-label-validation-error'
                            : undefined
                        }
                        id="home-cta-label"
                        value={structured.ctaButtonLabel || ''}
                        onChange={(e) => {
                          setStructured((prev) => ({
                            ...prev,
                            ctaButtonLabel: e.target.value,
                          }));
                        }}
                        placeholder="e.g. Check Availability"
                        className="mt-1 text-caption"
                      />
                      {form.getFieldState(
                        'structured.ctaButtonLabel',
                        form.formState,
                      ).error && (
                        <p
                          id="home-cta-label-validation-error"
                          role="alert"
                          className="text-caption text-destructive"
                        >
                          {
                            form.getFieldState(
                              'structured.ctaButtonLabel',
                              form.formState,
                            ).error?.message
                          }
                        </p>
                      )}
                    </>
                  </div>
                </div>

                <div>
                  <Label htmlFor="home-intro-text">Intro Description</Label>
                  <>
                    <Textarea
                      {...form.register('structured.introText')}
                      aria-invalid={Boolean(
                        form.getFieldState(
                          'structured.introText',
                          form.formState,
                        ).error,
                      )}
                      aria-describedby={
                        form.getFieldState(
                          'structured.introText',
                          form.formState,
                        ).error
                          ? 'home-intro-text-validation-error'
                          : undefined
                      }
                      id="home-intro-text"
                      value={structured.introText || ''}
                      onChange={(e) => {
                        setStructured((prev) => ({
                          ...prev,
                          introText: e.target.value,
                        }));
                      }}
                      rows={2}
                      placeholder="Warm welcoming paragraph for first-time visitors..."
                      className="mt-1 w-full rounded-md border border-line bg-card p-2 text-caption"
                    />
                    {form.getFieldState('structured.introText', form.formState)
                      .error && (
                      <p
                        id="home-intro-text-validation-error"
                        role="alert"
                        className="text-caption text-destructive"
                      >
                        {
                          form.getFieldState(
                            'structured.introText',
                            form.formState,
                          ).error?.message
                        }
                      </p>
                    )}
                  </>
                </div>
              </Card>
            )}

            {isAbout && (
              <Card className="space-y-4 rounded-card border-line bg-card p-5 shadow-xs">
                <h2 className="text-small font-semibold text-ink">
                  About Page Values & Expectations
                </h2>
                <p className="text-caption text-muted-foreground">
                  Value cards appear in the &quot;What to expect&quot; section
                  of the About page.
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  {(structured.valueCards ?? []).map((card, index) => {
                    const titleError = form.getFieldState(
                      `structured.valueCards.${index}.title`,
                      form.formState,
                    ).error;
                    const textError = form.getFieldState(
                      `structured.valueCards.${index}.text`,
                      form.formState,
                    ).error;
                    return (
                      <div
                        key={index}
                        className="space-y-2 rounded-lg border border-line bg-muted/50 p-3"
                      >
                        <div className="flex items-center justify-between text-caption font-semibold">
                          <span>Value Card #{index + 1}</span>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            setStructured((previous) => ({
                              ...previous,
                              valueCards: previous.valueCards?.filter(
                                (_, position) => position !== index,
                              ),
                            }))
                          }
                        >
                          Remove value card {index + 1}
                        </Button>
                        <Label htmlFor={`value-card-${index}-title`}>
                          Title
                        </Label>
                        <Input
                          id={`value-card-${index}-title`}
                          aria-invalid={Boolean(titleError)}
                          aria-describedby={
                            titleError
                              ? `value-card-${index}-title-error`
                              : undefined
                          }
                          value={card.title}
                          onChange={(e) => {
                            const updated = [...(structured.valueCards || [])];
                            updated[index] = { ...card, title: e.target.value };
                            setStructured((prev) => ({
                              ...prev,
                              valueCards: updated,
                            }));
                          }}
                          placeholder="Title (e.g. Steady Power)"
                          className="h-8 bg-card text-caption"
                        />
                        {titleError && (
                          <p
                            id={`value-card-${index}-title-error`}
                            role="alert"
                            className="text-caption text-destructive"
                          >
                            {titleError.message}
                          </p>
                        )}
                        <Label htmlFor={`value-card-${index}-text`}>
                          Description
                        </Label>
                        <Input
                          id={`value-card-${index}-text`}
                          aria-invalid={Boolean(textError)}
                          aria-describedby={
                            textError
                              ? `value-card-${index}-text-error`
                              : undefined
                          }
                          value={card.text}
                          onChange={(e) => {
                            const updated = [...(structured.valueCards || [])];
                            updated[index] = { ...card, text: e.target.value };
                            setStructured((prev) => ({
                              ...prev,
                              valueCards: updated,
                            }));
                          }}
                          placeholder="One line description (e.g. Cooling and lights 24/7)"
                          className="h-8 bg-card text-caption"
                        />
                        {textError && (
                          <p
                            id={`value-card-${index}-text-error`}
                            role="alert"
                            className="text-caption text-destructive"
                          >
                            {textError.message}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
                {(structured.valueCards?.length ?? 0) < 4 && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      setStructured((previous) => ({
                        ...previous,
                        valueCards: [
                          ...(previous.valueCards ?? []),
                          { icon: 'sparkles', title: '', text: '' },
                        ],
                      }))
                    }
                  >
                    Add value card
                  </Button>
                )}
              </Card>
            )}

            {isAbout && (
              <Card className="space-y-4 rounded-card border-line bg-card p-5 shadow-xs">
                <h2 className="text-small font-semibold">
                  About page story and surroundings
                </h2>
                {(structured.supportingImages ?? []).map((image, index) => {
                  const urlError = form.getFieldState(
                    `structured.supportingImages.${index}.url`,
                    form.formState,
                  ).error;
                  const altError = form.getFieldState(
                    `structured.supportingImages.${index}.alt`,
                    form.formState,
                  ).error;
                  const updateImage = (change: Partial<typeof image>) => {
                    setStructured((previous) => ({
                      ...previous,
                      supportingImages: previous.supportingImages?.map(
                        (item, position) =>
                          position === index ? { ...item, ...change } : item,
                      ),
                    }));
                  };
                  return (
                    <div key={index} className="space-y-2">
                      <PageImageField
                        id={`page-supporting-image-${index}`}
                        label={`Story image ${index + 1}`}
                        url={image.url}
                        error={urlError?.message}
                        onChange={(url) => updateImage({ url })}
                        onUpload={(file) =>
                          void uploadPageImage(file, (url) =>
                            updateImage({ url }),
                          )
                        }
                      />
                      <Label htmlFor={`page-supporting-alt-${index}`}>
                        Image alt text
                      </Label>
                      <Input
                        id={`page-supporting-alt-${index}`}
                        value={image.alt}
                        maxLength={255}
                        onChange={(event) =>
                          updateImage({ alt: event.target.value })
                        }
                      />
                      {altError && (
                        <p
                          role="alert"
                          className="text-caption text-destructive"
                        >
                          {altError.message}
                        </p>
                      )}
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          setStructured((previous) => ({
                            ...previous,
                            supportingImages: previous.supportingImages?.filter(
                              (_, position) => position !== index,
                            ),
                          }))
                        }
                      >
                        Remove story image {index + 1}
                      </Button>
                    </div>
                  );
                })}
                {(structured.supportingImages?.length ?? 0) < 2 && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      setStructured((previous) => ({
                        ...previous,
                        supportingImages: [
                          ...(previous.supportingImages ?? []),
                          { url: '', alt: '' },
                        ],
                      }))
                    }
                  >
                    Add story image
                  </Button>
                )}
                <Label htmlFor="about-surroundings">
                  Location and surroundings
                </Label>
                <Textarea
                  id="about-surroundings"
                  maxLength={1000}
                  {...form.register('structured.surroundingsText')}
                />
              </Card>
            )}

            {showBody && (
              <>
                <Controller
                  control={form.control}
                  name="bodyMarkdown"
                  render={({ field }) => (
                    <MarkdownEditor
                      inputRef={field.ref}
                      invalid={Boolean(form.formState.errors.bodyMarkdown)}
                      describedBy={
                        form.formState.errors.bodyMarkdown
                          ? 'page-bodyMarkdown-validation-error'
                          : undefined
                      }
                      onBlur={field.onBlur}
                      value={bodyMarkdown}
                      onChange={(val) => {
                        setBodyMarkdown(val);
                      }}
                      label="Main Article / Body Content"
                      placeholder="Write the full page content using headings, lists, tables, and links..."
                      minHeight="min-h-[420px]"
                    />
                  )}
                />
                {form.getFieldState('bodyMarkdown', form.formState).error && (
                  <p
                    id="page-bodyMarkdown-validation-error"
                    role="alert"
                    className="text-caption text-destructive"
                  >
                    {
                      form.getFieldState('bodyMarkdown', form.formState).error
                        ?.message
                    }
                  </p>
                )}
              </>
            )}

            <Card className="space-y-4 rounded-card border-line bg-card p-5 shadow-xs">
              <div className="flex items-center gap-2 text-small font-semibold text-ink">
                <Search className="size-4 text-brand-ink" />
                <span>Search Engine & Social Media Preview</span>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <div className="flex items-center justify-between">
                    <Label htmlFor="meta-title">SEO Meta Title</Label>
                    <span className="text-caption text-muted-foreground">
                      {metaTitle.length}/160
                    </span>
                  </div>
                  <>
                    <Input
                      {...form.register('metaTitle')}
                      aria-invalid={Boolean(
                        form.getFieldState('metaTitle', form.formState).error,
                      )}
                      aria-describedby={
                        form.getFieldState('metaTitle', form.formState).error
                          ? 'meta-title-validation-error'
                          : undefined
                      }
                      id="meta-title"
                      value={metaTitle}
                      onChange={(e) => {
                        setMetaTitle(e.target.value.slice(0, 160));
                      }}
                      placeholder={
                        title
                          ? `${title} | ${site.name}`
                          : `Page Title | ${site.name}`
                      }
                      className="mt-1 text-caption"
                    />
                    {form.getFieldState('metaTitle', form.formState).error && (
                      <p
                        id="meta-title-validation-error"
                        role="alert"
                        className="text-caption text-destructive"
                      >
                        {
                          form.getFieldState('metaTitle', form.formState).error
                            ?.message
                        }
                      </p>
                    )}
                  </>
                </div>

                <PageImageField
                  id="og-image-url"
                  label="Social sharing image"
                  url={ogImageUrl}
                  error={form.formState.errors.ogImageUrl?.message}
                  onChange={(url) =>
                    form.setValue('ogImageUrl', url, { shouldDirty: true })
                  }
                  onUpload={(file) =>
                    void uploadPageImage(file, (url) =>
                      form.setValue('ogImageUrl', url, { shouldDirty: true }),
                    )
                  }
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <Label htmlFor="meta-description">SEO Meta Description</Label>
                  <span className="text-caption text-muted-foreground">
                    {metaDescription.length}/320
                  </span>
                </div>
                <>
                  <Textarea
                    {...form.register('metaDescription')}
                    aria-invalid={Boolean(
                      form.getFieldState('metaDescription', form.formState)
                        .error,
                    )}
                    aria-describedby={
                      form.getFieldState('metaDescription', form.formState)
                        .error
                        ? 'meta-description-validation-error'
                        : undefined
                    }
                    id="meta-description"
                    value={metaDescription}
                    onChange={(e) => {
                      setMetaDescription(e.target.value.slice(0, 320));
                    }}
                    rows={2}
                    placeholder="Brief summary appearing in Google search results and WhatsApp link previews..."
                    className="mt-1 w-full rounded-md border border-line bg-card p-2 text-caption"
                  />
                  {form.getFieldState('metaDescription', form.formState)
                    .error && (
                    <p
                      id="meta-description-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState('metaDescription', form.formState)
                          .error?.message
                      }
                    </p>
                  )}
                </>
              </div>

              <div className="space-y-1 rounded-lg border border-line bg-muted/50 p-4 font-sans">
                <p className="text-caption font-semibold text-muted-foreground uppercase">
                  Google Snippet Preview
                </p>
                <div className="truncate text-small font-medium text-departures">
                  {metaTitle || `${title || 'Page'} | ${site.name}`}
                </div>
                <div className="text-caption text-success">
                  {new URL(publicPath, site.url).href}
                </div>
                <div className="line-clamp-2 text-caption text-muted-foreground">
                  {metaDescription || site.description}
                </div>
              </div>
            </Card>
          </div>
        </fieldset>
      </form>
      <RevisionDrawer
        pageSlug={slug}
        currentBody={bodyMarkdown}
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        onRestore={async (revId) => {
          await restorePageRevisionMutation.mutateAsync([slug, revId]);

          toast.add({
            title: 'Revision Restored',
            description: 'Page reloaded with historical snapshot.',
            type: 'success',
          });
          window.location.reload();
        }}
      />

      <SaveBar
        isDirty={isDirty}
        isSaving={busy}
        staleError={staleError}
        onSave={handleSave}
        onReviewStale={() => window.location.reload()}
        scopeNote="Published edits go live when you save."
      />
    </div>
  );
}

export default function PageEditorPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  const pageQuery = useSitePage(slug);
  if (pageQuery.isPending) return <p role="status">Loading page content...</p>;
  if (pageQuery.isError)
    return (
      <p role="alert">
        Could not load page content.{' '}
        <Button
          variant="ghost"
          size="sm"
          type="button"
          onClick={() => void pageQuery.refetch()}
        >
          Try again
        </Button>
      </p>
    );
  return (
    <PageEditor key={slug} slug={slug} initialPage={pageQuery.data.data} />
  );
}
