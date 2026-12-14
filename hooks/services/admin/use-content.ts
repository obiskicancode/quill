'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { adminService } from '@/app/api/services/admin.service';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import { queryKeys } from '@/hooks/services/query-keys';
import type { GalleryCategoryEnum } from '@/schemas/content-admin.schema';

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

export function useSitePage(slug: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.admin.content.page(slug),
    queryFn: () => adminService.getSitePage(slug),
    enabled: Boolean(slug) && enabled,
  });
}

export function usePageRevisions(slug: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.admin.content.revisions(slug),
    queryFn: () => adminService.listPageRevisions(slug),
    enabled: Boolean(slug) && enabled,
  });
}

export function useSaveAttraction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof adminService.saveAttraction>) =>
      adminService.saveAttraction(...input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.admin.content.attractions(),
        }),
      ]);
    },
  });
}

export function useDeleteAttraction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof adminService.deleteAttraction>) =>
      adminService.deleteAttraction(...input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.admin.content.attractions(),
        }),
      ]);
    },
  });
}

export function useReorderAttractions() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof adminService.reorderAttractions>) =>
      adminService.reorderAttractions(...input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.admin.content.attractions(),
        }),
      ]);
    },
  });
}

export function useSaveFacility() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof adminService.saveFacility>) =>
      adminService.saveFacility(...input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.admin.content.facilities(),
        }),
      ]);
    },
  });
}

export function useDeleteFacility() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof adminService.deleteFacility>) =>
      adminService.deleteFacility(...input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.admin.content.facilities(),
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.admin.content.galleries(),
        }),
      ]);
    },
  });
}

export function useReorderFacilities() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof adminService.reorderFacilities>) =>
      adminService.reorderFacilities(...input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.admin.content.facilities(),
        }),
      ]);
    },
  });
}

export function useSaveFaq() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof adminService.saveFaq>) =>
      adminService.saveFaq(...input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.admin.content.faqs(),
        }),
      ]);
    },
  });
}

export function useDeleteFaq() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof adminService.deleteFaq>) =>
      adminService.deleteFaq(...input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.admin.content.faqs(),
        }),
      ]);
    },
  });
}

export function useReorderFaqs() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof adminService.reorderFaqs>) =>
      adminService.reorderFaqs(...input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.admin.content.faqs(),
        }),
      ]);
    },
  });
}

export function useSaveTeamMember() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof adminService.saveTeamMember>) =>
      adminService.saveTeamMember(...input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.admin.content.team(),
        }),
      ]);
    },
  });
}

export function useDeleteTeamMember() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof adminService.deleteTeamMember>) =>
      adminService.deleteTeamMember(...input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.admin.content.team(),
        }),
      ]);
    },
  });
}

export function useReorderTeamMembers() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof adminService.reorderTeamMembers>) =>
      adminService.reorderTeamMembers(...input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.admin.content.team(),
        }),
      ]);
    },
  });
}

export function useSaveTestimonial() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof adminService.saveTestimonial>) =>
      adminService.saveTestimonial(...input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.admin.content.testimonials(),
        }),
      ]);
    },
  });
}

export function useDeleteTestimonial() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof adminService.deleteTestimonial>) =>
      adminService.deleteTestimonial(...input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.admin.content.testimonials(),
        }),
      ]);
    },
  });
}

export function useReorderTestimonials() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof adminService.reorderTestimonials>) =>
      adminService.reorderTestimonials(...input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.admin.content.testimonials(),
        }),
      ]);
    },
  });
}

export function useUploadContentImage() {
  const upload = useUploadGallery();

  async function uploadImage(
    file: File,
    category: (typeof GalleryCategoryEnum.options)[number],
  ) {
    const formData = new FormData();
    formData.append('files', file);
    formData.append('category', category);
    const { data } = await upload.mutateAsync([formData]);
    const image = data?.uploaded?.[0];
    if (!image) {
      throw new Error(
        data?.errors?.[0]?.error || ERROR_MESSAGES.IMAGE_UPLOAD_FAILED,
      );
    }
    return image.imageUrl;
  }

  return { uploadImage, isUploading: upload.isPending };
}

export function useUploadGallery() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof adminService.uploadGallery>) =>
      adminService.uploadGallery(...input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.admin.content.galleries(),
        }),
      ]);
    },
  });
}

export function useUpdateGallery() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof adminService.updateGallery>) =>
      adminService.updateGallery(...input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.admin.content.galleries(),
        }),
      ]);
    },
  });
}

export function useDeleteGallery() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof adminService.deleteGallery>) =>
      adminService.deleteGallery(...input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.admin.content.galleries(),
        }),
      ]);
    },
  });
}

export function useReorderGallery() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof adminService.reorderGallery>) =>
      adminService.reorderGallery(...input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.admin.content.galleries(),
        }),
      ]);
    },
  });
}

export function useBulkGallery() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof adminService.bulkGallery>) =>
      adminService.bulkGallery(...input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.admin.content.galleries(),
        }),
      ]);
    },
  });
}

export function useSaveSitePage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof adminService.saveSitePage>) =>
      adminService.saveSitePage(...input),
    onSuccess: async (_data, input) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.admin.content.page(input[0]),
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.admin.content.revisions(input[0]),
        }),
      ]);
    },
  });
}

export function useRestorePageRevision() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof adminService.restorePageRevision>) =>
      adminService.restorePageRevision(...input),
    onSuccess: async (_data, input) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.admin.content.page(input[0]),
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.admin.content.revisions(input[0]),
        }),
      ]);
    },
  });
}
