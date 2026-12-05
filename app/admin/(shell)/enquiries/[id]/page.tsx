'use client';

import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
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

import { adminService } from '@/app/api/services/admin.service';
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
import {
  useEnquiry,
  useEnquiryNeighbors,
  useEnquiryStaff,
} from '@/hooks/services/admin/use-enquiries';
import { useSite } from '@/providers/site.provider';

export default function EnquiryDetailPage() {
  const site = useSite();
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const id = params.id as string;

  const {
    data: enquiry,
    isPending: isLoading,
    error: detailError,
    refetch: loadEnquiryDetail,
  } = useEnquiry(id);
  const { data: neighbors } = useEnquiryNeighbors(id, searchParams.toString());
  const { data: staffMembers = [] } = useEnquiryStaff();
  const error = detailError?.message;

  // Reply modal
  const [replyModalOpen, setReplyModalOpen] = useState(false);

  // Anonymise modal
  const [anonymiseOpen, setAnonymiseOpen] = useState(false);
  const [anonymiseReason, setAnonymiseReason] = useState('');
  const [isAnonymising, setIsAnonymising] = useState(false);

  async function handleUpdateStatus(
    newStatus: 'new' | 'replied' | 'converted' | 'closed',
  ) {
    if (!enquiry) return;
    try {
      await adminService.updateEnquiry(enquiry.id, {
        status: newStatus,
        version: enquiry.updatedAt,
      });

      toast.add({
        title: 'Status updated',
        description: `Enquiry marked as ${newStatus}.`,
        type: 'success',
      });
      loadEnquiryDetail();
    } catch (err: unknown) {
      toast.add({
        title: 'Update failed',
        description:
          err instanceof Error ? err.message : 'Error updating status',
        type: 'error',
      });
    }
  }

  async function handleAssign(staffUserId: string | null) {
    if (!enquiry) return;
    try {
      await adminService.updateEnquiry(enquiry.id, {
        assignedTo: staffUserId,
        version: enquiry.updatedAt,
      });

      toast.add({
        title: 'Assignee updated',
        description: staffUserId
          ? 'Staff member assigned.'
          : 'Enquiry marked as unassigned.',
        type: 'success',
      });
      loadEnquiryDetail();
    } catch (err: unknown) {
      toast.add({
        title: 'Assignment failed',
        description:
          err instanceof Error ? err.message : 'Error assigning staff',
        type: 'error',
      });
    }
  }

  async function handleToggleSpam(isSpam: boolean) {
    if (!enquiry) return;
    try {
      await adminService.updateEnquiry(enquiry.id, {
        isSpam,
        version: enquiry.updatedAt,
      });

      toast.add({
        title: isSpam ? 'Marked as spam' : 'Marked as not spam',
        description: isSpam
          ? 'Enquiry moved to spam tab.'
          : 'Enquiry restored to active inbox.',
        type: 'success',
      });
      loadEnquiryDetail();
    } catch (err: unknown) {
      toast.add({
        title: 'Error',
        description:
          err instanceof Error ? err.message : 'Error updating spam flag',
        type: 'error',
      });
    }
  }

  async function handleAnonymiseSubmit() {
    if (!enquiry || !anonymiseReason.trim()) return;
    setIsAnonymising(true);
    try {
      await adminService.anonymiseEnquiry(enquiry.id, {
        reason: anonymiseReason.trim(),
        version: enquiry.updatedAt,
      });

      toast.add({
        title: 'Guest details anonymised',
        description:
          'Personal data permanently removed for privacy compliance.',
        type: 'success',
      });
      setAnonymiseOpen(false);
      loadEnquiryDetail();
    } catch (err: unknown) {
      toast.add({
        title: 'Anonymisation failed',
        description:
          err instanceof Error ? err.message : 'Error anonymising data',
        type: 'error',
      });
    } finally {
      setIsAnonymising(false);
    }
  }

  function handleConvertToBooking() {
    if (!enquiry) return;

    if (enquiry.isSpam) {
      toast.add({
        title: 'Conversion blocked',
        description: 'Spam enquiries cannot be converted to bookings.',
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
        title: 'Cannot convert',
        description: 'Enquiry lacks usable contact details for guest booking.',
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
          {error || 'Enquiry Not Found'}
        </h2>
        <p className="text-xs text-muted-foreground">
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
      {/* Top Navigation & Neighbor Links */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
        <Link
          href={`/admin/enquiries?${searchParams.toString()}`}
          className="inline-flex items-center gap-1.5 font-semibold text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Back to enquiries
        </Link>

        {neighbors && (
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-muted-foreground">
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

      {/* Header Card */}
      <Card className="space-y-4 border-line bg-card p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-display text-h2 font-bold text-foreground">
                {enquiry.name}
              </h1>
              <span className="rounded-full border border-line bg-muted px-2.5 py-0.5 text-xs font-semibold capitalize">
                {enquiry.type}
              </span>
              <EnquiryStatusBadge
                status={enquiry.status}
                isOverdue={enquiry.isOverdue}
              />
            </div>

            <p className="text-xs text-muted-foreground">
              Received on{' '}
              {new Date(enquiry.createdAt).toLocaleString('en-GB', {
                dateStyle: 'medium',
                timeStyle: 'short',
              })}
            </p>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="primary"
              size="sm"
              onClick={() => setReplyModalOpen(true)}
              className="h-8 gap-1.5 text-xs font-semibold"
            >
              <Send className="size-3.5" />
              Reply
            </Button>

            {isConverted ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={handleConvertToBooking}
                className="h-8 gap-1.5 border-purple-300 bg-purple-50 text-xs font-semibold text-purple-700 dark:border-purple-800 dark:bg-purple-950/30"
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
                className="h-8 gap-1.5 text-xs font-semibold"
              >
                <Sparkles className="size-3.5 text-brand" />
                Convert to Booking
              </Button>
            )}

            {isClosed ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleUpdateStatus('new')}
                className="h-8 text-xs"
              >
                Reopen
              </Button>
            ) : !isConverted ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleUpdateStatus('closed')}
                className="h-8 text-xs"
              >
                Close
              </Button>
            ) : null}

            {enquiry.isSpam ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => handleToggleSpam(false)}
                className="h-8 text-xs text-emerald-600 hover:bg-emerald-50"
              >
                Not Spam
              </Button>
            ) : (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => handleToggleSpam(true)}
                className="h-8 text-xs text-destructive hover:bg-destructive/10"
              >
                <ShieldAlert className="mr-1 size-3.5" />
                Spam
              </Button>
            )}

            {/* Anonymise (Owner only data erasure) */}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setAnonymiseOpen(true)}
              className="h-8 text-xs text-muted-foreground hover:text-foreground"
            >
              Anonymise
            </Button>
          </div>
        </div>

        {/* Assignee Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3 text-xs">
          <div className="flex items-center gap-2">
            <User className="size-3.5 text-muted-foreground" />
            <span className="text-muted-foreground">Assigned staff:</span>
            <Select
              value={enquiry.assignedTo?.id || 'unassigned'}
              onValueChange={(val) =>
                handleAssign(val === 'unassigned' ? null : val)
              }
            >
              <SelectTrigger className="h-7 w-[180px] text-xs">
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
            <div className="flex items-center gap-2 rounded-md border border-purple-200 bg-purple-50 px-3 py-1 text-purple-900 dark:border-purple-800 dark:bg-purple-950/30 dark:text-purple-300">
              <CheckCircle className="size-3.5 text-purple-600" />
              <span>
                Linked Reservation:{' '}
                <Link
                  href={`/admin/reservations/${enquiry.convertedReservation.id}`}
                  className="font-bold underline hover:text-purple-950"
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

      {/* Main Two-Column Layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left Column: Message, Request Breakdown, Live Availability, Timeline */}
        <div className="space-y-6 lg:col-span-2">
          {/* Original Message Card */}
          <Card className="space-y-3 border-line bg-card p-5 shadow-sm">
            <h2 className="font-display text-sm font-bold text-foreground">
              {enquiry.subject || 'Enquiry Message'}
            </h2>
            <div className="rounded-lg border border-line bg-muted p-4">
              <p className="font-sans text-xs leading-relaxed break-words whitespace-pre-wrap text-foreground">
                {enquiry.message}
              </p>
            </div>
          </Card>

          {/* Requested Stay Details */}
          {enquiry.checkIn && enquiry.checkOut && (
            <Card className="space-y-3 border-line bg-card p-4 shadow-sm">
              <h3 className="font-display text-sm font-bold text-foreground">
                Requested Stay Details
              </h3>
              <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                <div className="rounded border border-line bg-muted p-2.5">
                  <span className="block text-caption text-muted-foreground">
                    Check-in
                  </span>
                  <span className="font-semibold text-foreground">
                    {enquiry.checkIn}
                  </span>
                </div>
                <div className="rounded border border-line bg-muted p-2.5">
                  <span className="block text-caption text-muted-foreground">
                    Check-out
                  </span>
                  <span className="font-semibold text-foreground">
                    {enquiry.checkOut}
                  </span>
                </div>
                <div className="rounded border border-line bg-muted p-2.5">
                  <span className="block text-caption text-muted-foreground">
                    Duration
                  </span>
                  <span className="font-semibold text-foreground">
                    {enquiry.nights} night(s)
                  </span>
                </div>
                <div className="rounded border border-line bg-muted p-2.5">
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

          {/* Live Availability Card (Asynchronous, never blocks page) */}
          <AvailabilityCard
            enquiryId={enquiry.id}
            hasDates={Boolean(enquiry.checkIn && enquiry.checkOut)}
          />

          {/* Unified Conversation Timeline & Staff Notes */}
          <ConversationTimeline
            enquiryId={enquiry.id}
            timeline={enquiry.timeline}
            onNoteAdded={loadEnquiryDetail}
          />
        </div>

        {/* Right Column: Contact Card, Related Enquiries, Related Reservations */}
        <div className="space-y-6">
          {/* Guest Contact Card */}
          <Card className="space-y-4 border-line bg-card p-5 shadow-sm">
            <h3 className="border-b border-line pb-2 font-display text-sm font-bold text-foreground">
              Guest Contact Details
            </h3>

            <div className="space-y-3 text-xs">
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
                    className="truncate font-medium text-brand hover:underline"
                  >
                    {enquiry.email}
                  </a>
                  {enquiry.email !== 'Removed' && (
                    <button
                      type="button"
                      onClick={() =>
                        copyToClipboard(enquiry.email, 'Email address')
                      }
                      className="p-1 text-muted-foreground hover:text-foreground"
                      title="Copy email"
                    >
                      <Copy className="size-3" />
                    </button>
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
                      className="font-medium text-brand hover:underline"
                    >
                      {enquiry.phone}
                    </a>
                    <div className="flex items-center gap-1">
                      <a
                        href={`https://wa.me/${enquiry.phone.replace(/[^0-9]/g, '')}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1 text-emerald-600 hover:text-emerald-700"
                        title="Open WhatsApp"
                      >
                        <MessageSquare className="size-3" />
                      </a>
                      <button
                        type="button"
                        onClick={() =>
                          copyToClipboard(enquiry.phone!, 'Phone number')
                        }
                        className="p-1 text-muted-foreground hover:text-foreground"
                        title="Copy phone"
                      >
                        <Copy className="size-3" />
                      </button>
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
                  <span className="font-mono text-[11px] text-foreground">
                    {enquiry.ipAddress}
                  </span>
                </div>
              )}
            </div>
          </Card>

          {/* Related Enquiries */}
          <Card className="space-y-3 border-line bg-card p-5 shadow-sm">
            <h3 className="border-b border-line pb-2 font-display text-sm font-bold text-foreground">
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
                    className="hover:bg-surface block rounded-lg border border-line bg-muted p-2.5 text-xs transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-medium text-foreground">
                        {rel.subject || `${rel.type} enquiry`}
                      </span>
                      <span className="text-[10px] text-muted-foreground capitalize">
                        {rel.status}
                      </span>
                    </div>
                    <time
                      dateTime={rel.createdAt}
                      className="mt-1 block text-[10px] text-muted-foreground"
                    >
                      {new Date(rel.createdAt).toLocaleDateString('en-GB')}
                    </time>
                  </Link>
                ))}
              </div>
            )}
          </Card>

          {/* Related Reservations */}
          <Card className="space-y-3 border-line bg-card p-5 shadow-sm">
            <h3 className="border-b border-line pb-2 font-display text-sm font-bold text-foreground">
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
                    className="hover:bg-surface block rounded-lg border border-line bg-muted p-2.5 text-xs transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-brand">
                        {rel.reference}
                      </span>
                      <span className="text-[10px] text-muted-foreground capitalize">
                        {rel.status}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-muted-foreground">
                      {rel.checkIn} to {rel.checkOut}
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* Reply Modal */}
      {replyModalOpen && (
        <ReplyModal
          enquiry={enquiry}
          hotelName={site.name}
          isOpen={replyModalOpen}
          onClose={() => setReplyModalOpen(false)}
          onReplySuccess={loadEnquiryDetail}
        />
      )}

      {/* Anonymise Confirmation Dialog (Owner only) */}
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
                <DialogTitle className="font-display text-base font-bold text-foreground">
                  Anonymise Guest Data?
                </DialogTitle>
                <p className="mt-1 text-xs text-muted-foreground">
                  This permanently replaces the guest&apos;s name, email, phone,
                  subject, and message with &quot;Removed&quot; and clears the
                  IP address. This action cannot be undone.
                </p>
              </div>
            </div>

            <div>
              <Label className="mb-1 block text-xs font-semibold">
                Reason for data erasure (required for audit log)
              </Label>
              <Input
                type="text"
                placeholder="e.g. NDPA / GDPR data erasure request"
                value={anonymiseReason}
                onChange={(e) => setAnonymiseReason(e.target.value)}
                className="text-xs"
              />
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
