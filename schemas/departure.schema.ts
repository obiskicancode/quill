import { z } from 'zod';

export const departureSchema = z
  .object({
    version: z.iso.datetime().optional(),
    adjustment: z
      .object({
        reason: z.string().trim().min(3).max(500),
        lines: z
          .array(
            z.object({
              date: z.iso.date(),
              amountMinor: z.number().int().positive(),
            }),
          )
          .min(1)
          .max(365),
      })
      .optional(),
    credit: z
      .object({
        payer: z.string().trim().min(2).max(160),
        reason: z.string().trim().min(3).max(500),
        dueDate: z.iso.date(),
      })
      .optional(),
  })
  .strict();
export type DepartureInput = z.infer<typeof departureSchema>;
export type DepartureRecord = DepartureInput & {
  approvedBy: string;
  date: string;
  originalMinor: number;
  balanceMinor: number;
  refundMinor: number;
};
