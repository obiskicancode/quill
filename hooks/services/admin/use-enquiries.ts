'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { adminService } from '@/app/api/services/admin.service';
import { queryKeys } from '@/hooks/services/query-keys';

/** Badge count of enquiries still waiting for a first reply. */
export function useNewEnquiryCount(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.admin.enquiries.newCount(),
    queryFn: async () => {
      const response = await adminService.getNewEnquiryCount();
      return response.data.count;
    },
    enabled,
    refetchInterval: 60_000,
  });
}

export function useEnquiries(query: string) {
  return useQuery({
    queryKey: queryKeys.admin.enquiries.list(query),
    queryFn: async () => (await adminService.listEnquiries(query)).data,
    refetchInterval: 60_000,
  });
}

export function useEnquiryStaff() {
  return useQuery({
    queryKey: queryKeys.admin.enquiries.staff(),
    queryFn: async () => (await adminService.listEnquiryStaff()).data,
  });
}

export function useEnquiry(id: string) {
  return useQuery({
    queryKey: queryKeys.admin.enquiries.detail(id),
    queryFn: async () => (await adminService.getEnquiry(id)).data,
    enabled: Boolean(id),
  });
}

export function useEnquiryNeighbors(id: string, query: string) {
  return useQuery({
    queryKey: queryKeys.admin.enquiries.neighbors(id, query),
    queryFn: async () =>
      (await adminService.getEnquiryNeighbors(id, query)).data,
    enabled: Boolean(id),
  });
}

export function useEnquiryAvailability(id: string, hasDates: boolean) {
  return useQuery({
    queryKey: queryKeys.admin.enquiries.availability(id),
    queryFn: async () => (await adminService.getEnquiryAvailability(id)).data,
    enabled: Boolean(id) && hasDates,
  });
}

export function useUpdateEnquiry() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof adminService.updateEnquiry>) =>
      adminService.updateEnquiry(...input),
    onSuccess: async (_response, input) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.admin.enquiries.detail(input[0]),
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.admin.enquiries.lists(),
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.admin.enquiries.neighborLists(),
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.admin.enquiries.newCount(),
        }),
      ]);
    },
  });
}

export function useAnonymiseEnquiry() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof adminService.anonymiseEnquiry>) =>
      adminService.anonymiseEnquiry(...input),
    onSuccess: async (_response, input) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.admin.enquiries.detail(input[0]),
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.admin.enquiries.lists(),
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.admin.enquiries.neighborLists(),
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.admin.enquiries.newCount(),
        }),
      ]);
    },
  });
}

export function useReplyToEnquiry() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof adminService.replyToEnquiry>) =>
      adminService.replyToEnquiry(...input),
    onSuccess: async (_response, input) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.admin.enquiries.detail(input[0]),
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.admin.enquiries.lists(),
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.admin.enquiries.neighborLists(),
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.admin.enquiries.newCount(),
        }),
      ]);
    },
  });
}

export function useAddEnquiryNote() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof adminService.addEnquiryNote>) =>
      adminService.addEnquiryNote(...input),
    onSuccess: async (_response, input) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.admin.enquiries.detail(input[0]),
        }),
      ]);
    },
  });
}

export function useBulkEnquiries() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof adminService.bulkEnquiries>) =>
      adminService.bulkEnquiries(...input),
    onSuccess: async (_response, input) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.admin.enquiries.lists(),
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.admin.enquiries.neighborLists(),
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.admin.enquiries.newCount(),
        }),
        ...input[0].ids.map((id) =>
          queryClient.invalidateQueries({
            queryKey: queryKeys.admin.enquiries.detail(id),
          }),
        ),
      ]);
    },
  });
}
