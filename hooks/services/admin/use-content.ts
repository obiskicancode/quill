'use client';

import { useQuery } from '@tanstack/react-query';

import { adminService } from '@/app/api/services/admin.service';
import { queryKeys } from '@/hooks/services/query-keys';

export function useAttractions() {
  return useQuery({
    queryKey: queryKeys.admin.content.attractions(),
    queryFn: async () => (await adminService.listAttractions()).data,
  });
}

export function useFacilities() {
  return useQuery({
    queryKey: queryKeys.admin.content.facilities(),
    queryFn: async () => (await adminService.listFacilities()).data,
  });
}

export function useTeamMembers() {
  return useQuery({
    queryKey: queryKeys.admin.content.team(),
    queryFn: async () => (await adminService.listTeamMembers()).data,
  });
}

export function useTestimonials() {
  return useQuery({
    queryKey: queryKeys.admin.content.testimonials(),
    queryFn: async () => (await adminService.listTestimonials()).data,
  });
}

export function useFaqs() {
  return useQuery({
    queryKey: queryKeys.admin.content.faqs(),
    queryFn: async () => (await adminService.listFaqs()).data,
  });
}

export function useAdminGallery(query: string) {
  return useQuery({
    queryKey: queryKeys.admin.content.gallery(query),
    queryFn: async () => (await adminService.listGallery(query)).data,
  });
}
