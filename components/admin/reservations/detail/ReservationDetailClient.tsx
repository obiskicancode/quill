'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
} from 'lucide-react';
import { useState } from 'react';

import { AdminError, AdminLoading } from '@/components/admin/AdminStates';
import { Alert, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import {
  useReservationDetail,
  useReservationNeighbors,
} from '@/hooks/services/admin/use-reservations-data';
import { isPendingBankTransfer } from '@/lib/reservations/payment-state';
import type { AdminRole, Permission } from '@/types/auth.types';
import type {
  ReservationDetail,
  ReservationPaymentItem,
} from '@/types/reservation.types';

import { ApproveDeclineModal } from '../actions/ApproveDeclineModal';
import { CancelModal } from '../actions/CancelModal';
import { ChangeDatesModal } from '../actions/ChangeDatesModal';
import { EditDetailsModal } from '../actions/EditDetailsModal';
import { MarkNoShowModal } from '../actions/MarkNoShowModal';
import { ReassignRoomModal } from '../actions/ReassignRoomModal';
import { RecordPaymentModal } from '../actions/RecordPaymentModal';
import { RefundModal } from '../actions/RefundModal';
import { ResendConfirmationModal } from '../actions/ResendConfirmationModal';
import { VerifyTransferModal } from '../actions/VerifyTransferModal';
import { AuditLogCard } from './AuditLogCard';
import { DepartureCard } from './DepartureCard';
import { GuestInfoCard } from './GuestInfoCard';
import { NotificationsCard } from './NotificationsCard';
import { PaymentsPanel } from './PaymentsPanel';
import { PolicySnapshotCard } from './PolicySnapshotCard';
import { PriceBreakdownCard } from './PriceBreakdownCard';
import { RatesAndExtrasCard } from './RatesAndExtrasCard';
import { ReservationAlerts } from './ReservationAlerts';
import { ReservationDetailHeader } from './ReservationDetailHeader';
import { StayInfoCard } from './StayInfoCard';
import { TimelineCard } from './TimelineCard';

type ActiveModal =
  | null
  | 'edit'
  | 'change_dates'
  | 'reassign_room'
  | 'record_payment'
  | 'cancel'
  | 'no_show'
  | 'resend'
  | { type: 'verify_transfer'; payment: ReservationPaymentItem }
  | { type: 'refund'; payment: ReservationPaymentItem }
  | { type: 'approve_decline'; initialAction: 'approve' | 'decline' };

interface ReservationDetailClientProps {
  initialDetail: ReservationDetail | null;
  reservationId: string;
  role: AdminRole;
  permissions: readonly Permission[];
}

/**
 * Reservation detail coordinator: loads the record, exposes role-gated actions
 * and keeps the detail and list queries in sync after mutations.
 */
export function ReservationDetailClient({
  initialDetail,
  reservationId,
  role,
}: ReservationDetailClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [appliedDetail, setAppliedDetail] = useState<ReservationDetail | null>(
    initialDetail,
  );
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [actionRefreshFailed, setActionRefreshFailed] = useState(false);

  const detailQuery = useReservationDetail(reservationId, initialDetail);
  const neighborsQuery = useReservationNeighbors(
    reservationId,
    searchParams.toString(),
  );

  const latestDetail = detailQuery.data ?? null;
  const hasNewerVersion = Boolean(
    latestDetail &&
    appliedDetail &&
    latestDetail.updatedAt !== appliedDetail.updatedAt,
  );
  const detail = hasNewerVersion
    ? appliedDetail
    : (latestDetail ?? appliedDetail);
  const neighbors = neighborsQuery.data ?? { prevId: null, nextId: null };
  const isLoading = detailQuery.isPending;
  const error = detailQuery.error
    ? detailQuery.error instanceof Error
      ? detailQuery.error.message
      : ERROR_MESSAGES.FAILED_TO_LOAD_BOOKING
    : null;

  const loadDetail = () => {
    void detailQuery.refetch();
  };

  const handleApplyUpdate = () => {
    setAppliedDetail(latestDetail ?? appliedDetail);
    void detailQuery.refetch();
  };

  const refreshAfterAction = async () => {
    setActionRefreshFailed(false);
    const result = await detailQuery.refetch();
    if (result.isError || !result.data) {
      setActionRefreshFailed(true);
      return;
    }
    setAppliedDetail(result.data);
  };

  const handleActionSuccess = (message?: string) => {
    if (message) {
      toast.add({ title: message, type: 'success' });
    }
    // Apply the full record returned by GET, never the command response.
    void refreshAfterAction();
  };

  const query = searchParams.toString();
  const querySuffix = query ? `?${query}` : '';
  const backUrl = `/admin/reservations${querySuffix}`;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
        <Link
          href={backUrl}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-control px-2.5 text-small font-semibold text-muted-foreground hover:bg-paper hover:text-ink"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          <span>Back to reservations</span>
        </Link>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={!neighbors.prevId}
            onClick={() => {
              if (neighbors.prevId) {
                router.push(
                  `/admin/reservations/${neighbors.prevId}${querySuffix}`,
                );
              }
            }}
            icon={<ChevronLeft className="size-4" aria-hidden="true" />}
          >
            Previous
          </Button>

          <Button
            variant="secondary"
            size="sm"
            disabled={!neighbors.nextId}
            onClick={() => {
              if (neighbors.nextId) {
                router.push(
                  `/admin/reservations/${neighbors.nextId}?${searchParams.toString()}`,
                );
              }
            }}
          >
            <span>Next</span>
            <ChevronRight className="ml-1 size-4" aria-hidden="true" />
          </Button>
        </div>
      </div>

      {actionRefreshFailed && (
        <Alert
          variant="brand"
          role="status"
          className="sm:grid-cols-[auto_1fr_auto] sm:items-center"
        >
          <AlertTriangle aria-hidden="true" />
          <AlertTitle className="font-semibold">
            The change was saved, but the latest reservation could not be
            loaded.
          </AlertTitle>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void refreshAfterAction()}
          >
            <RefreshCw aria-hidden="true" />
            <span>Retry refresh</span>
          </Button>
        </Alert>
      )}

      {hasNewerVersion && !actionRefreshFailed && (
        <Alert
          variant="brand"
          role="status"
          className="sm:grid-cols-[auto_1fr_auto] sm:items-center"
        >
          <AlertTriangle aria-hidden="true" />
          <AlertTitle className="font-semibold">
            This reservation was updated in another session.
          </AlertTitle>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleApplyUpdate}
          >
            <RefreshCw aria-hidden="true" />
            <span>Refresh latest version</span>
          </Button>
        </Alert>
      )}

      {isLoading && !detail ? (
        <AdminLoading label="Loading reservation details…" />
      ) : error && !detail ? (
        <AdminError
          message={error}
          action={
            <Button variant="secondary" size="sm" onClick={() => loadDetail()}>
              Retry
            </Button>
          }
        />
      ) : detail ? (
        <div className="space-y-6">
          <ReservationDetailHeader
            reservation={detail}
            onAction={(action) => setActiveModal(action)}
          />

          <ReservationAlerts
            alerts={detail.alerts}
            cancellationReason={detail.cancellationReason}
            status={detail.status}
            approvalReason={detail.allowedActions.approve.reason}
            onReviewCancellation={
              detail.allowedActions.cancel.allowed &&
              detail.amountPaidMinor > detail.amountRefundedMinor
                ? () => setActiveModal('cancel')
                : undefined
            }
            onApprove={
              detail.allowedActions.approve.allowed
                ? () =>
                    setActiveModal({
                      type: 'approve_decline',
                      initialAction: 'approve',
                    })
                : undefined
            }
            onDecline={
              detail.allowedActions.decline.allowed
                ? () =>
                    setActiveModal({
                      type: 'approve_decline',
                      initialAction: 'decline',
                    })
                : undefined
            }
            onVerifyTransfer={
              detail.allowedActions.verify_bank_transfer.allowed
                ? () => {
                    const pendingTransfer = detail.payments?.find(
                      isPendingBankTransfer,
                    );
                    if (pendingTransfer) {
                      setActiveModal({
                        type: 'verify_transfer',
                        payment: pendingTransfer,
                      });
                    }
                  }
                : undefined
            }
          />

          <div className="grid grid-cols-1 gap-6 [overflow-wrap:anywhere] lg:grid-cols-2">
            <div className="space-y-6">
              <StayInfoCard reservation={detail} />
              {(detail.status === 'checked_in' || detail.departure) && (
                <DepartureCard
                  stay={detail}
                  manager={role === 'owner' || role === 'manager'}
                  done={() => handleActionSuccess('Checked out')}
                />
              )}
              <GuestInfoCard reservation={detail} />
              <RatesAndExtrasCard reservation={detail} />
              <PriceBreakdownCard reservation={detail} />
            </div>

            <div className="space-y-6">
              <TimelineCard history={detail.statusHistory} />
              <PaymentsPanel
                payments={detail.payments}
                reservationId={detail.id}
                canRefund={detail.allowedActions.refund.allowed}
                canVerifyTransfer={
                  detail.allowedActions.verify_bank_transfer.allowed
                }
                onVerifyTransfer={(payment) =>
                  setActiveModal({ type: 'verify_transfer', payment })
                }
                onRefund={(payment) =>
                  setActiveModal({ type: 'refund', payment })
                }
              />
              <PolicySnapshotCard policy={detail.policySnapshot} />
              <NotificationsCard notifications={detail.notifications} />
              <AuditLogCard auditLogs={detail.auditLogs} />
            </div>
          </div>

          {activeModal === 'edit' && (
            <EditDetailsModal
              open={activeModal === 'edit'}
              onClose={() => setActiveModal(null)}
              reservation={detail}
              onSuccess={handleActionSuccess}
              onRefresh={() => loadDetail()}
            />
          )}

          {activeModal === 'reassign_room' && (
            <ReassignRoomModal
              open={activeModal === 'reassign_room'}
              onClose={() => setActiveModal(null)}
              reservation={detail}
              onSuccess={handleActionSuccess}
              onRefresh={() => loadDetail()}
            />
          )}

          {activeModal === 'change_dates' && (
            <ChangeDatesModal
              open={activeModal === 'change_dates'}
              onClose={() => setActiveModal(null)}
              reservation={detail}
              onSuccess={handleActionSuccess}
              onRefresh={() => loadDetail()}
            />
          )}

          {activeModal === 'record_payment' && (
            <RecordPaymentModal
              open={activeModal === 'record_payment'}
              onClose={() => setActiveModal(null)}
              reservation={detail}
              onSuccess={handleActionSuccess}
              onRefresh={() => loadDetail()}
            />
          )}

          {activeModal === 'cancel' && (
            <CancelModal
              open={activeModal === 'cancel'}
              onClose={() => setActiveModal(null)}
              reservation={detail}
              onSuccess={handleActionSuccess}
              onRefresh={() => loadDetail()}
            />
          )}

          {activeModal === 'no_show' && (
            <MarkNoShowModal
              open={activeModal === 'no_show'}
              onClose={() => setActiveModal(null)}
              reservation={detail}
              onSuccess={handleActionSuccess}
              onRefresh={() => loadDetail()}
            />
          )}

          {activeModal === 'resend' && (
            <ResendConfirmationModal
              open={activeModal === 'resend'}
              onClose={() => setActiveModal(null)}
              reservation={detail}
              onSuccess={() => handleActionSuccess()}
              onRefresh={() => loadDetail()}
            />
          )}

          {typeof activeModal === 'object' &&
            activeModal?.type === 'verify_transfer' && (
              <VerifyTransferModal
                open={Boolean(activeModal)}
                onClose={() => setActiveModal(null)}
                reservation={detail}
                payment={activeModal.payment}
                onSuccess={handleActionSuccess}
                onRefresh={() => loadDetail()}
              />
            )}

          {typeof activeModal === 'object' &&
            activeModal?.type === 'refund' && (
              <RefundModal
                open={Boolean(activeModal)}
                onClose={() => setActiveModal(null)}
                reservation={detail}
                payment={activeModal.payment}
                onSuccess={handleActionSuccess}
                onRefresh={() => loadDetail()}
              />
            )}

          {typeof activeModal === 'object' &&
            activeModal?.type === 'approve_decline' && (
              <ApproveDeclineModal
                open={Boolean(activeModal)}
                onClose={() => setActiveModal(null)}
                reservation={detail}
                initialAction={activeModal.initialAction}
                onSuccess={handleActionSuccess}
                onRefresh={() => loadDetail()}
              />
            )}
        </div>
      ) : null}
    </div>
  );
}
