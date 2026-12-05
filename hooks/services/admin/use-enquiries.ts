'use client';

import { useQuery } from '@tanstack/react-query';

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
