'use client';

import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { adminService } from '@/app/api/services/admin.service';
import { ServiceError } from '@/app/api/services/base.service';
import { settingsService } from '@/app/api/services/settings.service';
import { toast } from '@/components/ui/toast';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import { queryKeys } from '@/hooks/services/query-keys';
import type {
  RecipientDTO,
  SettingsSectionKey,
} from '@/types/settings-admin.types';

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

export function useSettingsEditorSave({
  section,
  initialVersion,
  successMessage,
  onSaved,
}: {
  section: SettingsSectionKey;
  initialVersion: string | null;
  successMessage: string;
  onSaved: () => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [version, setVersion] = useState(initialVersion);
  const [staleError, setStaleError] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: (input: Parameters<typeof adminService.saveAdminSettings>) =>
      adminService.saveAdminSettings(...input),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: queryKeys.admin.settings.overview(),
      }),
  });

  async function submitSettings(values: unknown) {
    if (save.isPending || !version) return;
    setStaleError(null);
    try {
      const { data } = await save.mutateAsync([section, values, version]);
      setVersion(data.settings.updatedAt);
      onSaved();
      toast.add({ title: successMessage, type: 'success' });
      router.refresh();
    } catch (error) {
      if (error instanceof ServiceError && error.status === 409) {
        setStaleError(error.message);
      }
      toast.add({
        title: ERROR_MESSAGES.ERROR,
        description:
          error instanceof Error
            ? error.message
            : ERROR_MESSAGES.COULD_NOT_CONNECT_TO_SERVER,
        type: 'error',
      });
    }
  }

  return {
    submitSettings,
    isPending: save.isPending,
    staleError,
    setStaleError,
  };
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

export function useTestNotificationTemplate() {
  return useMutation({
    mutationFn: (
      input: Parameters<typeof settingsService.testNotificationTemplate>,
    ) => settingsService.testNotificationTemplate(...input),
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
