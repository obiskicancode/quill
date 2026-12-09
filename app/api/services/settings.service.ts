import type { AxiosResponse } from 'axios';
import { z } from 'zod';

import { apiClient } from '@/app/api/axiosInstance';
import { ServiceError } from '@/app/api/services/base.service';
import type {
  BankAccountInputSchema,
  BankAccountUpdateSchema,
  RecipientInputSchema,
  SocialLinkInputSchema,
  TemplateEditInputSchema,
} from '@/schemas/settings-admin.schema';
import type { ApiResponse } from '@/types/base.types';
import type {
  NotificationTemplateResetResult,
  NotificationTemplateTestResult,
  RecipientDTO,
} from '@/types/settings-admin.types';

// Keep the existing Axios response contract; rejected HTTP responses surface as mutation errors.
async function requireSuccess<T>(
  request: Promise<AxiosResponse<ApiResponse<T>>>,
) {
  const response = await request;
  if (response.status < 200 || response.status >= 300) {
    const body = z
      .looseObject({ code: z.string().optional() })
      .safeParse(response.data.data);
    throw new ServiceError(
      response.data.message || 'The request could not be completed.',
      response.status,
      body.success ? body.data : null,
    );
  }
  return response;
}
export const settingsService = {
  listRecipients: () =>
    requireSuccess(
      apiClient.get<ApiResponse<RecipientDTO[]>>(
        '/admin/notifications/recipients',
      ),
    ),
  createSocialLink: (input: z.input<typeof SocialLinkInputSchema>) =>
    requireSuccess(
      apiClient.post<ApiResponse<{ code?: string; recipient?: string }>>(
        '/admin/social-links',
        input,
        { validateStatus: () => true },
      ),
    ),
  deleteSocialLink: (id: string) =>
    requireSuccess(
      apiClient.delete<ApiResponse<{ code?: string; recipient?: string }>>(
        `/admin/social-links/${id}`,
        { validateStatus: () => true },
      ),
    ),
  saveBankAccount: (
    id: string | undefined,
    input: z.input<typeof BankAccountInputSchema>,
  ) =>
    requireSuccess(
      apiClient<ApiResponse<{ code?: string; recipient?: string }>>(
        id ? `/admin/bank-accounts/${id}` : '/admin/bank-accounts',
        {
          method: id ? 'PATCH' : 'POST',
          data: input,
          validateStatus: () => true,
        },
      ),
    ),
  updateBankAccount: (
    id: string,
    input: z.input<typeof BankAccountUpdateSchema>,
  ) =>
    requireSuccess(
      apiClient.patch<ApiResponse<{ code?: string; recipient?: string }>>(
        `/admin/bank-accounts/${id}`,
        input,
        { validateStatus: () => true },
      ),
    ),
  deleteBankAccount: (id: string) =>
    requireSuccess(
      apiClient.delete<ApiResponse<{ code?: string; recipient?: string }>>(
        `/admin/bank-accounts/${id}`,
        { validateStatus: () => true },
      ),
    ),
  reorderBankAccounts: (ids: string[]) =>
    requireSuccess(
      apiClient.post<ApiResponse<{ code?: string; recipient?: string }>>(
        '/admin/bank-accounts/reorder',
        { ids },
        { validateStatus: () => true },
      ),
    ),
  verifySettingsStepUp: (password: string) =>
    requireSuccess(
      apiClient.post<ApiResponse<{ code?: string; recipient?: string }>>(
        '/admin/auth/step-up',
        { password },
        { validateStatus: () => true },
      ),
    ),
  saveRecipient: (
    id: string | undefined,
    input: z.input<typeof RecipientInputSchema>,
  ) =>
    requireSuccess(
      apiClient<ApiResponse<{ code?: string; recipient?: string }>>(
        id
          ? `/admin/notifications/recipients/${id}`
          : '/admin/notifications/recipients',
        {
          method: id ? 'PATCH' : 'POST',
          data: input,
          validateStatus: () => true,
        },
      ),
    ),
  updateRecipient: (id: string, isActive: boolean) =>
    requireSuccess(
      apiClient.patch<ApiResponse<{ code?: string; recipient?: string }>>(
        `/admin/notifications/recipients/${id}`,
        { isActive },
        { validateStatus: () => true },
      ),
    ),
  deleteRecipient: (id: string) =>
    requireSuccess(
      apiClient.delete<ApiResponse<{ code?: string; recipient?: string }>>(
        `/admin/notifications/recipients/${id}`,
        { validateStatus: () => true },
      ),
    ),
  testRecipient: (id: string) =>
    requireSuccess(
      apiClient.post<ApiResponse<{ code?: string; recipient?: string }>>(
        `/admin/notifications/recipients/${id}/test`,
        {},
        { validateStatus: () => true },
      ),
    ),
  saveNotificationTemplate: (
    key: string,
    channel: string,
    input: z.input<typeof TemplateEditInputSchema>,
  ) =>
    requireSuccess(
      apiClient.put<ApiResponse<{ code?: string; recipient?: string }>>(
        `/admin/notifications/templates/${key}/${channel}`,
        input,
        { validateStatus: () => true },
      ),
    ),
  testNotificationTemplate: (
    key: string,
    subject: string | null,
    body: string,
  ) =>
    requireSuccess(
      apiClient.post<ApiResponse<NotificationTemplateTestResult>>(
        '/admin/notifications/templates/test-send',
        { key, subject, body },
        { validateStatus: () => true },
      ),
    ),
  resetNotificationTemplate: (key: string, channel: string) =>
    requireSuccess(
      apiClient.post<ApiResponse<NotificationTemplateResetResult>>(
        '/admin/notifications/templates/reset',
        { key, channel },
        { validateStatus: () => true },
      ),
    ),
  retryNotification: (id: string) =>
    requireSuccess(
      apiClient.post<ApiResponse<{ code?: string; recipient?: string }>>(
        `/admin/notifications/log/${id}/retry`,
        {},
        { validateStatus: () => true },
      ),
    ),
  retryFailedNotifications: (channel: string | undefined) =>
    requireSuccess(
      apiClient.post<ApiResponse<{ code?: string; recipient?: string }>>(
        '/admin/notifications/log/retry-failed',
        { channel },
        { validateStatus: () => true },
      ),
    ),
};
