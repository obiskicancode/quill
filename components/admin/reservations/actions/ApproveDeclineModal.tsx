'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Check, X } from 'lucide-react';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import type { z } from 'zod';

import { ServiceError } from '@/app/api/services/base.service';
import { Button } from '@/components/ui/button';
import { Field, inputClass } from '@/components/ui/form-field';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Textarea } from '@/components/ui/textarea';
import { ERROR_CODES } from '@/constants/error-codes';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import { SUCCESS_MESSAGES } from '@/constants/success-messages';
import { useApproveDeclineReservation } from '@/hooks/services/admin/use-reservations';
import { applyServerFieldErrors } from '@/lib/forms/server-errors';
import { cn } from '@/lib/utils';
import { approveDeclineSchema } from '@/schemas/reservation.schema';
import type { ReservationDetail } from '@/types/reservation.types';

import { ActionModal } from './ActionModal';

const approveDeclineFormSchema = approveDeclineSchema
  .omit({ version: true, idempotencyKey: true })
  .superRefine((value, ctx) => {
    if (
      value.action === 'decline' &&
      (!value.reason || value.reason.trim().length < 3)
    ) {
      ctx.addIssue({
        code: ERROR_CODES.VALIDATION_CUSTOM,
        path: ['reason'],
        message: ERROR_MESSAGES.DECLINE_REASON_REQUIRED,
      });
    }
  });

type ApproveDeclineFormInput = z.input<typeof approveDeclineFormSchema>;
type ApproveDeclineFormOutput = z.output<typeof approveDeclineFormSchema>;

const DECISION_LABEL_ID = 'approve-decline-decision';

const DECISIONS = [
  {
    value: 'approve',
    label: 'Approve booking',
    icon: Check,
    cardClass: 'border-success bg-success/10 ring-1 ring-success',
    itemClass: 'data-checked:border-success data-checked:bg-success',
  },
  {
    value: 'decline',
    label: 'Decline request',
    icon: X,
    cardClass: 'border-destructive bg-destructive/10 ring-1 ring-destructive',
    itemClass: 'data-checked:border-destructive data-checked:bg-destructive',
  },
] as const;

interface ApproveDeclineModalProps {
  open: boolean;
  onClose: () => void;
  reservation: ReservationDetail;
  onReviewCancellation?: () => void;
  initialAction?: 'approve' | 'decline';
  onSuccess: (message: string) => void;
  onRefresh: () => void;
}

