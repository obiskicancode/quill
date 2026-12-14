'use client';

import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';

import { adminService } from '@/app/api/services/admin.service';
import { queryKeys } from '@/hooks/services/query-keys';
import type {
  ApproveDeclineInput,
  CancelInput,
  changeDatesInput,
  ChangeDatesQuoteInput,
  EditDetailsInput,
  NoShowInput,
  ReassignRoomInput,
  RecordPaymentInput,
  RefundInput,
  ResendConfirmationInput,
  VerifyTransferInput,
} from '@/types/reservation.types';

export type CancellationPreviewData = Awaited<
  ReturnType<typeof adminService.previewCancellation>
>['data'];

export type ChangeDatesQuoteData = Awaited<
  ReturnType<typeof adminService.quoteChangeDates>
>['data'];

export type AvailableReservationRoomsData = Awaited<
  ReturnType<typeof adminService.getAvailableRooms>
>['data'];

type AvailableRoomsParams = Parameters<
  typeof adminService.getAvailableRooms
>[0];

// Commands return database rows, not the role-filtered reservation detail.
function invalidateRelatedReservationQueries(
  queryClient: QueryClient,
  id: string,
) {
  void queryClient.invalidateQueries({
    queryKey: queryKeys.admin.reservations.lists(),
  });
  void queryClient.invalidateQueries({
    queryKey: queryKeys.admin.reservations.neighbors(id, '').slice(0, 4),
  });
  void queryClient.invalidateQueries({
    queryKey: queryKeys.admin.reservations
      .changeQuote(id, { checkIn: '', checkOut: '' })
      .slice(0, 4),
  });
  void queryClient.invalidateQueries({
    queryKey: queryKeys.admin.reservations.availableRooms('').slice(0, 3),
  });
  void queryClient.invalidateQueries({
    queryKey: queryKeys.admin.calendar.all,
  });
  void queryClient.invalidateQueries({
    queryKey: queryKeys.admin.dashboard.all,
  });
  void queryClient.invalidateQueries({
    queryKey: queryKeys.admin.payments.all,
  });
}

export function useCancellationPreview(id: string, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.admin.reservations.cancellationPreview(id),
    queryFn: async (): Promise<CancellationPreviewData> => {
      const response = await adminService.previewCancellation(id);
      return response.data;
    },
    enabled,
    staleTime: 0,
  });
}

export function useChangeDatesQuote(
  id: string,
  input: ChangeDatesQuoteInput,
  enabled: boolean,
) {
  return useQuery({
    queryKey: queryKeys.admin.reservations.changeQuote(id, input),
    queryFn: async (): Promise<ChangeDatesQuoteData> => {
      const response = await adminService.quoteChangeDates(id, input);
      return response.data;
    },
    enabled,
    staleTime: 0,
  });
}

function availableRoomsQueryString(params: AvailableRoomsParams) {
  return new URLSearchParams({
    roomTypeId: params.roomTypeId,
    checkIn: params.checkIn,
    checkOut: params.checkOut,
    ...(params.excludeReservationId
      ? { excludeReservationId: params.excludeReservationId }
      : {}),
  }).toString();
}

export function useAvailableReservationRooms(
  params: AvailableRoomsParams,
  enabled: boolean,
) {
  return useQuery({
    queryKey: queryKeys.admin.reservations.availableRooms(
      availableRoomsQueryString(params),
    ),
    queryFn: async (): Promise<AvailableReservationRoomsData> => {
      const response = await adminService.getAvailableRooms(params);
      return response.data;
    },
    enabled,
    staleTime: 0,
  });
}

export function useApproveDeclineReservation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      body,
    }: {
      id: string;
      body: ApproveDeclineInput;
    }) => {
      if (body.action === 'approve') {
        await adminService.approveReservation(id, body);
      } else {
        await adminService.declineReservation(id, body);
      }
    },
    onSuccess: (_data, { id }) =>
      invalidateRelatedReservationQueries(queryClient, id),
  });
}

export function useCancelReservation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, body }: { id: string; body: CancelInput }) => {
      await adminService.cancelReservation(id, body);
    },
    onSuccess: (_data, { id }) =>
      invalidateRelatedReservationQueries(queryClient, id),
  });
}

export function useChangeReservationDates() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      body,
    }: {
      id: string;
      body: changeDatesInput;
    }) => {
      await adminService.changeDates(id, body);
    },
    onSuccess: (_data, { id }) =>
      invalidateRelatedReservationQueries(queryClient, id),
  });
}

export function useUpdateReservationDetails() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      body,
    }: {
      id: string;
      body: EditDetailsInput;
    }) => {
      await adminService.updateDetails(id, body);
    },
    onSuccess: (_data, { id }) =>
      invalidateRelatedReservationQueries(queryClient, id),
  });
}

export function useMarkReservationNoShow() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, body }: { id: string; body: NoShowInput }) => {
      await adminService.markNoShow(id, body);
    },
    onSuccess: (_data, { id }) =>
      invalidateRelatedReservationQueries(queryClient, id),
  });
}

export function useReassignReservationRoom() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      body,
    }: {
      id: string;
      body: ReassignRoomInput;
    }) => {
      await adminService.reassignRoom(id, body);
    },
    onSuccess: (_data, { id }) =>
      invalidateRelatedReservationQueries(queryClient, id),
  });
}

export function useRecordReservationPayment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      body,
    }: {
      id: string;
      body: RecordPaymentInput;
    }) => {
      await adminService.recordPayment(id, body);
    },
    onSuccess: (_data, { id }) =>
      invalidateRelatedReservationQueries(queryClient, id),
  });
}

export function useIssueReservationRefund() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, body }: { id: string; body: RefundInput }) => {
      await adminService.issueRefund(id, body);
    },
    onSuccess: (_data, { id }) =>
      invalidateRelatedReservationQueries(queryClient, id),
  });
}

export function useVerifyReservationTransfer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      paymentId,
      body,
    }: {
      id: string;
      paymentId: string;
      body: VerifyTransferInput;
    }) => {
      if (body.action === 'verify') {
        await adminService.verifyTransfer(id, paymentId, body);
      } else {
        await adminService.rejectTransfer(id, paymentId, body);
      }
    },
    onSuccess: (_data, { id }) =>
      invalidateRelatedReservationQueries(queryClient, id),
  });
}

export function useResendReservationConfirmation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      body,
    }: {
      id: string;
      body: ResendConfirmationInput;
    }) => {
      await adminService.resendConfirmation(id, body);
    },
    onSuccess: (_data, { id }) =>
      invalidateRelatedReservationQueries(queryClient, id),
  });
}
