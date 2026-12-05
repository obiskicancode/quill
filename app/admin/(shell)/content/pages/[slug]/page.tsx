'use client';

import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  ExternalLink,
  History,
  Search,
  Sparkles,
} from 'lucide-react';
import { use, useEffect, useState } from 'react';

import { adminService } from '@/app/api/services/admin.service';
import { ServiceError } from '@/app/api/services/base.service';
import { MarkdownEditor } from '@/components/admin/content/MarkdownEditor';
import { RevisionDrawer } from '@/components/admin/content/RevisionDrawer';
import { SaveBar } from '@/components/admin/settings/SaveBar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { toast } from '@/components/ui/toast';
import { formatGuestTime } from '@/lib/format';
import { useSite } from '@/providers/site.provider';
import type {
  AboutStructuredContent,
  HomeStructuredContent,
  SitePageDetail,
} from '@/types/content-admin.types';

const STARTER_LEGAL_TEMPLATES: Record<string, string> = {
  terms: `## 1. Booking & Reservation Policy
All reservations made through this website or directly with Dela Hotel are subject to availability and confirmation. A valid government-issued photo ID is required upon check-in.

## 2. Rates & Taxes
Room rates are quoted in Nigerian Naira (₦). Rates include Value Added Tax (VAT) and applicable service charges as specified during checkout.

## 3. Check-In & Departure
Standard check-in begins at 2:00 PM and check-out is by 11:00 AM. Early check-in or late check-out is subject to room availability and may incur supplemental charges.

## 4. Damages & Guest Conduct
Guests are expected to treat the premises, furnishings, and fellow residents with care and respect. Any intentional damage or loss will be charged to the guest's folio.`,

  privacy: `## 1. Overview & Regulatory Compliance
Dela Hotel is committed to safeguarding the privacy of our guests and website visitors in strict compliance with the **Nigeria Data Protection Act (NDPA 2023)**.

## 2. Personal Information We Collect
We collect information necessary to process your reservations and ensure your safety:
- Full contact name, email address, and phone number
- Booking arrival dates, departure dates, and special stay requests
- Payment verification records (we never store raw debit/credit card CVV or PIN numbers)
- Government identification presented at the reception desk

## 3. How We Use Your Data
Your personal data is used solely for reservation fulfillment, front desk check-in verification, and critical service notifications. We do not sell or lease guest data to third parties.

## 4. Guest Rights & Inquiries
Under the NDPA, you have the right to request access to, correction of, or deletion of your personal data. Contact our Data Protection Officer at privacy@hoteldela.com.`,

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

export default function PageEditorClient({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  const site = useSite();

  const [page, setPage] = useState<SitePageDetail | null>(null);
  const [initialVersion, setInitialVersion] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [staleError, setStaleError] = useState<string | null>(null);

  // Form states
  const [title, setTitle] = useState('');
  const [status, setStatus] = useState<'draft' | 'published'>('draft');
  const [metaTitle, setMetaTitle] = useState('');
  const [metaDescription, setMetaDescription] = useState('');
  const [ogImageUrl, setOgImageUrl] = useState('');
  const [bodyMarkdown, setBodyMarkdown] = useState('');
  const [structured, setStructured] = useState<
    HomeStructuredContent & AboutStructuredContent
  >({});
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  useEffect(() => {
    async function loadPage() {
      setIsLoading(true);
      try {
        const res = await adminService.getSitePage(slug);
        const data = res;
        if (data.data) {
          const p = data.data as SitePageDetail;
          setPage(p);
          setTitle(p.title);
          setStatus(p.status);
          setMetaTitle(p.metaTitle || '');
          setMetaDescription(p.metaDescription || '');
          setOgImageUrl(p.ogImageUrl || '');
          setBodyMarkdown(p.bodyMarkdown || '');
          setStructured(p.structuredContent || {});
          setInitialVersion(p.updatedAt);
        }
      } catch {
        toast.add({
          title: 'Error',
          description: 'Failed to load page content.',
          type: 'error',
        });
      } finally {
        setIsLoading(false);
      }
    }

    loadPage();
  }, [slug]);

  async function handleSave() {
    if (!initialVersion) return;
    setIsSaving(true);
    setStaleError(null);

    const payload = {
      title,
      status,
      metaTitle: metaTitle || null,
      metaDescription: metaDescription || null,
      ogImageUrl: ogImageUrl || null,
      bodyMarkdown,
      structuredContent: { ...structured },
      expectedVersion: initialVersion,
    };

    try {
      const res = await adminService.saveSitePage(slug, payload);

      const data = res;

      toast.add({
        title: 'Saved',
        description: 'Page updated successfully.',
        type: 'success',
      });

      setIsDirty(false);
      setInitialVersion(data.data.updatedAt);
    } catch (err) {
      if (err instanceof ServiceError && err.status === 409)
        setStaleError(err.message);
      toast.add({
        title: 'Save Failed',
        description: err instanceof Error ? err.message : 'Error saving page.',
        type: 'error',
      });
    } finally {
      setIsSaving(false);
    }
  }

  function handleInsertStarterTemplate() {
    const template = STARTER_LEGAL_TEMPLATES[slug];
    if (!template) return;

    if (bodyMarkdown.trim().length > 0) {
      toast.add({
        title: 'Action blocked',
        description:
          'Starter template can only be inserted into an empty body to prevent overwriting your text.',
        type: 'warning',
      });
      return;
    }

    setBodyMarkdown(
      template
        .replaceAll('Dela Hotel', site.name)
        .replaceAll(
          'privacy@hoteldela.com',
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
    setIsDirty(true);
    toast.add({
      title: 'Template inserted',
      description:
        'Starter text inserted into editor. Please review and tailor before publishing.',
      type: 'info',
    });
  }

  if (isLoading) {
    return (
      <div className="py-20 text-center text-sm text-muted-foreground">
        Loading page editor...
      </div>
    );
  }

  if (!page) {
    return (
      <div className="py-20 text-center text-sm text-destructive">
        Page &apos;{slug}&apos; not found.
      </div>
    );
  }

  const isLegalPage = [
    'terms',
    'privacy',
    'cancellation-policy',
    'house-rules',
  ].includes(slug);
  const isHome = slug === 'home';
  const isAbout = slug === 'about';

  return (
    <div className="space-y-6 pb-24">
      {/* Header with back navigation and revision drawer trigger */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/content/pages"
            className="flex size-9 items-center justify-center rounded-md border border-line text-muted-foreground transition-colors hover:bg-muted hover:text-ink"
          >
            <ArrowLeft className="size-4" />
          </Link>
          <div>
            <h1 className="font-display text-xl font-bold tracking-tight text-ink">
              Edit Page: {title || slug}
            </h1>
            <p className="font-mono text-xs text-muted-foreground">
              Public URL: /{slug === 'home' ? '' : slug}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setIsDrawerOpen(true)}
            className="h-9 gap-1.5 px-3 text-xs font-semibold"
          >
            <History className="size-4 text-brand" />
            Revision History
          </Button>

          <Link href={slug === 'home' ? '/' : `/${slug}`} target="_blank">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-9 gap-1 text-xs text-muted-foreground hover:text-ink"
            >
              <ExternalLink className="size-3.5" />
              View Live Page
            </Button>
          </Link>
        </div>
      </div>

      {/* Legal Page Advisory Notice & Hotel Settings Alignment */}
      {isLegalPage && (
        <Card className="space-y-3 rounded-card border-line bg-muted/70 p-4">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-brand" />
            <div className="space-y-1">
              <p className="text-xs font-semibold text-ink">
                Legal & Regulatory Alignment Notice
              </p>
              <p className="text-xs leading-relaxed text-muted-foreground">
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

            {/* Starter template button */}
            {!bodyMarkdown.trim() && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleInsertStarterTemplate}
                className="ml-auto h-8 shrink-0 gap-1 border-brand/30 bg-card text-xs font-semibold text-brand hover:bg-card/80"
              >
                <Sparkles className="size-3.5" />
                Insert Starter Template
              </Button>
            )}
          </div>

          {/* Structured Policy Callouts from Hotel Settings */}
          {page.policyContext && (
            <div className="grid gap-3 rounded-lg border-t border-line/60 bg-card/60 p-3 pt-3 text-xs sm:grid-cols-3">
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
                  <span className="text-muted-foreground">Free Window:</span>{' '}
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

      {/* Main Form Elements */}
      <div className="space-y-6">
        {/* Basic Meta Card */}
        <Card className="space-y-4 rounded-card border-line bg-card p-5 shadow-xs">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="page-title">Page Title *</Label>
              <Input
                id="page-title"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setIsDirty(true);
                }}
                required
                className="mt-1 min-h-10 text-sm font-semibold"
              />
            </div>

            {/* Published Toggle with compliance check */}
            <div className="flex items-center justify-between rounded-lg border border-line p-3">
              <div>
                <p className="text-xs font-semibold text-ink">Publish Status</p>
                <p className="text-[11px] text-muted-foreground">
                  {status === 'published'
                    ? 'Published changes go live immediately.'
                    : 'Draft state hides page from public.'}
                </p>
              </div>
              <Switch
                checked={status === 'published'}
                disabled={isHome || isLegalPage}
                onCheckedChange={(checked) => {
                  setStatus(checked ? 'published' : 'draft');
                  setIsDirty(true);
                }}
              />
            </div>
          </div>

          {(isHome || isLegalPage) && (
            <p className="text-[11px] text-muted-foreground italic">
              Note: The Home page and core legal policy pages cannot be
              unpublished as checkout, contact, and the footer require them.
            </p>
          )}
        </Card>

        {/* Structured Content Sections for Home and About */}
        {isHome && (
          <Card className="space-y-4 rounded-card border-line bg-card p-5 shadow-xs">
            <h2 className="text-sm font-semibold text-ink">
              Home Page Structured Sections
            </h2>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="home-intro-heading">
                  Intro Section Heading
                </Label>
                <Input
                  id="home-intro-heading"
                  value={structured.introHeading || ''}
                  onChange={(e) => {
                    setStructured((prev) => ({
                      ...prev,
                      introHeading: e.target.value,
                    }));
                    setIsDirty(true);
                  }}
                  placeholder="e.g. Welcome to Dela Hotel"
                  className="mt-1 text-xs"
                />
              </div>

              <div>
                <Label htmlFor="home-cta-label">Footer CTA Button Label</Label>
                <Input
                  id="home-cta-label"
                  value={structured.ctaButtonLabel || ''}
                  onChange={(e) => {
                    setStructured((prev) => ({
                      ...prev,
                      ctaButtonLabel: e.target.value,
                    }));
                    setIsDirty(true);
                  }}
                  placeholder="e.g. Check Availability"
                  className="mt-1 text-xs"
                />
              </div>
            </div>

            <div>
              <Label htmlFor="home-intro-text">Intro Description</Label>
              <textarea
                id="home-intro-text"
                value={structured.introText || ''}
                onChange={(e) => {
                  setStructured((prev) => ({
                    ...prev,
                    introText: e.target.value,
                  }));
                  setIsDirty(true);
                }}
                rows={2}
                placeholder="Warm welcoming paragraph for first-time visitors..."
                className="mt-1 w-full rounded-md border border-line bg-card p-2 text-xs"
              />
            </div>
          </Card>
        )}

        {isAbout && (
          <Card className="space-y-4 rounded-card border-line bg-card p-5 shadow-xs">
            <h2 className="text-sm font-semibold text-ink">
              About Page Values & Expectations
            </h2>
            <p className="text-xs text-muted-foreground">
              Value cards appear in the &quot;What to expect&quot; section of
              the About page.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              {[0, 1, 2, 3].map((index) => {
                const card = structured.valueCards?.[index] || {
                  icon: 'power',
                  title: '',
                  text: '',
                };
                return (
                  <div
                    key={index}
                    className="space-y-2 rounded-lg border border-line bg-muted/50 p-3"
                  >
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span>Value Card #{index + 1}</span>
                    </div>
                    <Input
                      value={card.title}
                      onChange={(e) => {
                        const updated = [...(structured.valueCards || [])];
                        updated[index] = { ...card, title: e.target.value };
                        setStructured((prev) => ({
                          ...prev,
                          valueCards: updated,
                        }));
                        setIsDirty(true);
                      }}
                      placeholder="Title (e.g. Steady Power)"
                      className="h-8 bg-card text-xs"
                    />
                    <Input
                      value={card.text}
                      onChange={(e) => {
                        const updated = [...(structured.valueCards || [])];
                        updated[index] = { ...card, text: e.target.value };
                        setStructured((prev) => ({
                          ...prev,
                          valueCards: updated,
                        }));
                        setIsDirty(true);
                      }}
                      placeholder="One line description (e.g. Cooling and lights 24/7)"
                      className="h-8 bg-card text-xs"
                    />
                  </div>
                );
              })}
            </div>
          </Card>
        )}

        {/* Markdown Body Editor */}
        <MarkdownEditor
          value={bodyMarkdown}
          onChange={(val) => {
            setBodyMarkdown(val);
            setIsDirty(true);
          }}
          label="Main Article / Body Content"
          placeholder="Write the full page content using headings, lists, tables, and links..."
          minHeight="min-h-[420px]"
        />

        {/* SEO & Open Graph Meta Preview */}
        <Card className="space-y-4 rounded-card border-line bg-card p-5 shadow-xs">
          <div className="flex items-center gap-2 text-sm font-semibold text-ink">
            <Search className="size-4 text-brand" />
            <span>Search Engine & Social Media Preview</span>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <div className="flex items-center justify-between">
                <Label htmlFor="meta-title">SEO Meta Title</Label>
                <span className="text-[11px] text-muted-foreground">
                  {metaTitle.length}/160
                </span>
              </div>
              <Input
                id="meta-title"
                value={metaTitle}
                onChange={(e) => {
                  setMetaTitle(e.target.value.slice(0, 160));
                  setIsDirty(true);
                }}
                placeholder={
                  title ? `${title} | Dela Hotel` : 'Page Title | Dela Hotel'
                }
                className="mt-1 text-xs"
              />
            </div>

            <div>
              <Label htmlFor="og-image-url">Open Graph Image URL</Label>
              <Input
                id="og-image-url"
                value={ogImageUrl}
                onChange={(e) => {
                  setOgImageUrl(e.target.value);
                  setIsDirty(true);
                }}
                placeholder="https://... or /images/..."
                className="mt-1 font-mono text-xs"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <Label htmlFor="meta-description">SEO Meta Description</Label>
              <span className="text-[11px] text-muted-foreground">
                {metaDescription.length}/320
              </span>
            </div>
            <textarea
              id="meta-description"
              value={metaDescription}
              onChange={(e) => {
                setMetaDescription(e.target.value.slice(0, 320));
                setIsDirty(true);
              }}
              rows={2}
              placeholder="Brief summary appearing in Google search results and WhatsApp link previews..."
              className="mt-1 w-full rounded-md border border-line bg-card p-2 text-xs"
            />
          </div>

          {/* Live Google Search snippet preview */}
          <div className="space-y-1 rounded-lg border border-line bg-muted/50 p-4 font-sans">
            <p className="text-[11px] font-semibold text-muted-foreground uppercase">
              Google Snippet Preview
            </p>
            <div className="truncate text-sm font-medium text-blue-700 dark:text-blue-400">
              {metaTitle || `${title || 'Page'} | Dela Hotel`}
            </div>
            <div className="text-[11px] text-emerald-700 dark:text-emerald-400">
              https://hoteldela.com/{slug === 'home' ? '' : slug}
            </div>
            <div className="line-clamp-2 text-xs text-muted-foreground">
              {metaDescription ||
                'Book your luxury stay at Dela Hotel. Clean, secure apartments with reliable power, superfast internet, and friendly service.'}
            </div>
          </div>
        </Card>
      </div>

      {/* Revision Drawer */}
      <RevisionDrawer
        pageSlug={slug}
        currentBody={bodyMarkdown}
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        onRestore={async (revId) => {
          await adminService.restorePageRevision(slug, revId);

          toast.add({
            title: 'Revision Restored',
            description: 'Page reloaded with historical snapshot.',
            type: 'success',
          });
          window.location.reload();
        }}
      />

      {/* Save Bar */}
      <SaveBar
        isDirty={isDirty}
        isSaving={isSaving}
        staleError={staleError}
        onSave={handleSave}
        onReviewStale={() => window.location.reload()}
        scopeNote="Published changes immediately update public routes and clear cached tags."
      />
    </div>
  );
}
