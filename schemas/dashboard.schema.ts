import { z } from 'zod';

export const dashboardSummaryQuerySchema = z.object({
  date: z.iso.date().optional(),
});

export const dashboardOccupancyQuerySchema = z.object({
  from: z.iso.date().optional(),
  days: z.coerce.number().int().min(1).max(30).default(14),
});

export const dashboardRevenueQuerySchema = z.object({
  range: z.enum(['today', '7d', 'this_month', 'last_month']).default('7d'),
});
