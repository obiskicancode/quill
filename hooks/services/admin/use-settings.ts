'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { adminService } from '@/app/api/services/admin.service';
import { settingsService } from '@/app/api/services/settings.service';
import { queryKeys } from '@/hooks/services/query-keys';
import type { RecipientDTO } from '@/types/settings-admin.types';

export function useAdminSettings() {
  return useQuery({
    queryKey: queryKeys.admin.settings.overview(),
    queryFn: () => adminService.getAdminSettings(),
  });
}

export function useBankAccounts() {
  return useQuery({
    queryKey: queryKeys.admin.settings.bankAccounts(),
    queryFn: () => adminService.listBankAccounts(),
  });
}

export function useSocialLinks() {
  return useQuery({
    queryKey: queryKeys.admin.settings.socialLinks(),
    queryFn: () => adminService.listSocialLinks(),
  });
}

export function useSaveAdminSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof adminService.saveAdminSettings>) =>
      adminService.saveAdminSettings(...input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.admin.settings.overview(),
        }),
      ]);
    },
  });
}

export function useUploadBrandAsset() {
  return useMutation({
    mutationFn: (input: Parameters<typeof adminService.uploadBrandAsset>) =>
      adminService.uploadBrandAsset(...input),
  });
}

export function useTestPaymentConnection() {
  return useMutation({
    mutationFn: (
      input: Parameters<typeof adminService.testPaymentConnection>,
    ) => adminService.testPaymentConnection(...input),
  });
}

export function useRecipients(initialData: RecipientDTO[]) {
  return useQuery({
    queryKey: queryKeys.admin.settings.recipients(),
    queryFn: async () =>
      (await settingsService.listRecipients()).data.data ?? [],
    initialData,
  });
}

export function useCreateSocialLink() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof settingsService.createSocialLink>) =>
      settingsService.createSocialLink(...input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.admin.settings.socialLinks(),
      });
    },
  });
}

export function useDeleteSocialLink() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof settingsService.deleteSocialLink>) =>
      settingsService.deleteSocialLink(...input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.admin.settings.socialLinks(),
      });
    },
  });
}

export function useSaveBankAccount() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof settingsService.saveBankAccount>) =>
      settingsService.saveBankAccount(...input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.admin.settings.bankAccounts(),
      });
    },
  });
}

export function useUpdateBankAccount() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof settingsService.updateBankAccount>) =>
      settingsService.updateBankAccount(...input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.admin.settings.bankAccounts(),
      });
    },
  });
}

export function useDeleteBankAccount() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof settingsService.deleteBankAccount>) =>
      settingsService.deleteBankAccount(...input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.admin.settings.bankAccounts(),
      });
    },
  });
}

export function useReorderBankAccounts() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (
      input: Parameters<typeof settingsService.reorderBankAccounts>,
    ) => settingsService.reorderBankAccounts(...input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.admin.settings.bankAccounts(),
      });
    },
  });
}

export function useVerifySettingsStepUp() {
  return useMutation({
    mutationFn: (
      input: Parameters<typeof settingsService.verifySettingsStepUp>,
    ) => settingsService.verifySettingsStepUp(...input),
  });
}

export function useSaveRecipient() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof settingsService.saveRecipient>) =>
      settingsService.saveRecipient(...input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.admin.settings.recipients(),
      });
    },
  });
}

export function useUpdateRecipient() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof settingsService.updateRecipient>) =>
      settingsService.updateRecipient(...input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.admin.settings.recipients(),
      });
    },
  });
}

export function useDeleteRecipient() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof settingsService.deleteRecipient>) =>
      settingsService.deleteRecipient(...input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.admin.settings.recipients(),
      });
    },
  });
}

export function useTestRecipient() {
  return useMutation({
    mutationFn: (input: Parameters<typeof settingsService.testRecipient>) =>
      settingsService.testRecipient(...input),
  });
}

export function useSaveNotificationTemplate() {
  return useMutation({
    mutationFn: (
      input: Parameters<typeof settingsService.saveNotificationTemplate>,
    ) => settingsService.saveNotificationTemplate(...input),
  });
}

export function useTestNotificationTemplate() {
  return useMutation({
    mutationFn: (
      input: Parameters<typeof settingsService.testNotificationTemplate>,
    ) => settingsService.testNotificationTemplate(...input),
  });
}

export function useResetNotificationTemplate() {
  return useMutation({
    mutationFn: (
      input: Parameters<typeof settingsService.resetNotificationTemplate>,
    ) => settingsService.resetNotificationTemplate(...input),
  });
}

export function useRetryNotification() {
  return useMutation({
    mutationFn: (input: Parameters<typeof settingsService.retryNotification>) =>
      settingsService.retryNotification(...input),
  });
}

export function useRetryFailedNotifications() {
  return useMutation({
    mutationFn: (
      input: Parameters<typeof settingsService.retryFailedNotifications>,
    ) => settingsService.retryFailedNotifications(...input),
  });
}
