'use client';

import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle,
  ChevronLeft,
  ChevronRight,
  Copy,
  MessageSquare,
  Send,
  ShieldAlert,
  Sparkles,
  User,
} from 'lucide-react';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import type { z } from 'zod';

import { AvailabilityCard } from '@/components/admin/enquiries/AvailabilityCard';
import { ConversationTimeline } from '@/components/admin/enquiries/ConversationTimeline';
import { EnquiryStatusBadge } from '@/components/admin/enquiries/EnquiryStatusBadge';
import { ReplyModal } from '@/components/admin/enquiries/ReplyModal';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import {
  useAnonymiseEnquiry,
  useEnquiry,
  useEnquiryNeighbors,
  useEnquiryStaff,
  useUpdateEnquiry,
} from '@/hooks/services/admin/use-enquiries';
import { useSite } from '@/providers/site.provider';
import { EnquiryAnonymiseFormSchema } from '@/schemas/enquiries-admin.schema';

export default function EnquiryDetailPage() {
  const updateEnquiryMutation = useUpdateEnquiry();
  const anonymiseEnquiryMutation = useAnonymiseEnquiry();

  const site = useSite();
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const id = params.id as string;

  const {
    data: enquiry,
    isPending: isLoading,
    error: detailError,
  } = useEnquiry(id);
  const { data: neighbors } = useEnquiryNeighbors(id, searchParams.toString());
  const { data: staffMembers = [] } = useEnquiryStaff();
  const error = detailError?.message;

  const [replyModalOpen, setReplyModalOpen] = useState(false);

  const [anonymiseOpen, setAnonymiseOpen] = useState(false);
  const form = useForm<z.input<typeof EnquiryAnonymiseFormSchema>>({
    resolver: zodResolver(EnquiryAnonymiseFormSchema),
    defaultValues: { reason: '' },
  });
  const anonymiseReason = useWatch({ control: form.control, name: 'reason' });
  const isAnonymising =
    form.formState.isSubmitting || anonymiseEnquiryMutation.isPending;

  async function handleUpdateStatus(
    newStatus: 'new' | 'replied' | 'converted' | 'closed',
  ) {
    if (updateEnquiryMutation.isPending) return;
    if (!enquiry) return;
    try {
      await updateEnquiryMutation.mutateAsync([
        enquiry.id,
        {
          status: newStatus,
          version: enquiry.updatedAt,
        },
      ]);

      toast.add({
        title: 'Status updated',
        description: `Enquiry marked as ${newStatus}.`,
        type: 'success',
      });
    } catch (err: unknown) {
      toast.add({
        title: ERROR_MESSAGES.UPDATE_FAILED,
        description:
          err instanceof Error
            ? err.message
            : ERROR_MESSAGES.ERROR_UPDATING_STATUS,
        type: 'error',
      });
    }
  }

  async function handleAssign(staffUserId: string | null) {
    if (updateEnquiryMutation.isPending) return;
    if (!enquiry) return;
    try {
      await updateEnquiryMutation.mutateAsync([
        enquiry.id,
        {
          assignedTo: staffUserId,
          version: enquiry.updatedAt,
        },
      ]);

      toast.add({
        title: 'Assignee updated',
        description: staffUserId
          ? 'Staff member assigned.'
          : 'Enquiry marked as unassigned.',
        type: 'success',
      });
    } catch (err: unknown) {
      toast.add({
        title: ERROR_MESSAGES.ASSIGNMENT_FAILED,
        description:
          err instanceof Error
            ? err.message
            : ERROR_MESSAGES.ERROR_ASSIGNING_STAFF,
        type: 'error',
      });
    }
  }

  async function handleToggleSpam(isSpam: boolean) {
    if (updateEnquiryMutation.isPending) return;
    if (!enquiry) return;
    try {
      await updateEnquiryMutation.mutateAsync([
        enquiry.id,
        {
          isSpam,
          version: enquiry.updatedAt,
        },
      ]);

      toast.add({
        title: isSpam ? 'Marked as spam' : 'Marked as not spam',
        description: isSpam
          ? 'Enquiry moved to spam tab.'
          : 'Enquiry restored to active inbox.',
        type: 'success',
      });
    } catch (err: unknown) {
      toast.add({
        title: ERROR_MESSAGES.ERROR,
        description:
          err instanceof Error
            ? err.message
            : ERROR_MESSAGES.ERROR_UPDATING_SPAM_FLAG,
        type: 'error',
      });
    }
  }

  async function submitAnonymise(
    values: z.output<typeof EnquiryAnonymiseFormSchema>,
  ) {
    if (!enquiry || anonymiseEnquiryMutation.isPending) return;
    try {
      await anonymiseEnquiryMutation.mutateAsync([
        enquiry.id,
        {
          reason: values.reason,
          version: enquiry.updatedAt,
        },
      ]);

      toast.add({
        title: 'Guest details anonymised',
        description:
          'Personal data permanently removed for privacy compliance.',
        type: 'success',
      });
      setAnonymiseOpen(false);
    } catch (err: unknown) {
      toast.add({
        title: ERROR_MESSAGES.ANONYMISATION_FAILED,
        description:
          err instanceof Error
            ? err.message
            : ERROR_MESSAGES.ERROR_ANONYMISING_DATA,
        type: 'error',
      });
    }
  }

  const handleAnonymiseSubmit = form.handleSubmit(submitAnonymise);

  function handleConvertToBooking() {
    if (!enquiry) return;

    if (enquiry.isSpam) {
      toast.add({
        title: ERROR_MESSAGES.CONVERSION_BLOCKED,
        description:
          ERROR_MESSAGES.SPAM_ENQUIRIES_CANNOT_BE_CONVERTED_TO_BOOKINGS,
        type: 'error',
      });
      return;
    }

    if (
      !enquiry.name ||
      enquiry.name === 'Removed' ||
      (!enquiry.email && !enquiry.phone)
    ) {
      toast.add({
        title: ERROR_MESSAGES.CANNOT_CONVERT,
        description:
          ERROR_MESSAGES.ENQUIRY_LACKS_USABLE_CONTACT_DETAILS_FOR_GUEST_BOOKING,
        type: 'error',
      });
      return;
    }

    const search = new URLSearchParams();
    search.set('enquiryId', enquiry.id);
    search.set('name', enquiry.name);
    if (enquiry.email && enquiry.email !== 'Removed')
      search.set('email', enquiry.email);
    if (enquiry.phone && enquiry.phone !== 'Removed')
      search.set('phone', enquiry.phone);
    if (enquiry.checkIn) search.set('checkIn', enquiry.checkIn);
    if (enquiry.checkOut) search.set('checkOut', enquiry.checkOut);
    if (enquiry.guests) search.set('adults', String(enquiry.guests));
    if (enquiry.message) search.set('message', enquiry.message);

    router.push(`/admin/reservations/new?${search.toString()}`);
  }

  function copyToClipboard(text: string, label: string) {
    if (typeof navigator !== 'undefined') {
      navigator.clipboard.writeText(text);
      toast.add({
        title: 'Copied to clipboard',
        description: `${label} copied.`,
        type: 'success',
      });
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-48" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            <Skeleton className="h-32 w-full rounded-xl" />
            <Skeleton className="h-64 w-full rounded-xl" />
          </div>
          <div className="space-y-4">
            <Skeleton className="h-48 w-full rounded-xl" />
            <Skeleton className="h-48 w-full rounded-xl" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !enquiry) {
    return (
      <div className="space-y-4 p-12 text-center">
        <AlertCircle className="mx-auto size-10 text-destructive" />
        <h2 className="font-display text-h3 text-foreground">
          {error || ERROR_MESSAGES.ENQUIRY_NOT_FOUND_2}
        </h2>
        <p className="text-caption text-muted-foreground">
          The requested enquiry does not exist or may have been removed.
        </p>
        <Link href="/admin/enquiries">
          <Button variant="secondary" size="sm">
            ← Back to Enquiries
          </Button>
        </Link>
      </div>
    );
  }

  const isConverted = enquiry.status === 'converted';
  const isClosed = enquiry.status === 'closed';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 text-caption">
        <Link
          href={`/admin/enquiries?${searchParams.toString()}`}
          className="inline-flex items-center gap-1.5 font-semibold text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Back to enquiries
        </Link>

        {neighbors && (
          <div className="flex items-center gap-2">
            <span className="text-caption text-muted-foreground">
              {neighbors.currentPosition} of {neighbors.totalCount}
            </span>
            <Button
              variant="secondary"
              size="sm"
              disabled={!neighbors.previousId}
              onClick={() =>
                router.push(
                  `/admin/enquiries/${neighbors.previousId}?${searchParams.toString()}`,
                )
              }
              className="h-7 w-7 p-0"
              aria-label="Previous enquiry"
            >
              <ChevronLeft className="size-4" />
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={!neighbors.nextId}
              onClick={() =>
                router.push(
                  `/admin/enquiries/${neighbors.nextId}?${searchParams.toString()}`,
                )
              }
              className="h-7 w-7 p-0"
              aria-label="Next enquiry"
            >
              <ChevronRight className="size-4" />
            </Button>
          </div>
        )}
      </div>

      <Card className="space-y-4 border-line bg-card p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-display text-h2 font-bold text-foreground">
                {enquiry.name}
              </h1>
              <span className="rounded-full border border-line bg-muted px-2.5 py-0.5 text-caption font-semibold capitalize">
                {enquiry.type}
              </span>
              <EnquiryStatusBadge
                status={enquiry.status}
                isOverdue={enquiry.isOverdue}
              />
            </div>

            <p className="text-caption text-muted-foreground">
              Received on{' '}
              {new Date(enquiry.createdAt).toLocaleString('en-GB', {
                dateStyle: 'medium',
                timeStyle: 'short',
              })}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="primary"
              size="sm"
              onClick={() => setReplyModalOpen(true)}
              className="h-8 gap-1.5 text-caption font-semibold"
            >
              <Send className="size-3.5" />
              Reply
            </Button>

            {isConverted ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={handleConvertToBooking}
                className="h-8 gap-1.5 border-ink/20 bg-ink/10 text-caption font-semibold text-ink"
              >
                <CheckCircle className="size-3.5" />
                Converted Booking
              </Button>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                onClick={handleConvertToBooking}
                disabled={enquiry.isSpam}
                className="h-8 gap-1.5 text-caption font-semibold"
              >
                <Sparkles className="size-3.5 text-brand-ink" />
                Convert to Booking
              </Button>
            )}

            {isClosed ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleUpdateStatus('new')}
                className="h-8 text-caption"
              >
                Reopen
              </Button>
            ) : !isConverted ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleUpdateStatus('closed')}
                className="h-8 text-caption"
              >
                Close
              </Button>
            ) : null}

            {enquiry.isSpam ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => handleToggleSpam(false)}
                className="h-8 text-caption text-success hover:bg-success/10"
              >
                Not Spam
              </Button>
            ) : (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => handleToggleSpam(true)}
                className="h-8 text-caption text-destructive hover:bg-destructive/10"
              >
                <ShieldAlert className="mr-1 size-3.5" />
                Spam
              </Button>
            )}

            <Button
              variant="ghost"
              size="sm"
              onClick={() => setAnonymiseOpen(true)}
              className="h-8 text-caption text-muted-foreground hover:text-foreground"
            >
              Anonymise
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3 text-caption">
          <div className="flex items-center gap-2">
            <User className="size-3.5 text-muted-foreground" />
            <span className="text-muted-foreground">Assigned staff:</span>
            <Select
              value={enquiry.assignedTo?.id || 'unassigned'}
              onValueChange={(val) =>
                handleAssign(val === 'unassigned' ? null : val)
              }
            >
              <SelectTrigger className="h-7 w-[180px] text-caption">
                <SelectValue placeholder="Unassigned" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="unassigned">Unassigned</SelectItem>
                {staffMembers.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name} ({s.role})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {enquiry.convertedReservation && (
            <div className="flex items-center gap-2 rounded-md border border-ink/20 bg-ink/10 px-3 py-1 text-ink">
              <CheckCircle className="size-3.5 text-ink" />
              <span>
                Linked Reservation:{' '}
                <Link
                  href={`/admin/reservations/${enquiry.convertedReservation.id}`}
                  className="font-bold underline hover:text-ink"
                >
                  {enquiry.convertedReservation.reference}
                </Link>{' '}
                ({enquiry.convertedReservation.checkIn} to{' '}
                {enquiry.convertedReservation.checkOut})
              </span>
            </div>
          )}
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card className="space-y-3 border-line bg-card p-5 shadow-xs">
            <h2 className="font-display text-small font-bold text-foreground">
              {enquiry.subject || 'Enquiry Message'}
            </h2>
            <div className="rounded-lg border border-line bg-muted p-4">
              <p className="font-sans text-caption leading-relaxed break-words whitespace-pre-wrap text-foreground">
                {enquiry.message}
              </p>
            </div>
          </Card>

          {enquiry.checkIn && enquiry.checkOut && (
            <Card className="space-y-3 border-line bg-card p-4 shadow-xs">
              <h3 className="font-display text-small font-bold text-foreground">
                Requested Stay Details
              </h3>
              <div className="grid grid-cols-2 gap-3 text-caption sm:grid-cols-4">
                <div className="rounded-control border border-line bg-muted p-2.5">
                  <span className="block text-caption text-muted-foreground">
                    Check-in
                  </span>
                  <span className="font-semibold text-foreground">
                    {enquiry.checkIn}
                  </span>
                </div>
                <div className="rounded-control border border-line bg-muted p-2.5">
                  <span className="block text-caption text-muted-foreground">
                    Check-out
                  </span>
                  <span className="font-semibold text-foreground">
                    {enquiry.checkOut}
                  </span>
                </div>
                <div className="rounded-control border border-line bg-muted p-2.5">
                  <span className="block text-caption text-muted-foreground">
                    Duration
                  </span>
                  <span className="font-semibold text-foreground">
                    {enquiry.nights} night(s)
                  </span>
                </div>
                <div className="rounded-control border border-line bg-muted p-2.5">
                  <span className="block text-caption text-muted-foreground">
                    Guests
                  </span>
                  <span className="font-semibold text-foreground">
                    {enquiry.guests ?? 1} guest(s)
                  </span>
                </div>
              </div>
            </Card>
          )}

          <AvailabilityCard
            enquiryId={enquiry.id}
            hasDates={Boolean(enquiry.checkIn && enquiry.checkOut)}
          />

          <ConversationTimeline
            enquiryId={enquiry.id}
            timeline={enquiry.timeline}
          />
        </div>

        <div className="space-y-6">
          <Card className="space-y-4 border-line bg-card p-5 shadow-xs">
            <h3 className="border-b border-line pb-2 font-display text-small font-bold text-foreground">
              Guest Contact Details
            </h3>

            <div className="space-y-3 text-caption">
              <div>
                <span className="block text-caption text-muted-foreground">
                  Name
                </span>
                <span className="font-semibold text-foreground">
                  {enquiry.name}
                </span>
              </div>

              <div>
                <span className="block text-caption text-muted-foreground">
                  Email
                </span>
                <div className="mt-0.5 flex items-center justify-between gap-2">
                  <a
                    href={`mailto:${enquiry.email}`}
                    className="truncate font-medium text-brand-ink hover:underline"
                  >
                    {enquiry.email}
                  </a>
                  {enquiry.email !== 'Removed' && (
                    <Button
                      aria-label="Copy email"
                      variant="ghost"
                      size="icon-sm"
                      type="button"
                      onClick={() =>
                        copyToClipboard(enquiry.email, 'Email address')
                      }
                      className="p-1 text-muted-foreground hover:text-foreground"
                      title="Copy email"
                    >
                      <Copy className="size-3" />
                    </Button>
                  )}
                </div>
              </div>

              {enquiry.phone && (
                <div>
                  <span className="block text-caption text-muted-foreground">
                    Phone
                  </span>
                  <div className="mt-0.5 flex items-center justify-between gap-2">
                    <a
                      href={`tel:${enquiry.phone}`}
                      className="font-medium text-brand-ink hover:underline"
                    >
                      {enquiry.phone}
                    </a>
                    <div className="flex items-center gap-1">
                      <a
                        href={`https://wa.me/${enquiry.phone.replace(/[^0-9]/g, '')}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1 text-success hover:text-success"
                        title="Open WhatsApp"
                      >
                        <MessageSquare className="size-3" />
                      </a>
                      <Button
                        aria-label="Copy phone"
                        variant="ghost"
                        size="icon-sm"
                        type="button"
                        onClick={() =>
                          copyToClipboard(enquiry.phone!, 'Phone number')
                        }
                        className="p-1 text-muted-foreground hover:text-foreground"
                        title="Copy phone"
                      >
                        <Copy className="size-3" />
                      </Button>
                    </div>
                  </div>
                </div>
              )}

              {enquiry.source && (
                <div className="border-t border-line pt-2">
                  <span className="block text-caption text-muted-foreground">
                    Source page
                  </span>
                  <span className="text-foreground">{enquiry.source}</span>
                </div>
              )}

              {enquiry.ipAddress && (
                <div>
                  <span className="block text-caption text-muted-foreground">
                    IP Address
                  </span>
                  <span className="font-mono text-caption text-foreground">
                    {enquiry.ipAddress}
                  </span>
                </div>
              )}
            </div>
          </Card>

          <Card className="space-y-3 border-line bg-card p-5 shadow-xs">
            <h3 className="border-b border-line pb-2 font-display text-small font-bold text-foreground">
              Related Enquiries ({enquiry.relatedEnquiries.length})
            </h3>

            {enquiry.relatedEnquiries.length === 0 ? (
              <p className="text-caption text-muted-foreground italic">
                No other enquiries from this contact.
              </p>
            ) : (
              <div className="space-y-2.5">
                {enquiry.relatedEnquiries.map((rel) => (
                  <Link
                    key={rel.id}
                    href={`/admin/enquiries/${rel.id}`}
                    className="block rounded-lg border border-line bg-muted p-2.5 text-caption transition-colors hover:bg-card"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-medium text-foreground">
                        {rel.subject || `${rel.type} enquiry`}
                      </span>
                      <span className="text-caption text-muted-foreground capitalize">
                        {rel.status}
                      </span>
                    </div>
                    <time
                      dateTime={rel.createdAt}
                      className="mt-1 block text-caption text-muted-foreground"
                    >
                      {new Date(rel.createdAt).toLocaleDateString('en-GB')}
                    </time>
                  </Link>
                ))}
              </div>
            )}
          </Card>

          <Card className="space-y-3 border-line bg-card p-5 shadow-xs">
            <h3 className="border-b border-line pb-2 font-display text-small font-bold text-foreground">
              Related Bookings ({enquiry.relatedReservations.length})
            </h3>

            {enquiry.relatedReservations.length === 0 ? (
              <p className="text-caption text-muted-foreground italic">
                No past or future bookings for this guest.
              </p>
            ) : (
              <div className="space-y-2.5">
                {enquiry.relatedReservations.map((rel) => (
                  <Link
                    key={rel.id}
                    href={`/admin/reservations/${rel.id}`}
                    className="block rounded-lg border border-line bg-muted p-2.5 text-caption transition-colors hover:bg-card"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-brand-ink">
                        {rel.reference}
                      </span>
                      <span className="text-caption text-muted-foreground capitalize">
                        {rel.status}
                      </span>
                    </div>
                    <div className="mt-0.5 text-caption text-muted-foreground">
                      {rel.checkIn} to {rel.checkOut}
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>

      {replyModalOpen && (
        <ReplyModal
          enquiry={enquiry}
          hotelName={site.name}
          isOpen={replyModalOpen}
          onClose={() => setReplyModalOpen(false)}
        />
      )}

      {anonymiseOpen && (
        <Dialog
          open={anonymiseOpen}
          onOpenChange={(open) => {
            if (!isAnonymising) setAnonymiseOpen(open);
          }}
        >
          <DialogContent
            size="md"
            showCloseButton={false}
            className="space-y-4 p-6"
          >
            <div className="flex items-start gap-3 text-destructive">
              <AlertCircle className="mt-0.5 size-6 shrink-0" />
              <div>
                <DialogTitle className="font-display text-body font-bold text-foreground">
                  Anonymise Guest Data?
                </DialogTitle>
                <p className="mt-1 text-caption text-muted-foreground">
                  This permanently replaces the guest&apos;s name, email, phone,
                  subject, and message with &quot;Removed&quot; and clears the
                  IP address. This action cannot be undone.
                </p>
              </div>
            </div>

            <div>
              <Label className="mb-1 block text-caption font-semibold">
                Reason for data erasure (required for audit log)
              </Label>
              <>
                <Input
                  id="page-reason"
                  aria-label="reason"
                  aria-invalid={Boolean(
                    form.getFieldState('reason', form.formState).error,
                  )}
                  aria-describedby={
                    form.getFieldState('reason', form.formState).error
                      ? 'page-reason-validation-error'
                      : undefined
                  }
                  type="text"
                  placeholder="e.g. NDPA / GDPR data erasure request"
                  {...form.register('reason')}
                  className="text-caption"
                />
                {form.getFieldState('reason', form.formState).error && (
                  <p
                    id="page-reason-validation-error"
                    role="alert"
                    className="text-caption text-destructive"
                  >
                    {
                      form.getFieldState('reason', form.formState).error
                        ?.message
                    }
                  </p>
                )}
              </>
            </div>

            <div className="flex justify-end gap-2 border-t border-line pt-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setAnonymiseOpen(false)}
                disabled={isAnonymising}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                size="sm"
                onClick={handleAnonymiseSubmit}
                disabled={isAnonymising || !anonymiseReason.trim()}
              >
                {isAnonymising ? 'Anonymising...' : 'Confirm Anonymisation'}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