export function ApproveDeclineModal({
  open,
  onClose,
  reservation,
  onReviewCancellation,
  initialAction = 'approve',
  onSuccess,
  onRefresh,
}: ApproveDeclineModalProps) {
  const approveDecline = useApproveDeclineReservation();
  const form = useForm<
    ApproveDeclineFormInput,
    unknown,
    ApproveDeclineFormOutput
  >({
    resolver: zodResolver(approveDeclineFormSchema),
    defaultValues: {
      action: initialAction,
      reason: '',
    },
    mode: 'onBlur',
  });
  const {
    clearErrors,
    control,
    formState: { errors, isSubmitting },
    register,
    setError: setFieldError,
    setValue,
  } = form;
  const action = useWatch({ control, name: 'action' });
  const paidDecline =
    action === 'decline' &&
    reservation.amountPaidMinor > reservation.amountRefundedMinor;
  const busy = isSubmitting || approveDecline.isPending;
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (input: ApproveDeclineFormOutput) => {
    if (paidDecline) return;
    setError(null);

    try {
      await approveDecline.mutateAsync({
        id: reservation.id,
        body: {
          action: input.action,
          reason: input.reason?.trim() || undefined,
          version: reservation.updatedAt,
          idempotencyKey: crypto.randomUUID(),
        },
      });

      onSuccess(
        input.action === 'approve'
          ? SUCCESS_MESSAGES.RESERVATION_APPROVED
          : SUCCESS_MESSAGES.RESERVATION_DECLINED,
      );
      onClose();
    } catch (caught) {
      setError(
        caught instanceof ServiceError
          ? caught.message
          : caught instanceof Error
            ? caught.message
            : ERROR_MESSAGES.FAILED_TO_PROCESS_APPROVAL,
      );
      applyServerFieldErrors(setFieldError, caught);
    }
  };

  return (
    <ActionModal
      open={open}
      onClose={onClose}
      title={
        action === 'approve' ? 'Approve Reservation' : 'Decline Reservation'
      }
      description={`Review manual booking request for ${reservation.guestName} (${reservation.reference}).`}
      error={error}
      onRefresh={onRefresh}
    >
      <form
        noValidate
        onSubmit={form.handleSubmit(onSubmit)}
        className="space-y-4"
      >
        <div className="space-y-2">
          <p id={DECISION_LABEL_ID} className="font-semibold">
            Decision
          </p>
          <RadioGroup
            value={action}
            onValueChange={(val) => {
              const next = val === 'decline' ? 'decline' : 'approve';
              setValue('action', next);
              if (next === 'approve') clearErrors('reason');
            }}
            aria-labelledby={DECISION_LABEL_ID}
            disabled={busy}
            className="gap-2 sm:grid-cols-2"
          >
            {DECISIONS.map((decision) => {
              const selected = action === decision.value;
              const Icon = decision.icon;
              return (
                <Label
                  key={decision.value}
                  htmlFor={`${DECISION_LABEL_ID}-${decision.value}`}
                  className={cn(
                    'flex min-h-11 cursor-pointer items-center gap-2.5 rounded-control border px-3 py-2 font-semibold transition-colors',
                    selected
                      ? decision.cardClass
                      : 'border-line bg-card hover:bg-paper',
                    busy && 'cursor-not-allowed opacity-60',
                  )}
                >
                  <RadioGroupItem
                    value={decision.value}
                    id={`${DECISION_LABEL_ID}-${decision.value}`}
                    disabled={busy}
                    className={decision.itemClass}
                  />
                  <Icon className="size-4" aria-hidden="true" />
                  <span>{decision.label}</span>
                </Label>
              );
            })}
          </RadioGroup>
        </div>

        <div className="space-y-1 rounded-control border border-line bg-muted p-3 text-small">
          <p>
            <span className="text-muted-foreground">Room:</span>{' '}
            {reservation.roomTypeName} (Room {reservation.roomNumber})
          </p>
          <p>
            <span className="text-muted-foreground">Dates:</span>{' '}
            {reservation.checkIn} to {reservation.checkOut} (
            {reservation.nights} nights)
          </p>
          <p>
            <span className="text-muted-foreground">Guests:</span>{' '}
            {reservation.adults} Adults
            {reservation.children > 0
              ? `, ${reservation.children} Children`
              : ''}
          </p>
        </div>

        {action === 'approve' ? (
          <p className="text-small text-muted-foreground">
            Approving moves this reservation to <strong>Confirmed</strong>{' '}
            status and sends confirmation to{' '}
            <strong>{reservation.guestEmail || 'the guest'}</strong> with
            payment instructions.
          </p>
        ) : paidDecline ? (
          <p className="text-small text-muted-foreground">
            {ERROR_MESSAGES.PAID_DECLINE_REQUIRES_CANCELLATION}
          </p>
        ) : (
          <Field
            id="decline-reason"
            label="Decline Reason *"
            error={errors.reason?.message}
            hint="Declining cancels the booking and frees the assigned room immediately."
          >
            {(a) => (
              <Textarea
                {...a}
                {...register('reason')}
                rows={3}
                disabled={busy}
                placeholder="e.g. Hotel fully committed for private event, maintenance shutdown..."
                className={inputClass(errors.reason?.message)}
              />
            )}
          </Field>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line pt-3">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onClose}
            disabled={busy}
          >
            Cancel
          </Button>
          {paidDecline && onReviewCancellation && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onReviewCancellation}
            >
              Review cancellation and refund
            </Button>
          )}
          <Button
            type="submit"
            disabled={paidDecline}
            variant={action === 'approve' ? 'primary' : 'destructive'}
            size="sm"
            loading={busy}
          >
            {action === 'approve'
              ? 'Confirm approval'
              : 'Decline & release room'}
          </Button>
        </div>
      </form>
    </ActionModal>
  );
}
