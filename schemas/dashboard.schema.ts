import { z } from 'zod';

import { PAYMENT_REPORT_PRESETS } from '@/lib/payments/report-period';

export const dashboardSummaryQuerySchema = z.object({
  date: z.iso.date().optional(),
});

export const dashboardOccupancyQuerySchema = z.object({
  from: z.iso.date().optional(),
  days: z.coerce.number().int().min(1).max(30).default(14),
});

export const dashboardRevenueQuerySchema = z.object({
  range: z.enum(PAYMENT_REPORT_PRESETS).default('7d'),
});
