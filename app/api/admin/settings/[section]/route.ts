import { z } from 'zod';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import type { NewHotelSettings } from '@/db/types';
import { guardAdminApi } from '@/lib/auth/guards';
import {
  getHotelSettings,
  updateHotelSettingsSection,
} from '@/lib/db/repositories/settings.repo';
import { checkCsrf } from '@/lib/http/csrf';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { clientIp, userAgent } from '@/lib/http/request';
import { logger } from '@/lib/logger';
import { getActivePaymentProviderId } from '@/lib/payments';
import { revalidatePublicSettings } from '@/lib/revalidation';
import {
  cancellationSettingsFields,
  contactSettingsFields,
  paymentSettingsFields,
  pricingSettingsFields,
  stayRulesSettingsFields,
  trackingSettingsFields,
} from '@/lib/settings/update-fields';
import {
  CancellationSettingsSchema,
  ContactSettingsSchema,
  GeneralSettingsSchema,
  PaymentsSettingsSchema,
  PricingSettingsSchema,
  StayRulesSettingsSchema,
  TrackingSettingsSchema,
} from '@/schemas/settings-admin.schema';
import type { SettingsSectionKey } from '@/types/settings-admin.types';

export const dynamic = 'force-dynamic';

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ section: string }> },
) {
  const csrfError = checkCsrf(request);
  if (csrfError) return csrfError;

  const { section } = await params;

  const requiredPermission =
    section === 'payments'
      ? 'settings.payments.manage'
      : 'settings.hotel.manage';

  const guard = await guardAdminApi(request, {
    permission: requiredPermission,
  });
  if (!guard.ok) return guard.response;
  const context = guard.context;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiFail(400, ERROR_MESSAGES.INVALID_JSON_PAYLOAD, undefined, {
      noCache: true,
    });
  }

  const parsedBody = z
    .looseObject({ version: z.iso.datetime() })
    .safeParse(body);
  if (!parsedBody.success)
    return apiFail(
      400,
      ERROR_MESSAGES.A_VALID_SETTINGS_VERSION_IS_REQUIRED,
      undefined,
      {
        noCache: true,
      },
    );
  const { version, ...sectionData } = parsedBody.data;

  const currentSettings = await getHotelSettings();
  if (!currentSettings) {
    return apiFail(
      404,
      ERROR_MESSAGES.HOTEL_SETTINGS_RECORD_NOT_FOUND,
      undefined,
      {
        noCache: true,
      },
    );
  }

  let requiresActiveBankAccount = false;

  let validatedFields: Partial<NewHotelSettings> = {};

  switch (section as SettingsSectionKey) {
    case 'general': {
      const res = GeneralSettingsSchema.safeParse(sectionData);
      if (!res.success) {
        return apiFail(
          400,
          res.error.issues[0]?.message || ERROR_MESSAGES.VALIDATION_ERROR,
          {
            errors: res.error.format(),
          },
          { noCache: true },
        );
      }
      validatedFields = res.data;
      break;
    }
    case 'contact': {
      const res = ContactSettingsSchema.safeParse(sectionData);
      if (!res.success) {
        return apiFail(
          400,
          res.error.issues[0]?.message || ERROR_MESSAGES.VALIDATION_ERROR,
          {
            errors: res.error.format(),
          },
          { noCache: true },
        );
      }
      validatedFields = contactSettingsFields(res.data);
      break;
    }
    case 'stay-rules': {
      const res = StayRulesSettingsSchema.safeParse(sectionData);
      if (!res.success) {
        return apiFail(
          400,
          res.error.issues[0]?.message || ERROR_MESSAGES.VALIDATION_ERROR,
          {
            errors: res.error.format(),
          },
          { noCache: true },
        );
      }
      validatedFields = stayRulesSettingsFields(res.data, currentSettings);
      break;
    }
    case 'pricing': {
      const res = PricingSettingsSchema.safeParse(sectionData);
      if (!res.success) {
        return apiFail(
          400,
          res.error.issues[0]?.message || ERROR_MESSAGES.VALIDATION_ERROR,
          {
            errors: res.error.format(),
          },
          { noCache: true },
        );
      }
      validatedFields = pricingSettingsFields(res.data, currentSettings);
      break;
    }
    case 'payments': {
      const res = PaymentsSettingsSchema.safeParse(sectionData);
      if (!res.success) {
        return apiFail(
          400,
          res.error.issues[0]?.message || ERROR_MESSAGES.VALIDATION_ERROR,
          {
            errors: res.error.format(),
          },
          { noCache: true },
        );
      }
      if (res.data.onlineProvider !== getActivePaymentProviderId()) {
        return apiFail(
          400,
          ERROR_MESSAGES.PAYMENT_PROVIDER_IS_MANAGED_BY_THE_SERVER_CONFIGURATION,
          undefined,
          {
            noCache: true,
          },
        );
      }
      requiresActiveBankAccount =
        res.data.acceptedMethods.includes('bank_transfer');
      validatedFields = paymentSettingsFields(res.data, currentSettings);
      break;
    }
    case 'cancellation': {
      const res = CancellationSettingsSchema.safeParse(sectionData);
      if (!res.success) {
        return apiFail(
          400,
          res.error.issues[0]?.message || ERROR_MESSAGES.VALIDATION_ERROR,
          {
            errors: res.error.format(),
          },
          { noCache: true },
        );
      }
      validatedFields = cancellationSettingsFields(res.data, currentSettings);
      break;
    }
    case 'tracking': {
      const res = TrackingSettingsSchema.safeParse(sectionData);
      if (!res.success) {
        return apiFail(
          400,
          res.error.issues[0]?.message || ERROR_MESSAGES.VALIDATION_ERROR,
          {
            errors: res.error.format(),
          },
          { noCache: true },
        );
      }
      validatedFields = trackingSettingsFields(res.data, currentSettings);
      break;
    }
    default:
      return apiFail(
        400,
        ERROR_MESSAGES.UNKNOWN_SETTINGS_SECTION(section),
        undefined,
        {
          noCache: true,
        },
      );
  }

  const result = await updateHotelSettingsSection({
    expectedVersion: version,
    fields: validatedFields,
    requireActiveBankAccount: requiresActiveBankAccount,
    audit: {
      actorId: context.user.id,
      actorRole: context.role,
      action: `settings_updated_${section}`,
      reason: `Updated ${section} settings`,
      changes: { section },
      ipAddress: clientIp(request),
      userAgent: userAgent(request),
    },
  });
  if (result.kind === 'missing')
    return apiFail(
      404,
      ERROR_MESSAGES.HOTEL_SETTINGS_RECORD_NOT_FOUND,
      undefined,
      {
        noCache: true,
      },
    );
  if (result.kind === 'conflict')
    return apiFail(
      409,
      ERROR_MESSAGES.THESE_SETTINGS_WERE_CHANGED_BY_SOMEONE_ELSE_REVIEW_THEIR_CHANGES_BEFORE_SAVING,
      {
        conflict: true,
        serverVersion: result.serverVersion,
        serverSettings: result.settings,
      },
      { noCache: true },
    );
  if (result.kind === 'bank-required')
    return apiFail(
      400,
      ERROR_MESSAGES.BANK_TRANSFER_REQUIRES_AN_ACTIVE_RECEIVING_BANK_ACCOUNT,
      undefined,
      {
        noCache: true,
      },
    );

  await revalidatePublicSettings().catch((error: unknown) => {
    logger.warn('cache.revalidation_failed', {
      error,
      source: 'app/api/admin/settings/[section]/route.ts',
    });
  });
  return apiOk({ success: true, settings: result.settings }, { noCache: true });
}
