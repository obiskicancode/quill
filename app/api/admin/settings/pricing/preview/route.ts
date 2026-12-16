import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import { getHotelSettings } from '@/lib/db/repositories/settings.repo';
import { checkCsrf } from '@/lib/http/csrf';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { calculatePricingWorkedExample } from '@/lib/settings/worked-examples';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const csrfError = checkCsrf(request);
  if (csrfError) return csrfError;

  const guard = await guardAdminApi(request, {
    permission: 'settings.hotel.manage',
  });
  if (!guard.ok) return guard.response;

  let body: {
    taxBps?: number;
    serviceChargeBps?: number;
    priceDisplayIncludesTax?: boolean;
    otherLevyLabel?: string | null;
    otherLevyMinor?: number | null;
  } = {};

  try {
    body = await request.json();
  } catch {
    return apiFail(400, ERROR_MESSAGES.INVALID_JSON_INPUT, undefined, {
      noCache: true,
    });
  }

  const current = await getHotelSettings();
  if (!current) {
    return apiFail(404, ERROR_MESSAGES.HOTEL_SETTINGS_NOT_FOUND, undefined, {
      noCache: true,
    });
  }

  const sampleNights = 3;
  const samplePricePerNightMinor = 5000000; // ₦50,000

  const manage = current.manageSettings as {
    levyMinor?: number;
    levyLabel?: string;
    levyPercent?: number;
  } | null;
  const amountMinor =
    manage?.levyMinor ||
    Math.round(
      (sampleNights * samplePricePerNightMinor * (manage?.levyPercent ?? 0)) /
        100,
    );
  const currentLevy = amountMinor
    ? { label: manage?.levyLabel ?? 'Tourism levy', amountMinor }
    : null;
  const currentResult = calculatePricingWorkedExample({
    sampleNights,
    samplePricePerNightMinor,
    taxBps: current.taxBps,
    serviceChargeBps: current.serviceChargeBps,
    priceDisplayIncludesTax: current.priceDisplayIncludesTax,
    otherLevy: currentLevy,
  });

  const proposedTaxBps =
    body.taxBps !== undefined ? Number(body.taxBps) : current.taxBps;
  const proposedServiceBps =
    body.serviceChargeBps !== undefined
      ? Number(body.serviceChargeBps)
      : current.serviceChargeBps;
  const proposedTaxIncluded =
    body.priceDisplayIncludesTax !== undefined
      ? Boolean(body.priceDisplayIncludesTax)
      : current.priceDisplayIncludesTax;

  const proposedLevy =
    body.otherLevyMinor === undefined
      ? currentLevy
      : body.otherLevyLabel && body.otherLevyMinor
        ? {
            label: body.otherLevyLabel,
            amountMinor: Number(body.otherLevyMinor),
          }
        : null;

  const proposedResult = calculatePricingWorkedExample({
    sampleNights,
    samplePricePerNightMinor,
    taxBps: proposedTaxBps,
    serviceChargeBps: proposedServiceBps,
    priceDisplayIncludesTax: proposedTaxIncluded,
    otherLevy: proposedLevy,
  });

  const diffMinor = proposedResult.totalMinor - currentResult.totalMinor;

  return apiOk(
    {
      current: currentResult,
      proposed: proposedResult,
      diffMinor,
    },
    { noCache: true },
  );
}
